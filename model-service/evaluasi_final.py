import joblib
import pandas as pd
from sklearn.metrics import f1_score, classification_report, confusion_matrix
from main import bersihkan  # pembersih teks yang sama dengan yang dipakai service

model = joblib.load("model_intent.joblib")

df = pd.read_excel("data/halikaclo_intent_dataset.xlsx", sheet_name="Dataset_Intent")
df = df.dropna(subset=["pertanyaan", "label"])
uji = df[df["split"] == "uji"]

kalimat = uji["pertanyaan"].tolist()
asli = uji["label"].tolist()
X = [bersihkan(k) for k in kalimat]

pred = list(model.predict(X))
conf = model.predict_proba(X).max(axis=1)
labels = list(model.classes_)

benar = sum(p == a for p, a in zip(pred, asli))
out = []
out.append(f"Model: {model.steps[-1][1]}")
out.append(f"Data uji: {len(asli)} kalimat, benar: {benar}")
out.append(f"F1 macro: {f1_score(asli, pred, average='macro'):.3f}")
out.append("")
out.append(classification_report(asli, pred, labels=labels, digits=2))
out.append("Confusion matrix (baris = label asli, kolom = tebakan):")
out.append(str(pd.DataFrame(confusion_matrix(asli, pred, labels=labels), index=labels, columns=labels)))
out.append("")
out.append("Kalimat yang salah:")
for k, a, p, c in zip(kalimat, asli, pred, conf):
    if a != p:
        out.append(f"  {k} | {a} -> {p} | conf {c:.2f}")

teks = "\n".join(out)
print(teks)
with open("hasil_evaluasi_final.txt", "w", encoding="utf-8") as f:
    f.write(teks)
    

# kode ini hanya untuk memuat model lalu menguji. Tidak melatih, tidak menyimpan model.