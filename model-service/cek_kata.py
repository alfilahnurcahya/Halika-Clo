import pandas as pd

d = pd.read_excel("data/halikaclo_intent_dataset.xlsx",
    sheet_name="Dataset_Intent").dropna(subset=["pertanyaan"])
idc = d.columns[0]
for kata in ["kusut", "melar"]:
    m = d["pertanyaan"].str.contains(kata, case=False)
    print("\n==", kata, "==")
    print(d.loc[m, [idc, "pertanyaan", "label", "split"]].to_string(index=False))