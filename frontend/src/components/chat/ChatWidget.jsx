import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Icon } from '@/lib/icons';
import { chatApi, getErrorMessage } from '@/lib/api';
import { cn, formatRupiah } from '@/lib/utils';

const SUGGESTIONS = ['Aruna Linen Dress ukuran M ready?', 'Ada dress warna sage?', 'Bahan Senja Blouse apa?'];
const MAX_LENGTH = 500;

const WELCOME = {
  id: 'welcome',
  role: 'bot',
  text: 'Halo, Kak! Aku Halika Assistant. Tanyakan stok, ukuran, warna, atau bahan produk — jawabanku diambil langsung dari data stok toko.',
};

const SESSION_STORAGE_KEY = 'halika_chat_session';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidSessionId(value) {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function getStoredSessionId() {
  try {
    const sessionId = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (isValidSessionId(sessionId)) return sessionId;
    if (sessionId !== null) sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Chat tetap berjalan tanpa sessionStorage; UUID akan disimpan di ref komponen.
  }
  return null;
}

function removeStoredSessionId(expectedSessionId) {
  try {
    const storedSessionId = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!expectedSessionId || storedSessionId === expectedSessionId) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Storage mungkin tidak tersedia.
  }
}

/** Buka chat dari halaman lain, mis. tombol "Tanya produk ini" di halaman detail. */
// eslint-disable-next-line react-refresh/only-export-components
export const openChat = (message = '') => window.dispatchEvent(new CustomEvent('chat:open', { detail: { message } }));

function ProductSuggestion({ product, onNavigate }) {
  return (
    <Link to={`/produk/${product.slug}`} onClick={onNavigate} className="flex items-center gap-3 rounded-md border bg-white p-2 transition-colors hover:border-primary">
      {product.imageUrl ? <img src={product.imageUrl} alt="" className="photo size-12 shrink-0 object-cover" /> : <span className="size-12 shrink-0 bg-accent" />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold">{product.name}</span>
        <span className="text-xs text-muted-foreground">
          {formatRupiah(product.price)} · {product.totalStock > 0 ? `stok ${product.totalStock}` : 'stok habis'}
        </span>
      </span>
      <Icon name="arrow" size={16} className="text-primary" />
    </Link>
  );
}

function Message({ message, onRetry, onNavigate }) {
  const isUser = message.role === 'user';
  return (
    <div className={cn('flex flex-col gap-2', isUser ? 'items-end' : 'items-start')}>
      <div
        className={cn(
          'max-w-[85%] whitespace-pre-line px-3.5 py-2.5 text-[13.5px] leading-relaxed',
          isUser ? 'rounded-[14px_14px_4px_14px] bg-brown text-ivory' : 'rounded-[4px_14px_14px_14px] bg-white shadow-sm',
          message.error && 'border border-destructive/30 bg-destructive/5 text-destructive',
        )}
      >
        {message.text}
      </div>
      {message.error && onRetry && (
        <button type="button" onClick={onRetry} className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
          <Icon name="refresh" size={14} /> Kirim ulang
        </button>
      )}
      {message.products?.length > 0 && (
        <div className="flex w-[85%] flex-col gap-2">
          {message.products.map((p) => (
            <ProductSuggestion key={p.id} product={p} onNavigate={onNavigate} />
          ))}
        </div>
      )}
      {message.meta && <span className="text-[10px] text-muted-foreground">{message.meta}</span>}
    </div>
  );
}

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([WELCOME]);
  const [sending, setSending] = useState(false);
  const [lastFailed, setLastFailed] = useState(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const sessionIdRef = useRef(null);
  const sessionPromiseRef = useRef(null);

  useEffect(() => {
    sessionIdRef.current = getStoredSessionId();
  }, []);

  const createSession = useCallback(async () => {
    const data = await chatApi.createSession();
    if (!isValidSessionId(data?.sessionId)) {
      const error = new Error('Backend mengembalikan sessionId yang bukan UUID valid.');
      error.code = 'INVALID_CHAT_SESSION_ID';
      throw error;
    }

    const sessionId = data.sessionId;
    sessionIdRef.current = sessionId;
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, sessionId);
    } catch {
      // Ref menjaga sesi tetap tersedia selama komponen masih aktif.
    }
    return sessionId;
  }, []);

  const ensureSessionId = useCallback(async () => {
    if (isValidSessionId(sessionIdRef.current)) return sessionIdRef.current;

    const storedSessionId = getStoredSessionId();
    if (isValidSessionId(storedSessionId)) {
      sessionIdRef.current = storedSessionId;
      return storedSessionId;
    }

    if (sessionPromiseRef.current) return sessionPromiseRef.current;

    const pendingSession = createSession();
    sessionPromiseRef.current = pendingSession;
    try {
      return await pendingSession;
    } finally {
      if (sessionPromiseRef.current === pendingSession) sessionPromiseRef.current = null;
    }
  }, [createSession]);

  const clearSessionId = useCallback((expiredSessionId) => {
    if (!expiredSessionId || sessionIdRef.current === expiredSessionId) {
      sessionIdRef.current = null;
    }
    removeStoredSessionId(expiredSessionId);
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  const send = useCallback(
    async (raw) => {
      const text = raw.trim();
      if (text.length < 2 || sending) return;

      setMessages((prev) => [...prev.filter((m) => !m.error), { id: `u${Date.now()}`, role: 'user', text }]);
      setInput('');
      setSending(true);
      setLastFailed(null);

      try {
        let data;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          const currentSessionId = await ensureSessionId();
          try {
            data = await chatApi.send({ sessionId: currentSessionId, message: text });
            break;
          } catch (error) {
            if (error.response?.status === 410) {
              clearSessionId(currentSessionId);
              if (attempt === 0) continue;
            }
            throw error;
          }
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `b${Date.now()}`,
            role: 'bot',
            text: data.reply,
            products: data.products,
            meta: data.intentSource === 'fallback' ? 'Mode cadangan: layanan AI sedang tidak tersedia' : undefined,
          },
        ]);
      } catch (err) {
        setLastFailed(text);
        const errorText = err.code === 'INVALID_CHAT_SESSION_ID'
          ? 'Sesi chat gagal dibuat. Silakan coba lagi.'
          : getErrorMessage(err, 'Maaf, pesan gagal dikirim.');
        setMessages((prev) => [...prev, { id: `e${Date.now()}`, role: 'bot', error: true, text: errorText }]);
      } finally {
        setSending(false);
      }
    },
    [sending, ensureSessionId, clearSessionId],
  );

  // Event global untuk membuka chat (opsional dengan pertanyaan terisi)
  useEffect(() => {
    const handler = (e) => {
      setOpen(true);
      if (e.detail?.message) setInput(e.detail.message);
    };
    window.addEventListener('chat:open', handler);
    return () => window.removeEventListener('chat:open', handler);
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    send(input);
  };

  const tooShort = input.trim().length > 0 && input.trim().length < 2;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'fixed bottom-5 right-5 z-40 hidden items-center gap-2 rounded-full bg-primary px-5 py-3.5 text-sm font-semibold text-white shadow-[0_10px_30px_#4b352a33] transition-transform hover:-translate-y-0.5 md:flex',
          open && 'md:hidden',
        )}
        aria-expanded={open}
      >
        <Icon name="sparkle" /> Tanya Halika
      </button>

      {open && (
        <section
          role="dialog"
          aria-label="Halika Assistant"
          className="animate-chat-in fixed inset-x-0 bottom-0 top-14 z-50 flex flex-col overflow-hidden border bg-background shadow-2xl md:inset-auto md:bottom-5 md:right-5 md:h-[600px] md:max-h-[calc(100vh-40px)] md:w-[390px] md:rounded-xl"
        >
          <header className="flex items-center justify-between bg-brown px-4 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-full bg-white/10">
                <Icon name="sparkle" size={18} />
              </span>
              <div>
                <p className="text-sm font-semibold">Halika Assistant</p>
                <p className="text-[11px] text-white/65">Info stok, ukuran, warna & bahan</p>
              </div>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded p-1.5 hover:bg-white/10" aria-label="Tutup chat">
              <Icon name="close" size={18} />
            </button>
          </header>

          <div ref={listRef} className="flex flex-1 flex-col gap-4 overflow-y-auto bg-[#f8f2eb] px-4 py-5" aria-live="polite">
            {messages.map((m) => (
              <Message key={m.id} message={m} onRetry={m.error && lastFailed ? () => send(lastFailed) : undefined} onNavigate={() => setOpen(window.innerWidth >= 768)} />
            ))}
            {sending && (
              <div className="flex w-fit items-center gap-1 rounded-[4px_14px_14px_14px] bg-white px-4 py-3 shadow-sm" role="status" aria-label="Asisten sedang mengetik">
                <span className="typing-dot size-1.5 rounded-full bg-brown" />
                <span className="typing-dot size-1.5 rounded-full bg-brown" />
                <span className="typing-dot size-1.5 rounded-full bg-brown" />
              </div>
            )}
            {messages.length === 1 && !sending && (
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-[#d9c6bc] bg-white px-3 py-1.5 text-xs hover:border-primary">
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="border-t bg-white p-3">
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_LENGTH))}
                placeholder="Ketik pertanyaanmu..."
                className="h-10 flex-1 bg-transparent px-1 text-sm outline-none"
                aria-label="Pesan"
                disabled={sending}
              />
              <Button type="submit" size="icon" className="rounded-full" disabled={sending || input.trim().length < 2} aria-label="Kirim">
                <Icon name="send" size={17} />
              </Button>
            </div>
            {tooShort && <p className="px-1 pt-1 text-[11px] text-destructive">Pesan minimal 2 karakter.</p>}
          </form>
        </section>
      )}
    </>
  );
}
