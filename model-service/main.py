from pathlib import Path
import joblib
import re
from fastapi import FastAPI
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
    
@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/predict", response_model=PredictResponse)
def predict(req: PredictRequest): #DUMMY sementara
    teks = bersihkan(req.text)
    proba = model.predict_proba([teks])[0]
    i = proba.argmax()
    return {"intent": str(model.classes_[i]), "confidence": round(float(proba[i]), 3)}
