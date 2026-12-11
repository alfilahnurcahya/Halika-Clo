import pandas as pd
from difflib import SequenceMatcher

# baca file lama (v2) dan file baru, buang baris kosong DULU
v2 = pd.read_excel("data/archive/halikaclo_intent_dataset_v2.xlsx",
                sheet_name="Dataset_Intent").dropna(subset=["pertanyaan"])
baru = pd.read_excel("data/halikaclo_intent_dataset.xlsx",
                sheet_name="Dataset_Intent").dropna(subset=["pertanyaan"])
print(len(v2), len(baru))          # harapan: 197 237

id_col = baru.columns[0] 

# ambil hanya baris tambahan Daffa (kalimatnya tidak ada di v2)
tambahan = baru[~baru["pertanyaan"].isin(v2["pertanyaan"])]
print(len(tambahan))               # harapan: 40
print(tambahan.groupby(["split", "label"]).size())

# kandidat = baris tambahan yang masih di latih, lalu acak 2 per label
kandidat = tambahan[tambahan["split"] == "latih"]
terpilih = kandidat.groupby("label").sample(n=2, random_state=42)

# tampilkan + cari kalimat latih yang paling mirip
latih = baru[baru["split"] == "latih"]
for _, r in terpilih.iterrows():
    lain = latih[latih["pertanyaan"] != r["pertanyaan"]]
    skor = lain["pertanyaan"].apply(
        lambda s: SequenceMatcher(None, r["pertanyaan"].lower(), s.lower()).ratio())
    j = skor.idxmax()
    print("\n", r[id_col], "|", r["label"], "|", r["pertanyaan"])
    print("   paling mirip:", lain.loc[j, "pertanyaan"], "| skor", round(skor[j], 2))