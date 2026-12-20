"""Penyusunan jawaban deterministik berdasarkan hasil ekstraksi dan katalog."""

from aturan_intent import (
    RE_DETAIL_UKURAN,
    RE_RESTOCK,
    RE_SIFAT_KAIN,
    RE_TANYA_BAHAN,
    subtipe_luar_konteks,
)
from ekstraksi import kata_warna, nama_dasar

MODEL_DUMMY = {"basic"}
SALAM_PEMBUKA = "Halo kak! "
PESAN_KLARIFIKASI = "Maaf kak, bisa dijelaskan lagi pertanyaannya?"


def _satu_induk(k):
    """Memastikan semua varian berasal dari satu produk induk."""
    return len({p["product_id"] for p in k}) == 1


def rekomendasi(p, produk, n=2):
    sisa = [q for q in produk if q["id"] != p["id"] and q["stok"] > 0]
    sejenis = [
        q for q in sisa if p["jenis"] and q["jenis"] == p["jenis"]
    ]  # kategori boleh null
    return [q["nama"] for q in (sejenis or sisa)[:n]]


def _sisa_keluarga(p, produk):
    """Mengambil varian lain dari produk induk yang sama dan masih tersedia."""
    return [
        q
        for q in produk
        if q["product_id"] == p["product_id"] and q["id"] != p["id"] and q["stok"] > 0
    ]


def _label_grup(k):
    """Nama untuk menyebut sekelompok varian. Kategori boleh null, jadi jangan pernah mengembalikan None."""
    if _satu_induk(k):
        return nama_dasar(k[0])
    # beberapa produk induk: pakai awalan nama yang sama ('Kemeja Kotak'), bukan hanya jenis ('Kemeja'),
    # supaya 'Kemeja Kotak tidak tersedia warna hitam' tidak terdengar seperti semua kemeja tidak berwarna hitam.
    awalan = []
    for kata in zip(*(nama_dasar(p).split() for p in k)):
        if len({x.lower() for x in kata}) != 1:
            break
        awalan.append(kata[0])
    return " ".join(awalan) or k[0]["jenis"] or nama_dasar(k[0])


def _sebut_warna(daftar, maks=4):
    warna = [q["warna"] for q in daftar if q["warna"]]
    if len(warna) > maks:
        return ", ".join(warna[:maks]) + f", dan {len(warna) - maks} warna lainnya"
    if len(warna) > 1:
        return ", ".join(warna[:-1]) + " dan " + warna[-1]
    return "".join(warna)


def jawab_luar_konteks(e):
    sub = subtipe_luar_konteks(e)
    if sub == "sapaan":
        if "terima kasih" in e["teks"]:
            return "Sama-sama kak, senang bisa membantu!"
        return "Halo kak! Mau tanya stok, ukuran, warna, atau bahan produk yang mana?"
    if sub == "toko_tak_didukung":
        return (
            "Untuk hal itu kakak bisa langsung tanya admin Halika.Clo ya. "
            "Aku bisa bantu cek stok, ukuran, warna, dan bahan produk."
        )
    if sub == "tidak_jelas":
        return "Maaf kak, bisa dijelaskan lagi pertanyaannya?"
    return (
        "Maaf kak, aku hanya bisa membantu soal produk Halika.Clo "
        "seperti stok, ukuran, warna, dan bahan."
    )


def minta_produk(e, produk):
    """Tidak ada produk yang dikenali. Daftar produk tidak disebut karena bisa panjang dan berubah."""
    if e.get(
        "tidak_ditemukan"
    ):  # mis. 'celana jeans': ada jenis dan warnanya, tapi bukan produk yang dimaksud
        return (
            f"Maaf kak, aku belum menemukan {e['tidak_ditemukan'][0]} di Halika.Clo. "
            "Boleh sebutkan nama produk yang kakak maksud?"
        ), []
    if e["warna"]:
        w = e["warna"][0]
        if w in kata_warna(produk):
            return (
                f"Warna {w} untuk produk yang mana ya kak? Sebutkan nama produknya.",
                [],
            )
        return f"Maaf kak, saat ini belum ada produk warna {w}.", []
    return "Produk apa yang ingin kakak tanyakan? Sebutkan nama produknya ya.", []


def klarifikasi(k):
    if _satu_induk(k) and all(p["warna"] for p in k):
        return f"{nama_dasar(k[0])} yang warna apa kak?"
    jenis = {p["jenis"] for p in k}
    if len(jenis) == 1 and None not in jenis:
        return f"{jenis.pop()} yang mana ya kak? Boleh sebutkan motif atau warnanya."
    return "Maksud kakak produk yang mana ya? Boleh sebutkan nama lengkap produknya."


def jawab_stok(p, e, produk):
    nama = p["nama"]
    if RE_RESTOCK.search(e["teks"]):
        kondisi = "sedang habis" if p["stok"] == 0 else f"tersisa {p['stok']} pcs"
        return (
            f"Jadwal restock {nama} belum tercatat, stok saat ini {kondisi}. "
            "Untuk kepastian restock, kakak bisa tanya admin ya."
        ), [nama]
    if p["stok"] == 0:
        sisa = _sisa_keluarga(p, produk)
        if sisa and p["warna"]:  # warna lain di produk yang sama masih ada
            dasar = nama_dasar(p)
            teks = (
                f"Mohon maaf kak, {dasar} warna {p['warna']} saat ini sedang kosong. "
                f"Warna {_sebut_warna(sisa)} masih tersedia ya kak."
            )
            wajib = [dasar, p["warna"]] + [q["warna"] for q in sisa[:4] if q["warna"]]
            return teks, wajib
        saran = rekomendasi(p, produk)
        tambahan = f" Kakak bisa lihat {' atau '.join(saran)}." if saran else ""
        return f"Stok {nama} sedang habis.{tambahan}", [nama]
    catatan = f" Produk ini {p['ukuran']}." if e["ukuran"] and p["ukuran"] else ""
    return f"Stok {nama} tersisa {p['stok']} pcs.{catatan}", [nama]


def jawab_stok_keluarga(k, e, produk):
    """Pertanyaan umum tanpa warna, misalnya 'kemeja sailor ada min?'. k berisi semua varian."""
    dasar = nama_dasar(k[0])
    if RE_RESTOCK.search(e["teks"]):
        return (
            f"Jadwal restock {dasar} belum tercatat. "
            "Untuk kepastian restock, kakak bisa tanya admin ya."
        ), [dasar]
    ada = [p for p in k if p["stok"] > 0]
    if not ada:
        saran = rekomendasi(k[0], produk)
        tambahan = f" Kakak bisa lihat {' atau '.join(saran)}." if saran else ""
        return f"Mohon maaf kak, {dasar} sedang habis semua.{tambahan}", [dasar]
    return f"Ada kak! {dasar} masih tersedia. Kakak mau warna yang mana?", [dasar]


def jawab_ukuran(p, e):
    nama, ukuran = p["nama"], p["ukuran"]
    if not ukuran:
        return f"Ukuran {nama} belum tercatat, kakak bisa tanya admin ya.", [nama]
    if e["ukuran"]:
        t = f"{nama} hanya tersedia dalam ukuran {ukuran}, tidak ada ukuran {', '.join(e['ukuran'])}."
    else:
        t = f"{nama} tersedia dalam ukuran {ukuran}."
    if RE_DETAIL_UKURAN.search(e["teks"]):
        t += " Detail ukuran (cm / rekomendasi berat badan) belum tersedia, kakak bisa tanya admin ya."
    return t, [nama]


def jawab_ukuran_umum(e, produk):
    """Pertanyaan ukuran tanpa menyebut produk. Jawabannya diambil dari ukuran semua produk."""
    ukuran_toko = list(dict.fromkeys(p["ukuran"] for p in produk if p["ukuran"]))
    if not ukuran_toko:
        return "Info ukuran belum tercatat, kakak bisa tanya admin ya.", []
    if len(ukuran_toko) == 1:
        t = f"Semua produk Halika.Clo ukurannya {ukuran_toko[0]}, kak."
        tidak_ada = [
            u for u in e["ukuran"] if u not in {x.upper() for x in ukuran_toko}
        ]
        if tidak_ada:
            t = f"Semua produk Halika.Clo ukurannya {ukuran_toko[0]}, jadi tidak ada ukuran {', '.join(tidak_ada)} kak."
    else:
        t = (
            f"Ukuran di Halika.Clo berbeda-beda tiap produk ({', '.join(ukuran_toko)}). "
            "Kakak mau tanya produk yang mana?"
        )
    if RE_DETAIL_UKURAN.search(e["teks"]):
        t += " Detail ukuran (cm / rekomendasi berat badan) belum tersedia, kakak bisa tanya admin ya."
    return t, ukuran_toko


def jawab_warna_bahan(k, e):
    """Return (teks, kata_wajib), atau None kalau harus minta klarifikasi."""
    if e["warna_tak_ada"]:
        ada = list(dict.fromkeys(p["warna"] for p in k if p["warna"]))
        jenis = _label_grup(k)
        t = f"{jenis} tidak tersedia warna {', '.join(e['warna_tak_ada'])}."
        if ada:
            t += f" Warna yang ada: {', '.join(ada)}."
        return t, [jenis]
    if len(k) > 1:
        if not _satu_induk(k) or not all(p["warna"] for p in k):
            return None  # beda produk, minta klarifikasi
        dasar = nama_dasar(k[0])
        t = f"{dasar} ada dalam warna {', '.join(p['warna'] for p in k)}."
        habis = [p["warna"] for p in k if p["stok"] == 0]
        if habis:
            t += f" Yang sedang habis: {', '.join(habis)}."
        return t, [dasar]
    p = k[0]
    rinci = [f"warna {p['warna']}" if p["warna"] else "warna belum tercatat"]
    if p["motif"]:
        rinci.append(
            "bermotif" if p["motif"].lower() == "motif" else f"motif {p['motif']}"
        )
    if p["model"] and p["model"].lower() not in MODEL_DUMMY:
        rinci.append(f"model {p['model']}")
    rinci.append(f"bahan {p['bahan']}" if p["bahan"] else "bahan belum tercatat")
    t = f"{p['nama']}: {', '.join(rinci)}."
    if (RE_TANYA_BAHAN.search(e["teks"]) and not p["bahan"]) or RE_SIFAT_KAIN.search(
        e["teks"]
    ):
        t += " Info bahan dan sifat kainnya belum tercatat, kakak bisa tanya admin ya."
    return t, [p["nama"]]


def jawab_satu_grup(intent, k, e, produk):
    if e["warna_tak_ada"] and intent in ("tanya_stok", "tanya_ukuran"):
        dasar = _label_grup(k)
        ada = [p for p in k if p["stok"] > 0 and p["warna"]]
        t = f"Mohon maaf kak, {dasar} tidak tersedia warna {', '.join(e['warna_tak_ada'])}."
        if ada:
            t += f" Warna yang masih ada: {_sebut_warna(ada)}."
        return t, [dasar]
    if intent == "tanya_warna_bahan":
        hasil = jawab_warna_bahan(k, e)
        if hasil:
            return hasil
    elif len(k) == 1:
        if intent == "tanya_stok":
            return jawab_stok(k[0], e, produk)
        return jawab_ukuran(k[0], e)
    elif intent == "tanya_stok" and _satu_induk(k):
        return jawab_stok_keluarga(k, e, produk)
    return klarifikasi(k), []


def susun_jawaban(intent, e, produk):
    """Return (teks, kata_wajib). kata_wajib dipakai untuk memeriksa hasil LLM."""
    if intent == "luar_konteks":
        return jawab_luar_konteks(e), []
    if not produk:
        return "Maaf kak, saat ini belum ada produk yang tersedia di katalog.", []
    if not e["grup"]:
        if intent == "tanya_ukuran":
            return jawab_ukuran_umum(e, produk)
        return minta_produk(e, produk)
    teks, wajib = [], []
    for k in e["grup"]:
        t, w = jawab_satu_grup(intent, k, e, produk)
        teks.append(t)
        wajib += w
    # sebagian pesan menyebut produk yang tidak ada ('celana aladin sama outer blazer'): bagian yang valid
    # tetap dijawab, bagian yang tidak ditemukan disebut terpisah supaya pelanggan tahu.
    if e.get("tidak_ditemukan"):
        teks.append(
            f"Maaf kak, aku belum menemukan {' dan '.join(e['tidak_ditemukan'])} di Halika.Clo."
        )
        if wajib:  # jawaban template langsung (tanpa LLM) tetap template langsung
            wajib += e["tidak_ditemukan"]
    return " ".join(teks), wajib


# Kalau kata-kata ini ada di jawaban asli tapi hilang di hasil LLM (atau sebaliknya), berarti LLM mengubah isi jawaban, misalnya 'stok habis' jadi 'masih tersedia'.
