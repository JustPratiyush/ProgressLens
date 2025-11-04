from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List, Dict, Optional
import pandas as pd
import numpy as np
import tensorflow as tf
import joblib
import io
from datetime import datetime

# Initialize FastAPI app
app = FastAPI(
    title="Student Dropout Prediction API",
    description="Neural Network-based API for predicting student dropout, enrollment, and graduation",
    version="1.0.0"
)

# Add CORS middleware for Next.js integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:3001"],  # Add your Next.js URLs
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global variables for model artifacts
model = None
scaler = None
label_encoder = None
metadata = None
feature_names = None

# Load model and artifacts on startup
@app.on_event("startup")
async def load_model():
    global model, scaler, label_encoder, metadata, feature_names
    try:
        # Load Keras model
        model = tf.keras.models.load_model('student_dropout_model.keras')
        print("✓ Model loaded successfully")

        # Load preprocessing objects
        scaler = joblib.load('scaler.joblib')
        print("✓ Scaler loaded successfully")

        label_encoder = joblib.load('label_encoder.joblib')
        print("✓ Label encoder loaded successfully")

        metadata = joblib.load('model_metadata.joblib')
        print("✓ Metadata loaded successfully")

        feature_names = joblib.load('feature_names.joblib')
        print("✓ Feature names loaded successfully")

        print(f"\nModel ready with {metadata['input_dim']} input features")
        print(f"Classes: {metadata['class_names']}")

    except Exception as e:
        print(f"Error loading model artifacts: {str(e)}")
        raise

# Pydantic models for request/response
class StudentFeatures(BaseModel):
    """Single student feature input"""
    features: List[float] = Field(..., description="List of 34 feature values in correct order")

    class Config:
        json_schema_extra = {
            "example": {
                "features": [1, 8, 5, 2, 1, 1, 1, 13, 10, 6, 10, 1, 0, 0, 1, 1, 0, 20, 0, 0, 0, 0, 0, 0.0, 0, 0, 0, 0, 0, 0.0, 0, 10.8, 1.4, 1.74]
            }
        }

class PredictionResponse(BaseModel):
    """Single prediction response"""
    predicted_class: str
    confidence: float
    probabilities: Dict[str, float]
    risk_level: str

class BatchPredictionResponse(BaseModel):
    """Batch prediction response"""
    success: bool
    total_predictions: int
    predictions: List[Dict]
    summary: Dict[str, int]

class HealthResponse(BaseModel):
    """Health check response"""
    status: str
    model_loaded: bool
    timestamp: str

# ========== ENDPOINTS ==========

@app.get("/", response_model=Dict)
async def root():
    """Root endpoint with API information"""
    return {
        "message": "Student Dropout Prediction API",
        "version": "1.0.0",
        "endpoints": {
            "health": "/health",
            "model_info": "/model/info",
            "features": "/model/features",
            "predict_single": "/predict",
            "predict_batch": "/predict/batch",
            "predict_csv": "/predict/csv"
        },
        "documentation": "/docs"
    }

@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy" if model is not None else "unhealthy",
        "model_loaded": model is not None,
        "timestamp": datetime.now().isoformat()
    }

@app.get("/model/info")
async def get_model_info():
    """Get model information and statistics"""
    if metadata is None:
        raise HTTPException(status_code=503, detail="Model not loaded")

    return {
        "model_name": "Student Dropout Neural Network",
        "architecture": {
            "input_features": metadata['input_dim'],
            "output_classes": metadata['num_classes'],
            "class_names": metadata['class_names']
        },
        "performance": {
            "test_accuracy": round(metadata['test_accuracy'], 4),
            "test_auc": round(metadata['test_auc'], 4)
        },
        "feature_count": len(feature_names)
    }

@app.get("/model/features")
async def get_feature_names():
    """Get list of required features in correct order"""
    if feature_names is None:
        raise HTTPException(status_code=503, detail="Model not loaded")

    return {
        "feature_names": feature_names,
        "total_features": len(feature_names),
        "description": "Features must be provided in this exact order"
    }

@app.post("/predict", response_model=PredictionResponse)
async def predict_single(student: StudentFeatures):
    """
    Predict dropout for a single student

    Accepts a list of 34 feature values in the correct order.
    Returns prediction with probabilities and risk level.
    """
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded")

    try:
        # Validate input length
        if len(student.features) != metadata['input_dim']:
            raise HTTPException(
                status_code=400,
                detail=f"Expected {metadata['input_dim']} features, got {len(student.features)}"
            )

        # Convert to numpy array and reshape
        features_array = np.array(student.features).reshape(1, -1)

        # Scale features
        features_scaled = scaler.transform(features_array)

        # Make prediction
        prediction_proba = model.predict(features_scaled, verbose=0)
        prediction_class_idx = np.argmax(prediction_proba, axis=1)[0]

        # Get class name
        predicted_class = label_encoder.inverse_transform([prediction_class_idx])[0]

        # Calculate confidence
        confidence = float(np.max(prediction_proba))

        # Create probabilities dictionary
        probabilities = {
            class_name: float(prediction_proba[0][i])
            for i, class_name in enumerate(metadata['class_names'])
        }

        # Determine risk level
        dropout_prob = probabilities.get('Dropout', 0.0)
        if dropout_prob >= 0.7:
            risk_level = "High Risk"
        elif dropout_prob >= 0.4:
            risk_level = "Medium Risk"
        else:
            risk_level = "Low Risk"

        return {
            "predicted_class": predicted_class,
            "confidence": round(confidence, 4),
            "probabilities": {k: round(v, 4) for k, v in probabilities.items()},
            "risk_level": risk_level
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction error: {str(e)}")

@app.post("/predict/batch")
async def predict_batch(students: List[StudentFeatures]):
    """
    Predict dropout for multiple students

    Accepts a list of student feature arrays.
    Returns predictions for all students with summary statistics.
    """
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded")

    try:
        predictions = []
        summary = {class_name: 0 for class_name in metadata['class_names']}

        for idx, student in enumerate(students):
            # Validate input length
            if len(student.features) != metadata['input_dim']:
                raise HTTPException(
                    status_code=400,
                    detail=f"Student {idx}: Expected {metadata['input_dim']} features, got {len(student.features)}"
                )

            # Convert to numpy array
            features_array = np.array(student.features).reshape(1, -1)

            # Scale and predict
            features_scaled = scaler.transform(features_array)
            prediction_proba = model.predict(features_scaled, verbose=0)
            prediction_class_idx = np.argmax(prediction_proba, axis=1)[0]

            # Get class name
            predicted_class = label_encoder.inverse_transform([prediction_class_idx])[0]
            confidence = float(np.max(prediction_proba))

            # Probabilities
            probabilities = {
                class_name: float(prediction_proba[0][i])
                for i, class_name in enumerate(metadata['class_names'])
            }

            # Risk level
            dropout_prob = probabilities.get('Dropout', 0.0)
            if dropout_prob >= 0.7:
                risk_level = "High Risk"
            elif dropout_prob >= 0.4:
                risk_level = "Medium Risk"
            else:
                risk_level = "Low Risk"

            predictions.append({
                "student_index": idx,
                "predicted_class": predicted_class,
                "confidence": round(confidence, 4),
                "probabilities": {k: round(v, 4) for k, v in probabilities.items()},
                "risk_level": risk_level
            })

            # Update summary
            summary[predicted_class] += 1

        return {
            "success": True,
            "total_predictions": len(predictions),
            "predictions": predictions,
            "summary": summary
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Batch prediction error: {str(e)}")

@app.post("/predict/csv", response_model=BatchPredictionResponse)
async def predict_from_csv(file: UploadFile = File(...)):
    """
    Predict dropout from CSV file

    Accepts a CSV file with student data (same format as training dataset).
    The CSV should contain all 34 feature columns in the correct order.
    Returns predictions for all students with summary statistics.
    """
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded")

    # Validate file type
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="File must be a CSV")

    try:
        # Read CSV file
        contents = await file.read()
        df = pd.read_csv(io.StringIO(contents.decode('utf-8')))

        print(f"Received CSV with shape: {df.shape}")
        print(f"Columns: {df.columns.tolist()}")

        # Remove 'Target' column if present
        if 'Target' in df.columns:
            df = df.drop('Target', axis=1)
            print("Removed 'Target' column from input")

        # Validate features
        if df.shape[1] != metadata['input_dim']:
            raise HTTPException(
                status_code=400,
                detail=f"CSV must have {metadata['input_dim']} feature columns (excluding Target). Got {df.shape[1]} columns."
            )

        # Check for missing values
        if df.isnull().any().any():
            missing_counts = df.isnull().sum()
            missing_info = missing_counts[missing_counts > 0].to_dict()
            raise HTTPException(
                status_code=400,
                detail=f"CSV contains missing values: {missing_info}"
            )

        # Convert to numpy array
        features_array = df.values

        # Scale features
        features_scaled = scaler.transform(features_array)

        # Make predictions
        predictions_proba = model.predict(features_scaled, verbose=0)
        predictions_classes = np.argmax(predictions_proba, axis=1)

        # Convert to class names
        predicted_labels = label_encoder.inverse_transform(predictions_classes)

        # Prepare results
        predictions = []
        summary = {class_name: 0 for class_name in metadata['class_names']}

        for i in range(len(df)):
            # Probabilities for this student
            probabilities = {
                class_name: float(predictions_proba[i][j])
                for j, class_name in enumerate(metadata['class_names'])
            }

            confidence = float(np.max(predictions_proba[i]))
            predicted_class = predicted_labels[i]

            # Determine risk level
            dropout_prob = probabilities.get('Dropout', 0.0)
            if dropout_prob >= 0.7:
                risk_level = "High Risk"
            elif dropout_prob >= 0.4:
                risk_level = "Medium Risk"
            else:
                risk_level = "Low Risk"

            predictions.append({
                "row_index": i,
                "predicted_class": predicted_class,
                "confidence": round(confidence, 4),
                "probabilities": {k: round(v, 4) for k, v in probabilities.items()},
                "risk_level": risk_level
            })

            # Update summary
            summary[predicted_class] += 1

        return {
            "success": True,
            "total_predictions": len(predictions),
            "predictions": predictions,
            "summary": summary
        }

    except pd.errors.ParserError as e:
        raise HTTPException(status_code=400, detail=f"CSV parsing error: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction error: {str(e)}")

# Run with: uvicorn main:app --reload --host 0.0.0.0 --port 8000
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
