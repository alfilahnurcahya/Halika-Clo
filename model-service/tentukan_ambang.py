import joblib
import pandas as pd
import re


def bersihkan(teks):
    teks = str(teks).lower() 
    teks = re.sub(r"[^\w\s]", " ", teks)  
    return re.sub(r"\s+", " ", teks).strip()

df = pd.read_excel("data/halikaclo_intent_dataset.xlsx", sheet_name="Dataset_Intent")
df = df.dropna(subset=["pertanyaan"])
uji = df[df["split"] == "uji"].copy()
print("jumlah data uji:", len(uji))

# Muat model dan hitung confidence
model = joblib.load("model_intent.joblib")
teks = uji["pertanyaan"].astype(str).apply(bersihkan)
y_asli = uji["label"].values

proba = model.predict_proba(teks)
conf = proba.max(axis=1)
tebakan = model.classes_[proba.argmax(axis=1)]
benar = (tebakan == y_asli)

# Rata-rata confidence benar vs salah
print("\nAkurasi:", benar.mean().round(3))
print("Rata-rata conf (benar):", conf[benar].mean().round(3))
print("Rata-rata conf (salah):", conf[~benar].mean().round(3))

# Tabel ambang
print("\nambang | dijawab | akurasi yang dijawab")
for t in [0.30, 0.35, 0.40, 0.45, 0.50, 0.55]:
    dijawab = conf >= t
    if dijawab.sum() == 0:
        continue
    print(f"{t:.2f}   | {dijawab.mean():.0%}     | {benar[dijawab].mean():.0%}")

# Kalimat yang salah tebak (bahan untuk dikirim ke Daffa)
print("\nKalimat yang salah:")
for kal, asli, tbk, c in zip(uji["pertanyaan"], y_asli, tebakan, conf):
    if asli != tbk:
        print(f"- {kal} | asli: {asli} | tebakan: {tbk} | conf: {c:.2f}")