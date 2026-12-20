"""Aturan klasifikasi intent dan koreksi prediksi model."""

import os
import re

try:
    from config import AMBANG_CONFIDENCE as BATAS_KEYAKINAN
except ImportError:
    BATAS_KEYAKINAN = float(os.getenv("AMBANG_CONFIDENCE", "0.35"))

_batas = os.getenv("TANPA_PENANDA_MAKS_CONFIDENCE")
TANPA_PENANDA_MAKS_CONFIDENCE = float(_batas) if _batas else None

RE_DETAIL_UKURAN = re.compile(
    r"\b(cm|kg|bb|tb|lingkar|panjang|lebar|muat|kebesaran|kekecilan|"
    r"kepanjangan|jumbo|anak|badan|tinggi)\b"
)
RE_SIFAT_KAIN = re.compile(
    r"\b(adem|tebal|tebel|tipis|nerawang|tembus|gerah|kusut|melar|lembut|panas)\b"
)
RE_TANYA_BAHAN = re.compile(r"\b(bahan|kain)\b")
RE_RESTOCK = re.compile(r"\b(restock|kapan)\b")
RE_ADMIN = re.compile(
    r"\b(ongkir|cod|diskon|retur|tukar|resi|kirim|bayar|pembayaran|alamat|toko|nego|reseller|"
    r"dropship|pesan|order|pesanan|komplain|keluhan|kecewa|rusak|cacat)\b"
    r"|\b(ig|instagram|tiktok)\s+nya\b"
    r"|\b(jam (buka|tutup|operasional)|buka jam|tutup jam|(buka|tutup) sampai jam)\b"
)
RE_HARGA = re.compile(
    r"\b(harga|berapaan|price list|pricelist|rb|ribu|duit|promo|satuan)\b"
)
# kalimat yang juga menanyakan stok/ukuran/warna/bahan tidak dianggap pertanyaan harga
RE_TANYA_PRODUK = re.compile(
    r"\b(stok|ready|tersedia|sisa|habis|kosong|ukuran|size|warna|bahan|kain|muat)\b"
)

# sapaan dihitung kalau ada di awal kalimat ('malam kak'), bukan di tengah ('skor bola tadi malam')
SALAM_KUAT = {"halo", "hallo", "hai", "hi", "permisi", "assalamualaikum", "selamat"}
SALAM_WAKTU = {"pagi", "siang", "sore", "malam"}
UCAPAN = {"oke", "ok", "sip", "noted", "siap", "baik", "mantap"}
PANGGILAN = {"kak", "kakak", "admin", "p", "ka"}
# kata yang menandakan pertanyaan harga itu tentang toko ini ('harganya berapa kak'), bukan 'harga emas'
KATA_RUJUKAN_TOKO = {"kak", "min", "admin", "baju", "produk", "barang"}


def _sapaan(kata):
    if not kata:
        return False
    awal = kata[0]
    if awal in SALAM_KUAT:
        return len(kata) <= 8
    if awal in SALAM_WAKTU:
        return len(kata) <= 3 or (kata[1] in PANGGILAN and len(kata) <= 8)
    if awal in UCAPAN:
        return len(kata) <= 4
    return False


def subtipe_luar_konteks(e):
    """sapaan, toko_tak_didukung, off_topic, atau tidak_jelas (sama dengan kolom subtipe di dataset)."""
    t = e["teks"]
    kata = t.split()
    if "terima kasih" in t:
        return "sapaan"
    # urusan toko: kata kunci toko/kirim/bayar, menyebut produk, atau kata harga + kata rujukan toko
    if (
        RE_ADMIN.search(t)
        or e["grup"]
        or (RE_HARGA.search(t) and set(kata) & KATA_RUJUKAN_TOKO)
    ):
        return "toko_tak_didukung"
    if _sapaan(kata) or (kata and set(kata) <= PANGGILAN):
        return "sapaan"
    if len(kata) <= 1:
        return "tidak_jelas"
    return "off_topic"


CUE_INTENT = {
    "tanya_stok": re.compile(
        r"\b(stok|ready|tersedia|sisa|habis|kosong|ada|masih|restock|kapan|tinggal|bisa|order|pesan|po)\b"
    ),
    "tanya_ukuran": re.compile(
        r"\b(ukuran|size|muat|cm|kg|bb|tb|lingkar|panjang|lebar|kebesaran|kekecilan|kepanjangan|jumbo|"
        r"badan|tinggi|longgar|ngepas|pas|besar|kecil|sempit|all|fit)\b|\bmelar"
    ),
    "tanya_warna_bahan": re.compile(
        r"\b(warna|bahan|kain|motif|model|katun|adem|tebal|tebel|tipis|nerawang|tembus|gerah|lembut|panas|"
        r"jenis|material)\b|\b(kusut|molor|cuci|luntur|susut|pudar|melar)\w*"
    ),
}


RE_BERAPA = re.compile(r"\bberapa\b")


def koreksi_intent(intent, e, confidence=None):
    """Aturan pengaman di atas hasil model, berlaku apa pun tebakan modelnya.
    Return (intent, alasan): alasan harga, layanan_toko, atau tanpa_penanda kalau aturan
    menetapkan luar_konteks, selain itu None dan intent dari model dipakai."""
    t = e["teks"]
    ada_penanda = any(cue.search(t) for cue in CUE_INTENT.values())
    # Harga tidak termasuk cakupan chatbot MVP.
    if RE_HARGA.search(t) and not RE_TANYA_PRODUK.search(t):
        return "luar_konteks", "harga"
    if (
        RE_BERAPA.search(t)
        and e["grup"]
        and not ada_penanda
        and not RE_TANYA_PRODUK.search(t)
    ):
        return "luar_konteks", "harga"  # 'rok kaktus brp'
    # urusan toko (cod, ongkir, dst.) tanpa menyebut produk
    if RE_ADMIN.search(t) and not e["grup"]:
        return "luar_konteks", "layanan_toko"
    # tidak ada produk, ukuran, warna, maupun kata penanda produk
    if not (e["grup"] or e["ukuran"] or e["warna"]) and not ada_penanda:
        if (
            TANPA_PENANDA_MAKS_CONFIDENCE is None
            or confidence is None
            or confidence < TANPA_PENANDA_MAKS_CONFIDENCE
        ):
            return "luar_konteks", "tanpa_penanda"
    return intent, None
