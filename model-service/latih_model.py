import re
import pandas as pd
import joblib
from sklearn.pipeline import Pipeline
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB
from sklearn.metrics import classification_report, f1_score
from sklearn.metrics import confusion_matrix
from sklearn.model_selection import cross_val_score, StratifiedKFold


# BACA DATA
df = pd.read_excel("data/halikaclo_intent_dataset.xlsx", sheet_name="Dataset_Intent")
df = df.dropna(subset=["pertanyaan"])

# BERSIHKAN TEKS 
def bersihkan(teks):
    teks = str(teks).lower() # huruf kecil semua
    teks = re.sub(r"[^\w\s]", " ", teks) # tanda baca jadi spasi
    return re.sub(r"\s+", " ", teks).strip()  # rapikan spasi ganda

df["teks_bersih"] = df["pertanyaan"].apply(bersihkan)


# PISAH DATA LATIH DAN UJI
latih = df[df["split"] == "latih"]
uji = df[df["split"] == "uji"]

X_latih = latih["teks_bersih"]
y_latih = latih["label"]
X_uji = uji["teks_bersih"]
y_uji = uji["label"]


# MODEL 1 - LOGISTIC REGRESSION
model_logreg = Pipeline([
    ("tfidf", TfidfVectorizer(token_pattern=r"(?u)\b\w+\b")),
    ("clf", LogisticRegression(max_iter=1000)),
])
model_logreg.fit(X_latih, y_latih)
pred_logreg = model_logreg.predict(X_uji)

print("  LOGISTIC REGRESSION  ")
print("F1 macro:", round(f1_score(y_uji, pred_logreg, average="macro"), 3))
print(classification_report(y_uji, pred_logreg, zero_division=0))
print("CONFUSION MATRIX LOGREG")
print(confusion_matrix(y_uji, pred_logreg, labels=sorted(set(y_uji))))
print("urutan label:", sorted(set(y_uji)))

salah_logreg = [
    (teks, benar, tebak)
    for teks, benar, tebak in zip(X_uji, y_uji, pred_logreg)
    if benar != tebak
]
print("KALIMAT SALAH LOGREG:", len(salah_logreg))
for teks, benar, tebak in salah_logreg:
    print(f"- {teks} | benar: {benar} | tebakan: {tebak}")


# MODEL 2 - NAIVE BAYES 
model_nb = Pipeline([
    ("tfidf", TfidfVectorizer(token_pattern=r"(?u)\b\w+\b")),
    ("clf", MultinomialNB()),
])
model_nb.fit(X_latih, y_latih)
pred_nb = model_nb.predict(X_uji)

print("=== NAIVE BAYES ===")
print("F1 macro:", round(f1_score(y_uji, pred_nb, average="macro"), 3))
print(classification_report(y_uji, pred_nb, zero_division=0))


# LANGKAH 6: SIMPAN MODEL (isi setelah lihat hasil di atas)
# Ganti model_logreg dengan model_nb kalau Naive Bayes yang menang.
model_terpilih = model_logreg
joblib.dump(model_terpilih, "model_intent.joblib")
print("Model tersimpan: model_intent.joblib")

#  CEK ERROR NAIVE BAYES
urutan_label = ["luar_konteks", "tanya_stok", "tanya_ukuran", "tanya_warna_bahan"]
print(confusion_matrix(y_uji, pred_nb, labels=urutan_label))

hasil = uji.copy()
hasil["tebakan"] = pred_nb
salah = hasil[hasil["label"] != hasil["tebakan"]]
print(salah[["pertanyaan", "label", "tebakan"]].to_string())

for kata in ["bahan", "bahannya", "kain", "kainnya", "muat", "xl", "panjang", "melar", "kusut"]:
    jumlah = latih["teks_bersih"].str.contains(r"\b" + kata + r"\b").sum()
    print(kata, jumlah)
    
# Cek 1: lihat isi di dalam kotak Pipeline
print(type(model_logreg.named_steps["clf"]).__name__)   # harus LogisticRegression
print(type(model_nb.named_steps["clf"]).__name__)       # harus MultinomialNB

# Cek 2: bandingkan tingkat keyakinan kedua model
proba_lr = model_logreg.predict_proba(X_uji)
proba_nb = model_nb.predict_proba(X_uji)
print("Tebakan sama semua?", (pred_logreg == pred_nb).all())
print("Rata-rata beda keyakinan:", abs(proba_lr - proba_nb).mean().round(3))

print(type(model_logreg))
print(X_latih[:3])
cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
for nama, model in [("LogReg", model_logreg), ("NaiveBayes", model_nb)]:
    skor = cross_val_score(model, X_latih, y_latih, cv=cv, scoring="f1_macro")
    print(nama, "->", skor.round(3), "| rata-rata", skor.mean().round(3), "+/-", skor.std().round(3))