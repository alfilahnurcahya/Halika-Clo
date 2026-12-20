"""Aplikasi FastAPI untuk chatbot-service Halika.Clo."""

from fastapi import FastAPI

from chatbot import prediksi_intent
from layanan_chatbot import buat_router

app = FastAPI(title="Halika.Clo Chatbot Service")


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(buat_router(prediksi_intent))
