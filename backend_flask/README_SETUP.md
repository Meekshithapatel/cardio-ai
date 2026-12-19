# CardioLens XAI — Local Setup Guide (React + Python Flask + Scikit-learn + SHAP + MySQL)

This project runs live in the browser preview using the Express + TypeScript ML/SHAP backend and Firebase Firestore for persistent accounts and prediction history.

It also includes the complete **Python Flask + Scikit-learn + SHAP + MySQL** backend inside `backend_flask/` for local academic submission and viva demonstrations.

## 1. MySQL Database Setup
```sql
mysql -u root -p < backend_flask/schema.sql
```
Configure `backend_flask/.env` (copy your local credentials, never commit secrets):
```env
MYSQL_HOST=localhost
MYSQL_USER=root
MYSQL_PASSWORD=your_mysql_password
MYSQL_DATABASE=heart_disease_xai
FRONTEND_ORIGIN=http://localhost:3000
FLASK_PORT=5000
```

## 2. Python Environment & Model Training
```bash
cd backend_flask
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt

# Train Logistic Regression, Random Forest & SVM on ../data/heart_uci_combined.csv
python train_model.py
```

## 3. Run the Flask Backend
```bash
python app.py
```
Flask API runs at `http://localhost:5000` with endpoints:
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/models`
- `POST /api/predict`
- `GET /api/history`

## 4. Run the Frontend Preview
```bash
npm install
npm run dev
```

## Medical Disclaimer
This software is strictly an academic decision-support prototype and is **not** a medical diagnosis system. Always consult a qualified healthcare professional for clinical advice.
