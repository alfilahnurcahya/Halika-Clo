import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Icon } from '@/lib/icons';

// Foto placeholder dari mockup — ganti dengan foto Halika.Clo yang sudah diizinkan owner
const ABOUT_IMAGE = 'https://images.unsplash.com/photo-1604300834574-252c0c25d1c1?auto=format&fit=crop&w=1200&q=80';

const VALUES = [
  {
    icon: 'sparkle',
    title: 'Nyaman & anggun',
    text: 'Busana perempuan dengan potongan dan bahan yang nyaman dipakai dari pagi hingga malam.',
  },
  {
    icon: 'box',
    title: 'Stok transparan',
    text: 'Stok ukuran dan warna di website dicatat langsung oleh toko, jadi kamu tahu apa yang benar-benar tersedia.',
  },
  {
    icon: 'message',
    title: 'Mudah bertanya',
    text: 'Halika Assistant siap menjawab pertanyaan stok, ukuran, warna, dan bahan tanpa perlu menunggu admin.',
  },
];

export default function About() {
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <>
      <section className="bg-cream">
        <div className="mx-auto max-w-[1440px] px-[6vw] py-16 md:py-24">
          <p className="mb-8 text-xs text-[#9c8980]">
            <Link to="/" className="hover:text-primary">Beranda</Link> / Tentang Kami
          </p>
          <p className="eyebrow mb-3">Tentang Kami</p>
          <h1 className="max-w-3xl font-display text-4xl leading-tight md:text-6xl">
            Halika.Clo, busana perempuan untuk setiap <em className="font-normal text-primary">cerita dan langkahmu.</em>
          </h1>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1440px] items-center gap-10 px-[6vw] py-16 md:grid-cols-[1fr_1.1fr] md:gap-[7vw] md:py-24">
        <img src={ABOUT_IMAGE} alt="Koleksi Halika.Clo" loading="lazy" className="photo h-[420px] w-full object-cover md:h-[540px]" />
        <div>
          <p className="eyebrow mb-3">Cerita kami</p>
          <h2 className="font-display text-3xl sm:text-[38px]">Cerita di Balik Halika.Clo</h2>
          {/* TODO: teks ini versi sementara sampai cerita asli dan pernyataan nilai dari owner dikonfirmasi; sinkronkan juga teks di Beranda (Home.jsx) */}
          <p className="mt-5 leading-relaxed text-[#75635a]">
            Dengan misi menemani perempuan berbusana secara nyaman dan percaya diri, Halika.Clo menghadirkan koleksi yang dipilih dengan cermat agar sesuai untuk berbagai kesempatan. Setiap busana disiapkan untuk dikenakan sepanjang hari tanpa mengurangi kesan anggun.
          </p>
          <p className="mt-4 leading-relaxed text-[#75635a]">
            Kami meyakini bahwa memilih busana seharusnya menjadi pengalaman yang menyenangkan dan memberdayakan. Pakaian yang tepat memungkinkan setiap perempuan mengekspresikan dirinya dengan leluasa.
          </p>
          <p className="mt-4 leading-relaxed text-[#75635a]">
            Atas dasar itu, Halika.Clo berkomitmen menghadirkan ruang yang memudahkan pelanggan menemukan busana yang sesuai dengan kebutuhan dan kepribadiannya. Website ini memudahkan pelanggan untuk melihat koleksi, mengetahui ketersediaan stok, dan bertanya langsung kepada Halika Assistant setiap saat.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild>
              <Link to="/koleksi">Lihat koleksi <Icon name="arrow" size={18} /></Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="bg-cream">
        <div className="mx-auto max-w-[1440px] px-[6vw] py-16 md:py-24">
          <p className="eyebrow mb-3">Yang kami jaga</p>
          <h2 className="mb-10 font-display text-3xl sm:text-[38px]">Kenapa berbelanja di Halika.Clo</h2>
          <div className="grid gap-5 md:grid-cols-3">
            {VALUES.map((v) => (
              <div key={v.title} className="bg-ivory p-7">
                <span className="grid size-11 place-items-center rounded-full bg-primary/15 text-rose-dark">
                  <Icon name={v.icon} size={20} />
                </span>
                <h3 className="mt-5 font-display text-xl">{v.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#75635a]">{v.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}