from pathlib import Path
import os
import secrets
import joblib
import re
from fastapi import FastAPI, Depends, Header, HTTPException
from pydantic import BaseModel, field_validator

app = FastAPI(title="Halika.Clo Intent Model Service")

model= joblib.load(Path(__file__).parent / "model_intent.joblib")

def bersihkan(teks):
    teks = str(teks).lower() 
    teks = re.sub(r"[^\w\s]", " ", teks)  
    return re.sub(r"\s+", " ", teks).strip()  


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
    
def cek_kunci(x_api_key: str | None = Header(default=None)):   # TAMBAHAN (fungsi baru)
    kunci = os.getenv("MODEL_API_KEY")
    if not kunci:
        raise HTTPException(status_code=500, detail="MODEL_API_KEY belum diatur")
    if not x_api_key or not secrets.compare_digest(x_api_key.encode(), kunci.encode()):
        raise HTTPException(status_code=401, detail="API key salah atau tidak ada")
    
    
@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/predict", response_model=PredictResponse, dependencies=[Depends(cek_kunci)])
def predict(req: PredictRequest):
    teks = bersihkan(req.text)
    proba = model.predict_proba([teks])[0]
    i = proba.argmax()
    return {"intent": str(model.classes_[i]), "confidence": round(float(proba[i]), 3)}
