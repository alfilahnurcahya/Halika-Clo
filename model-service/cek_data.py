import glob
import pandas as pd

BARU = "data/halikaclo_intent_dataset.xlsx"
arsip = glob.glob("data/archive/*.xlsx")
print("file di archive:", arsip)

sheets = pd.ExcelFile(BARU).sheet_names
print("sheet di file baru:", sheets)

SHEET = next(s for s in sheets if s.startswith("Dataset"))  # sama seperti baris 13 latih_model.py
print("sheet dipakai:", SHEET, "\n")

a = pd.read_excel(arsip[0], sheet_name=SHEET).dropna(subset=["pertanyaan"])
b = pd.read_excel(BARU, sheet_name=SHEET).dropna(subset=["pertanyaan"])

print("baris lama:", len(a), "| baris baru:", len(b), "| selisih:", len(b) - len(a))
print("\nLAMA")
print(a.groupby(["label", "split"]).size().unstack(fill_value=0))
print("\nBARU")
print(b.groupby(["label", "split"]).size().unstack(fill_value=0))

print("\nbaris lama yang hilang/berubah:", len(set(a["pertanyaan"]) - set(b["pertanyaan"])))
print("pertanyaan dobel:", b["pertanyaan"].duplicated().sum())
print("ada di latih dan uji sekaligus:",
      len(set(b[b["split"] == "latih"]["pertanyaan"]) & set(b[b["split"] == "uji"]["pertanyaan"])))