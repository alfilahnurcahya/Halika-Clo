"""Menguji ekstraksi produk terhadap dataset intent (kolom id_produk), atau satu kalimat.

Satu kalimat : python uji_ekstraksi.py --tanya "kemeja sailor cream ada min?"
Satu dataset : python uji_ekstraksi.py --dataset halikaclo_intent_dataset_1.xlsx --produk produk_bersih.csv

Hasilnya dua file:
  hasil_uji_ekstraksi.csv : hasil per pertanyaan
  usulan_id_produk.csv    : usulan id_produk untuk pertanyaan yang belum berlabel, untuk diperiksa
                            pembuat dataset lalu ditempel ke kolom id_produk
"""
import argparse
import csv
import json

from ekstraksi import ekstrak, ekstrak_ringkas, muat_produk_csv, nama_disebut_utuh


def uji_satu(pesan, produk):
    e = ekstrak(pesan, produk)
    print(json.dumps(ekstrak_ringkas(pesan, produk), ensure_ascii=False, indent=2))
    nama = {p["id"]: p["nama"] for p in produk}
    for i, g in enumerate(e["grup_produk"], 1):
        print(f"grup {i}: " + ", ".join(f"{x} ({nama[x]})" for x in g))
    if not e["grup_produk"]:
        print("tidak ada produk yang dikenali")


def _tulis(path, baris):
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(baris[0]))
        w.writeheader()
        w.writerows(baris)


def uji_dataset(path_dataset, sheet, produk, out, out_usulan):
    import pandas as pd
    df = pd.read_excel(path_dataset, sheet_name=sheet).dropna(subset=["pertanyaan", "label"])
    if "id_produk" not in df.columns:
        raise SystemExit("Kolom id_produk tidak ada di dataset.")
    nama = {p["id"]: p["nama"] for p in produk}
    obj = {p["id"]: p for p in produk}
    baris, usulan = [], []
    for _, r in df.iterrows():
        e = ekstrak(str(r.pertanyaan), produk)
        semua = [i for g in e["grup_produk"] for i in g]
        benar = None if pd.isna(r.id_produk) else str(r.id_produk).strip()
        if benar:
            if e["id_produk"] == benar:
                status = "tepat"
            elif benar in semua:
                status = "ambigu"            # produk benar ada di kandidat tapi belum dipilih satu
            elif not semua:
                status = "tidak_dikenali"
            else:
                status = "salah"
        elif e["id_produk"]:
            status = "belum_berlabel"        # bukan kesalahan, tapi karena belum punya label id_produk
            kuat = nama_disebut_utuh(str(r.pertanyaan), obj[e["id_produk"]])
            usulan.append({"pertanyaan": r.pertanyaan, "label_intent": r.label,
                           "usulan_id_produk": e["id_produk"], "nama_produk": nama[e["id_produk"]],
                           "kekuatan": "kuat (nama disebut utuh)" if kuat else "CEK (nama tidak utuh)"})
        elif semua:
            status = "kandidat_tanpa_id"     # menyebut jenis umum, id sengaja kosong
        else:
            status = "benar_tanpa_produk"
        baris.append({"pertanyaan": r.pertanyaan, "id_dataset": benar or "", "id_hasil": e["id_produk"] or "",
                      "kandidat": " | ".join(semua), "ukuran": ",".join(e["ukuran"]),
                      "warna": ",".join(e["warna"]), "status": status})
    _tulis(out, baris)
    if usulan:
        _tulis(out_usulan, usulan)

    ber = [b for b in baris if b["id_dataset"]]
    tanpa = [b for b in baris if not b["id_dataset"]]

    def hit(daftar, status):
        return sum(b["status"] == status for b in daftar)

    print(f"Pertanyaan di dataset: {len(baris)} | berlabel id_produk: {len(ber)} | belum berlabel: {len(tanpa)}\n")
    print(f"== A. Pertanyaan BERLABEL id_produk ({len(ber)}), inilah yang dinilai ==")
    for s, ket in [("tepat", "tepat satu produk benar"), ("ambigu", "ambigu (benar ada di kandidat)"),
                   ("tidak_dikenali", "tidak dikenali"), ("salah", "salah produk")]:
        n = hit(ber, s)
        print(f"  {ket:34s}: {n:3d} ({n / max(len(ber), 1):.0%})")
    print(f"\n== B. Pertanyaan BELUM berlabel id_produk ({len(tanpa)}), TIDAK dinilai ==")
    print(f"  tanpa produk (benar kosong)       : {hit(tanpa, 'benar_tanpa_produk')}")
    print(f"  jenis umum, id sengaja kosong     : {hit(tanpa, 'kandidat_tanpa_id')}")
    print(f"  ekstraksi mengusulkan id_produk   : {hit(tanpa, 'belum_berlabel')}  (bukan kesalahan: label perlu dilengkapi)")
    cek = [u for u in usulan if u["kekuatan"].startswith("CEK")]
    print(f"      di antaranya nama produk disebut utuh: {len(usulan) - len(cek)}, perlu dicek manual: {len(cek)}")
    for status, judul in [("tidak_dikenali", "Tidak dikenali"), ("salah", "Salah produk")]:
        for b in baris:
            if b["status"] == status:
                print(f"\n[{judul}] {b['pertanyaan']!r}\n   dataset={b['id_dataset'] or '-'} hasil={b['id_hasil'] or '-'}"
                      f" kandidat={b['kandidat'] or '-'}")
    for u in cek:
        print(f"\n[Perlu dicek manual] {u['pertanyaan']!r}\n   usulan={u['usulan_id_produk']} ({u['nama_produk']})")
    print(f"\nDetail per pertanyaan : {out}")
    if usulan:
        print(f"Usulan id_produk      : {out_usulan}  <- kirim ke pembuat dataset untuk diverifikasi")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--tanya")
    ap.add_argument("--dataset", default="halikaclo_intent_dataset_1.xlsx")
    ap.add_argument("--sheet", default="Dataset_Intent")
    ap.add_argument("--produk", default="produk_bersih.csv")
    ap.add_argument("--out", default="hasil_uji_ekstraksi.csv")
    ap.add_argument("--out-usulan", default="usulan_id_produk.csv")
    a = ap.parse_args()
    daftar = muat_produk_csv(a.produk)
    if a.tanya:
        uji_satu(a.tanya, daftar)
    else:
        uji_dataset(a.dataset, a.sheet, daftar, a.out, a.out_usulan)