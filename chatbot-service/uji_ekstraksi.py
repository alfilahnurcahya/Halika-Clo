"""Menguji ekstraksi produk (ekstraksi.py) terhadap label berbasis UUID, sesuai KONTRAK API V2.

Cek satu kalimat : python uji_ekstraksi.py --tanya "kemeja sailor cream ada min?"
Uji seluruh label: python uji_ekstraksi.py
                   python uji_ekstraksi.py --label label_ekstraksi.csv --produk produk_bersih.csv

Kolom label_ekstraksi.csv (dibuat oleh buat_label_ekstraksi.py):
  pertanyaan      kalimat pelanggan
  expectedStatus  exact | ambiguous | multiple | not_found (kosong = status tidak dinilai)
  variantId       UUID varian yang benar (hanya untuk exact). Kalau kosong, dicari lewat variantName.
  productId       UUID produk induk yang benar. Kalau kosong, dicari lewat productName / variantName.
  dinilai         "tidak" = baris dilewati (misalnya bergantung konteks percakapan sebelumnya)

Yang diperiksa per baris (hanya kolom yang terisi):
  status     status hasil ekstraksi sama dengan expectedStatus
  variantId  hasil variant_id sama dengan label. Kalau salah tapi varian yang benar ada di antara
             kandidat, dilaporkan sebagai KANDIDAT (hampir benar), bukan SALAH
  productId  hasil product_id sama dengan label (aturan kontrak: terisi saat satu induk jelas)
Aturan kontrak yang selalu diperiksa: status exact harus mengisi product_id dan variant_id,
sedangkan multiple dan not_found tidak boleh mengisi keduanya.

Exit code 1 kalau ada baris SALAH/KANDIDAT, jadi bisa dipakai sebagai uji otomatis.
"""

import argparse
import csv
import json
import sys

from ekstraksi import ekstrak, muat_produk_csv, status_produk


def uji_satu(pesan, produk):
    e = ekstrak(pesan, produk)
    ringkas = ekstrak(pesan, produk)
    ringkas["status"] = status_produk(e)
    print(json.dumps(ringkas, ensure_ascii=False, indent=2))
    nama = {p["id"]: p["nama"] for p in produk}
    for i, g in enumerate(e["grup_produk"], 1):
        print(f"grup {i}: " + ", ".join(f"{x} ({nama[x]})" for x in g))
    if not e["grup_produk"]:
        print("tidak ada produk yang dikenali")


def _kosong(v):
    return v is None or str(v).strip().lower() in ("", "null", "none", "nan")


def _baca_label(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def uji_label(path_label, produk, out):
    per_id = {p["id"]: p for p in produk}
    per_nama = {p["nama"]: p for p in produk}
    induk = {}
    for p in produk:
        induk.setdefault(p["nama_induk"], set()).add(p["product_id"])

    hasil, dilewati, rusak = [], 0, []
    for no, r in enumerate(_baca_label(path_label), 2):  # baris 1 = header
        if str(r.get("dinilai", "ya")).strip().lower() == "tidak":
            dilewati += 1
            continue
        # --- tentukan label yang benar (UUID menang atas nama) ---
        vid = None if _kosong(r.get("variantId")) else r["variantId"].strip()
        pid = None if _kosong(r.get("productId")) else r["productId"].strip()
        if vid is None and not _kosong(r.get("variantName")):
            p = per_nama.get(r["variantName"].strip())
            if p is None:
                rusak.append(
                    f"baris {no}: variantName tidak ada di katalog: {r['variantName']!r}"
                )
                continue
            vid = p["id"]
        if vid is not None and vid not in per_id:
            rusak.append(f"baris {no}: variantId tidak ada di katalog: {vid}")
            continue
        if pid is None and vid is not None:
            pid = per_id[vid]["product_id"]
        if pid is None and not _kosong(r.get("productName")):
            ids = induk.get(r["productName"].strip(), set())
            if len(ids) != 1:
                rusak.append(
                    f"baris {no}: productName tidak ada/tidak unik: {r['productName']!r}"
                )
                continue
            pid = next(iter(ids))
        status_benar = (
            "" if _kosong(r.get("expectedStatus")) else r["expectedStatus"].strip()
        )

        # --- jalankan ekstraksi ---
        e = ekstrak(r["pertanyaan"], produk)
        status = status_produk(e)
        kandidat = [i for g in e["grup_produk"] for i in g]
        cek = {}
        if status_benar:
            cek["status"] = "OK" if status == status_benar else "SALAH"
        if vid:
            if e["variant_id"] == vid:
                cek["variantId"] = "OK"
            else:
                cek["variantId"] = "KANDIDAT" if vid in kandidat else "SALAH"
        if pid:
            cek["productId"] = "OK" if e["product_id"] == pid else "SALAH"
        # aturan kontrak yang berlaku untuk semua baris
        if status == "exact" and not (e["product_id"] and e["variant_id"]):
            cek["kontrak"] = "SALAH"
        if status in ("multiple", "not_found") and (e["product_id"] or e["variant_id"]):
            cek["kontrak"] = "SALAH"
        hasil.append(
            {
                "baris": no,
                "pertanyaan": r["pertanyaan"],
                "status_benar": status_benar,
                "status_hasil": status,
                "variant_benar": per_id[vid]["nama"] if vid else "",
                "variant_hasil": (
                    per_id[e["variant_id"]]["nama"] if e["variant_id"] else ""
                ),
                "kandidat": " | ".join(per_id[i]["nama"] for i in kandidat),
                "productId_benar": pid or "",
                "productId_hasil": e["product_id"] or "",
                "pemeriksaan": ";".join(f"{k}={v}" for k, v in cek.items()),
                "catatan": r.get("catatan", ""),
                "_cek": cek,
            }
        )

    if rusak:
        print("LABEL BERMASALAH (perbaiki dulu):")
        for m in rusak:
            print("  -", m)
        sys.exit(2)

    with open(out, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=[k for k in hasil[0] if k != "_cek"])
        w.writeheader()
        w.writerows({k: v for k, v in h.items() if k != "_cek"} for h in hasil)

    print(f"Baris dinilai: {len(hasil)} | dilewati (dinilai=tidak): {dilewati}\n")
    for aspek in ("status", "variantId", "productId", "kontrak"):
        nilai = [h["_cek"][aspek] for h in hasil if aspek in h["_cek"]]
        if nilai:
            ok = (
                nilai.count("OK")
                if aspek != "kontrak"
                else len(nilai) - nilai.count("SALAH")
            )
            extra = (
                f" (+{nilai.count('KANDIDAT')} hampir benar: varian benar ada di kandidat)"
                if "KANDIDAT" in nilai
                else ""
            )
            print(f"  {aspek:9s}: {ok}/{len(nilai)} = {ok / len(nilai):.0%}{extra}")
    print("\nMatriks status (baris = seharusnya, kolom = hasil):")
    semua = ["exact", "ambiguous", "multiple", "not_found"]
    print("  " + " " * 10 + "".join(f"{s:>11}" for s in semua))
    for b in semua:
        baris = [h for h in hasil if h["status_benar"] == b]
        if baris:
            print(
                f"  {b:10s}"
                + "".join(
                    f"{sum(1 for h in baris if h['status_hasil'] == s):>11}"
                    for s in semua
                )
            )

    gagal = [
        h
        for h in hasil
        if any(v != "OK" for k, v in h["_cek"].items() if k != "kontrak")
        or h["_cek"].get("kontrak") == "SALAH"
    ]
    for h in gagal:
        print(
            f"\n[{'; '.join(f'{k}={v}' for k, v in h['_cek'].items() if v != 'OK')}] baris {h['baris']}: {h['pertanyaan']!r}"
        )
        print(
            f"   seharusnya: status={h['status_benar'] or '-'} varian={h['variant_benar'] or '-'}"
        )
        print(
            f"   hasil     : status={h['status_hasil']} varian={h['variant_hasil'] or '-'} kandidat={h['kandidat'] or '-'}"
        )
        if h["catatan"]:
            print(f"   catatan   : {h['catatan']}")
    print(f"\nDetail per pertanyaan: {out}")
    sys.exit(1 if gagal else 0)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--tanya")
    ap.add_argument("--label", default="label_ekstraksi.csv")
    ap.add_argument("--produk", default="produk_bersih.csv")
    ap.add_argument("--out", default="hasil_uji_ekstraksi.csv")
    a = ap.parse_args()
    daftar = muat_produk_csv(a.produk)
    if a.tanya:
        uji_satu(a.tanya, daftar)
    else:
        uji_label(a.label, daftar, a.out)
