"""
Python Flask API Server — Heart Disease Risk Prediction & SHAP Explainability
Connects React frontend to Scikit-learn models, SHAP KernelExplainer/TreeExplainer,
and MySQL database for user accounts and prediction history.
"""

import json
import os
import secrets
from functools import wraps
from pathlib import Path

import joblib
import mysql.connector
import pandas as pd
import shap
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()

app = Flask(__name__)
CORS(app, origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")])

BASE_DIR = Path(__file__).resolve().parent
ARTIFACT_DIR = BASE_DIR / "artifacts"

# Simple in-memory token store (use signed JWT / Redis in multi-worker production)
TOKENS = {}

FEATURE_COLS = [
    "Age", "Sex", "ChestPainType", "RestingBP", "Cholesterol",
    "FastingBS", "RestingECG", "MaxHR", "ExerciseAngina", "Oldpeak", "ST_Slope"
]


def get_db():
    return mysql.connector.connect(
        host=os.getenv("MYSQL_HOST", "localhost"),
        user=os.getenv("MYSQL_USER", "root"),
        password=os.getenv("MYSQL_PASSWORD", ""),
        database=os.getenv("MYSQL_DATABASE", "heart_disease_xai"),
    )


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Missing authorization token"}), 401
        token = auth_header[7:].strip()
        user = TOKENS.get(token)
        if not user:
            return jsonify({"error": "Invalid or expired token"}), 401
        request.current_user = user
        return fn(*args, **kwargs)
    return wrapper


def load_models():
    meta = json.loads((ARTIFACT_DIR / "metadata.json").read_text())
    pipes = {
        k: joblib.load(ARTIFACT_DIR / f"{k}.joblib")
        for k in ["logistic_regression", "random_forest", "svm"]
    }
    bg = joblib.load(ARTIFACT_DIR / "shap_background.joblib")
    return meta, pipes, bg


METADATA, PIPELINES, SHAP_BG = load_models()


@app.post("/api/auth/register")
def register():
    data = request.get_json(silent=True) or {}
    full_name = str(data.get("fullName", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    organization = str(data.get("organization", "")).strip()

    if len(full_name) < 2 or "@" not in email or len(password) < 6:
        return jsonify({"error": "Please provide valid name, email, and password (6+ chars)."}), 400

    pw_hash = generate_password_hash(password)
    conn = get_db()
    cur = conn.cursor()
    try:
        cur.execute(
            "INSERT INTO users (full_name, email, password_hash, organization) VALUES (%s, %s, %s, %s)",
            (full_name, email, pw_hash, organization),
        )
        conn.commit()
        user_id = cur.lastrowid
    except mysql.connector.IntegrityError:
        return jsonify({"error": "An account with this email already exists."}), 409
    finally:
        cur.close()
        conn.close()

    token = secrets.token_urlsafe(32)
    user = {"id": user_id, "fullName": full_name, "email": email, "organization": organization}
    TOKENS[token] = user
    return jsonify({"token": token, "user": user}), 201


@app.post("/api/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    conn = get_db()
    cur = conn.cursor(dictionary=True)
    cur.execute("SELECT id, full_name, email, password_hash, organization FROM users WHERE email = %s", (email,))
    row = cur.fetchone()
    cur.close()
    conn.close()

    if not row or not check_password_hash(row["password_hash"], password):
        return jsonify({"error": "Invalid email or password."}), 401

    token = secrets.token_urlsafe(32)
    user = {
        "id": row["id"],
        "fullName": row["full_name"],
        "email": row["email"],
        "organization": row["organization"] or "",
    }
    TOKENS[token] = user
    return jsonify({"token": token, "user": user})


@app.post("/api/auth/logout")
@require_auth
def logout():
    token = request.headers.get("Authorization", "")[7:].strip()
    TOKENS.pop(token, None)
    return jsonify({"ok": True})


@app.get("/api/models")
def get_models():
    return jsonify(METADATA)


@app.post("/api/predict")
def predict():
    body = request.get_json(silent=True) or {}
    inp = body.get("inputs", body)
    model_key = body.get("modelKey") or METADATA["selectedModel"]["key"]
    if model_key not in PIPELINES:
        return jsonify({"error": "Invalid model selected."}), 400

    row_df = pd.DataFrame([{
        "Age": float(inp["age"]),
        "Sex": inp["sex"],
        "ChestPainType": inp["chestPainType"],
        "RestingBP": float(inp["restingBP"]),
        "Cholesterol": float(inp["cholesterol"]),
        "FastingBS": int(inp["fastingBS"]),
        "RestingECG": inp["restingECG"],
        "MaxHR": float(inp["maxHR"]),
        "ExerciseAngina": inp["exerciseAngina"],
        "Oldpeak": float(inp["oldpeak"]),
        "ST_Slope": inp["stSlope"],
    }], columns=FEATURE_COLS)

    pipe = PIPELINES[model_key]
    prob = float(pipe.predict_proba(row_df)[0][1])
    risk_category = "High" if prob >= 0.65 else "Moderate" if prob >= 0.35 else "Low"

    # Compute SHAP feature attributions using KernelExplainer over original 11 features
    def predict_fn(arr):
        df_tmp = pd.DataFrame(arr, columns=FEATURE_COLS)
        for col in ["Age", "RestingBP", "Cholesterol", "FastingBS", "MaxHR", "Oldpeak"]:
            df_tmp[col] = df_tmp[col].astype(float)
        return pipe.predict_proba(df_tmp)[:, 1]

    bg_sample = SHAP_BG.iloc[:25]
    explainer = shap.KernelExplainer(predict_fn, bg_sample.values)
    shap_vals = explainer.shap_values(row_df.values, nsamples=80)[0]
    base_prob = float(explainer.expected_value)

    attributions = []
    for i, col in enumerate(FEATURE_COLS):
        val = float(shap_vals[i])
        attributions.append({
            "feature": col,
            "value": str(row_df.iloc[0][col]),
            "shapValue": round(val, 4),
            "direction": "increase" if val >= 0.005 else "decrease" if val <= -0.005 else "neutral",
        })
    attributions.sort(key=lambda x: abs(x["shapValue"]), reverse=True)

    return jsonify({
        "probability": round(prob, 4),
        "baseProbability": round(base_prob, 4),
        "prediction": 1 if prob >= 0.5 else 0,
        "riskCategory": risk_category,
        "modelKey": model_key,
        "modelName": METADATA["metrics"][model_key]["name"],
        "shapValues": attributions,
    })


@app.get("/api/history")
@require_auth
def history():
    conn = get_db()
    cur = conn.cursor(dictionary=True)
    cur.execute(
        "SELECT * FROM predictions WHERE user_id = %s ORDER BY created_at DESC LIMIT 50",
        (request.current_user["id"],),
    )
    rows = cur.fetchall()
    cur.close()
    conn.close()
    return jsonify({"predictions": rows})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("FLASK_PORT", "5000")), debug=False)
