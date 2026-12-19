"""
Train Logistic Regression, Random Forest, and SVM models on the UCI Heart Disease
combined dataset (../data/heart_uci_combined.csv), compare metrics, select the
best-performing model by ROC-AUC, and save model + SHAP background data.
"""

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import SVC

BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR.parent / "data" / "heart_uci_combined.csv"
ARTIFACT_DIR = BASE_DIR / "artifacts"
ARTIFACT_DIR.mkdir(exist_ok=True)

NUMERIC_FEATURES = ["Age", "RestingBP", "Cholesterol", "FastingBS", "MaxHR", "Oldpeak"]
CATEGORICAL_FEATURES = ["Sex", "ChestPainType", "RestingECG", "ExerciseAngina", "ST_Slope"]


def main():
    df = pd.read_csv(DATA_PATH)
    # Replace physiologically invalid 0 BP/Cholesterol with median
    for col in ["RestingBP", "Cholesterol"]:
        med = df.loc[df[col] > 0, col].median()
        df[col] = df[col].replace(0, med)

    X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y = df["HeartDisease"].astype(int)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=42
    )

    preprocessor = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUMERIC_FEATURES),
            ("cat", OneHotEncoder(drop="first", handle_unknown="ignore"), CATEGORICAL_FEATURES),
        ]
    )

    candidates = {
        "logistic_regression": (
            "Logistic Regression",
            LogisticRegression(max_iter=1000, C=1.0, random_state=42),
        ),
        "random_forest": (
            "Random Forest",
            RandomForestClassifier(
                n_estimators=200, max_depth=8, min_samples_leaf=3, random_state=42
            ),
        ),
        "svm": (
            "Support Vector Machine (SVM)",
            SVC(kernel="rbf", C=1.0, probability=True, random_state=42),
        ),
    }

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    results = {}
    trained_pipelines = {}

    for key, (display_name, clf) in candidates.items():
        pipe = Pipeline([("preprocess", preprocessor), ("clf", clf)])
        pipe.fit(X_train, y_train)
        y_pred = pipe.predict(X_test)
        y_prob = pipe.predict_proba(X_test)[:, 1]
        cv_scores = cross_val_score(pipe, X, y, cv=cv, scoring="accuracy")
        tn, fp, fn, tp = confusion_matrix(y_test, y_pred).ravel()

        results[key] = {
            "name": display_name,
            "accuracy": round(accuracy_score(y_test, y_pred) * 100, 2),
            "precision": round(precision_score(y_test, y_pred) * 100, 2),
            "recall": round(recall_score(y_test, y_pred) * 100, 2),
            "f1": round(f1_score(y_test, y_pred) * 100, 2),
            "rocAuc": round(roc_auc_score(y_test, y_prob) * 100, 2),
            "cvAccuracy": round(cv_scores.mean() * 100, 2),
            "confusionMatrix": {"tp": int(tp), "tn": int(tn), "fp": int(fp), "fn": int(fn)},
        }
        trained_pipelines[key] = pipe
        print(f"{display_name:30s} | Acc: {results[key]['accuracy']}% | ROC-AUC: {results[key]['rocAuc']}%")

    best_key = max(results.keys(), key=lambda k: (results[k]["rocAuc"], results[k]["f1"]))
    print(f"\nSelected Best Model: {results[best_key]['name']}")

    # Save all trained pipelines & SHAP background sample
    for key, pipe in trained_pipelines.items():
        joblib.dump(pipe, ARTIFACT_DIR / f"{key}.joblib")

    bg_sample = X_train.sample(n=min(80, len(X_train)), random_state=42)
    joblib.dump(bg_sample, ARTIFACT_DIR / "shap_background.joblib")

    metadata = {
        "dataset": {
            "name": "UCI Heart Disease Combined Dataset",
            "totalRecords": int(len(df)),
            "trainRecords": int(len(X_train)),
            "testRecords": int(len(X_test)),
        },
        "selectedModel": {
            "key": best_key,
            "name": results[best_key]["name"],
        },
        "metrics": results,
    }
    (ARTIFACT_DIR / "metadata.json").write_text(json.dumps(metadata, indent=2))
    print("Artifacts saved to backend_flask/artifacts/")


if __name__ == "__main__":
    main()
