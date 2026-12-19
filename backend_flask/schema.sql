-- MySQL Schema for AI-Based Heart Disease Risk Prediction System
CREATE DATABASE IF NOT EXISTS heart_disease_xai;
USE heart_disease_xai;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    organization VARCHAR(120) DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS predictions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    patient_label VARCHAR(80) DEFAULT NULL,
    age INT NOT NULL,
    sex ENUM('M', 'F') NOT NULL,
    chest_pain_type ENUM('TA', 'ATA', 'NAP', 'ASY') NOT NULL,
    resting_bp INT NOT NULL,
    cholesterol INT NOT NULL,
    fasting_bs TINYINT NOT NULL,
    resting_ecg ENUM('Normal', 'ST', 'LVH') NOT NULL,
    max_hr INT NOT NULL,
    exercise_angina ENUM('Y', 'N') NOT NULL,
    oldpeak DECIMAL(4, 2) NOT NULL,
    st_slope ENUM('Up', 'Flat', 'Down') NOT NULL,
    probability DECIMAL(5, 4) NOT NULL,
    base_probability DECIMAL(5, 4) NOT NULL,
    prediction TINYINT NOT NULL,
    risk_category ENUM('Low', 'Moderate', 'High') NOT NULL,
    model_name VARCHAR(80) NOT NULL,
    shap_json JSON NOT NULL,
    summary_text TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_predictions_user_created (user_id, created_at DESC)
);
