from pathlib import Path
import joblib
import re
from fastapi import Depends, FastAPI
from pydantic import BaseModel, field_validator

from layanan_chatbot import buat_router, periksa_kunci # tambahan

app = FastAPI(title="Halika.Clo Intent Model Service")

model= joblib.load(Path(__file__).parent / "model_intent.joblib")

def bersihkan(teks):
    teks = str(teks).lower() 
    teks = re.sub(r"[^\w\s]", " ", teks)  
    return re.sub(r"\s+", " ", teks).strip()  

def prediksi(teks):  # dipakai /predict dan /analyze
    proba = model.predict_proba([bersihkan(teks)])[0]
    i = proba.argmax()
    return str(model.classes_[i]), round(float(proba[i]), 3)

class PredictRequest(BaseModel):
    text: str
    
    @field_validator("text")
    @classmethod
    def text_tidak_kosong(cls, v):
        if not v.strip():
            raise ValueError("Text tidak boleh kosong")
        return v

class PredictResponse(BaseModel):
    intent: str
    confidence: float
    
@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/predict", response_model=PredictResponse, dependencies=[Depends(periksa_kunci)]) # tambahan dependencies
def predict(req: PredictRequest):
    teks = bersihkan(req.text)
    proba = model.predict_proba([teks])[0]
    i = proba.argmax()
    return {"intent": str(model.classes_[i]), "confidence": round(float(proba[i]), 3)}

app.include_router(buat_router(prediksi))  # tambahan