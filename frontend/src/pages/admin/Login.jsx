import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { PageLoader, Spinner } from '@/components/feedback';
import { useAuth } from '@/context/AuthContext';
import { Icon } from '@/lib/icons';

// Gaya kolom khusus halaman login; komponen Input bersama tidak diubah
const FIELD_CLASS =
  'h-12 rounded-lg placeholder:text-muted-foreground/50 focus-visible:border-primary focus-visible:ring-primary/25';

export default function Login() {
  const { user, checking, sessionError, retrySession, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  if (checking) return <PageLoader label="Memeriksa sesi login..." />;
  if (user) return <Navigate to="/admin" replace />;

  const recoveryMessage = sessionError?.response?.status >= 500
    ? 'Server sedang mengalami gangguan. Coba periksa sesi lagi beberapa saat.'
    : 'Sesi belum dapat diperiksa. Periksa koneksi internet lalu coba lagi.';

  const validate = () => {
    const e = {};
    if (!form.email.trim()) e.email = 'Email wajib diisi.';
    else if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Format email tidak valid.';
    if (!form.password) e.password = 'Password wajib diisi.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setServerError('');
    if (!validate()) return;
    setLoading(true);
    try {
      const u = await login({ email: form.email.trim(), password: form.password });
      toast.success(`Selamat datang, ${u?.displayName || u?.name || 'Admin'}!`);
      navigate('/admin', { replace: true });
    } catch (err) {
      const status = err.response?.status;
      let message = 'Login gagal. Periksa kembali email dan password Anda.';
      if (status === 401) message = 'Email atau password salah.';
      else if (status === 403) message = 'Akun admin tidak aktif. Hubungi pemilik Halika.Clo.';
      else if (status >= 500) message = 'Server sedang mengalami gangguan. Coba lagi beberapa saat.';
      else if (err.code === 'ECONNABORTED') message = 'Server terlalu lama merespons. Coba lagi beberapa saat.';
      else if (!err.response) message = 'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.';
      setServerError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid h-screen overflow-hidden md:grid-cols-2">
      <div className="relative hidden bg-brown md:block">
        <img src="https://images.unsplash.com/photo-1604300834574-252c0c25d1c1?auto=format&fit=crop&w=1200&q=80" alt="" className="absolute inset-0 photo h-full w-full object-cover opacity-60" />
        <div className="absolute bottom-12 left-12 max-w-sm text-white">
          <p className="font-display text-4xl leading-tight">Kelola stok di satu tempat.</p>
          <p className="mt-3 text-sm text-white/80">Perubahan stok langsung tampil di katalog dan jawaban Halika Assistant.</p>
        </div>
      </div>

      <div className="flex justify-center overflow-y-auto bg-ivory px-6 py-12">
        <form onSubmit={onSubmit} className="my-auto w-full max-w-sm" noValidate>
          <Link to="/" className="mb-10 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
            <Icon name="arrowLeft" size={16} /> Kembali ke toko
          </Link>
          <p className="eyebrow mb-2 text-primary">Admin Halika.Clo</p>
          <h1 className="font-display text-4xl">Selamat Datang</h1>
          <p className="mt-2 text-sm text-muted-foreground">Silakan login untuk melanjutkan ke dashboard</p>

          {sessionError && (
            <Alert variant="destructive" className="mt-6">
              <Icon name="alert" size={18} />
              <AlertDescription className="mt-0">
                {recoveryMessage}
                <Button type="button" size="sm" variant="outline" className="mt-3" onClick={retrySession}>
                  Coba periksa lagi
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {serverError && (
            <Alert variant="destructive" className="mt-6">
              <Icon name="alert" size={18} />
              <AlertDescription className="mt-0">{serverError}</AlertDescription>
            </Alert>
          )}

          <div className="mt-6 space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="username" placeholder="nama@email.com" value={form.email}
              aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'email-error' : undefined} className={FIELD_CLASS}
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
            {errors.email && <p id="email-error" className="text-xs text-destructive">{errors.email}</p>}
          </div>
          <div className="mt-4 space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Masukkan password Anda"
                value={form.password} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'password-error' : undefined}
                className={`${FIELD_CLASS} pr-12`}
                onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <button type="button" onClick={() => setShowPassword((s) => !s)} aria-controls="password"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/25"
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}>
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </div>
            {errors.password && <p id="password-error" className="text-xs text-destructive">{errors.password}</p>}
          </div>
          <Button type="submit" size="lg" className="mt-7 w-full" disabled={loading}>
            {loading ? <><Spinner /> Memproses...</> : 'Masuk'}
          </Button>
        </form>
      </div>
    </div>
  );
}
