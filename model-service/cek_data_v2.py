import pandas as pd

# 1. baca + buang baris kosong DULU
v2 = pd.read_excel("data/archive/halikaclo_intent_dataset_v2.xlsx", sheet_name="Dataset_Intent").dropna(subset=["pertanyaan"])
baru = pd.read_excel("data/halikaclo_intent_dataset.xlsx", sheet_name="Dataset_Intent").dropna(subset=["pertanyaan"])
print(len(v2), len(baru))   # 197 237

# 2. baru merge
gab = v2.merge(baru, on="pertanyaan", how="outer", suffixes=("_v2", "_baru"), indicator=True)
print(gab["_merge"].value_counts())   # harapan: both 197, right_only 40, left_only 0

# 3. cek label/split berubah
ada = gab[gab["_merge"] == "both"]
print(ada[(ada["label_v2"] != ada["label_baru"]) | (ada["split_v2"] != ada["split_baru"])])   # harus kosong

# 4. isi tambahan Daffa
tambahan = gab[gab["_merge"] == "right_only"]
print(tambahan.groupby(["split_baru", "label_baru"]).size())