import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Ticket, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={location.state?.from?.pathname || '/'} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <div className="flex flex-col justify-center bg-ink px-8 py-12 text-white lg:w-1/2 lg:px-16">
        <div className="mx-auto max-w-sm">
          <div className="mb-8 flex h-11 w-11 items-center justify-center rounded bg-amber font-mono text-lg font-semibold text-ink">
            İT
          </div>
          <h1 className="text-3xl font-semibold leading-tight">İT Destek Merkezi</h1>
          <p className="mt-4 text-white/70">
            Bilgisayar, yazılım, ağ, e-posta veya yazıcı sorunlarınızı bildirin; talebinizin
            durumunu baştan sona tek yerden takip edin.
          </p>

          <div className="mt-10 border-t border-white/10 pt-8">
            <div className="inline-flex items-center gap-2 rounded border border-white/15 px-3 py-2 font-mono text-xs text-white/70">
              <Ticket size={14} />
              TCK-{new Date().getFullYear()}-000001
            </div>
            <p className="mt-2 text-xs text-white/40">Her talep, oluşturulduğu anda otomatik bir takip numarası alır.</p>
          </div>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center bg-paper px-6 py-12">
        <div className="w-full max-w-sm">
          <h2 className="text-xl font-semibold text-ink">Giriş Yap</h2>
          <p className="mt-1 text-sm text-slate">Hesabınıza ait e-posta ve şifre ile devam edin.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink">
                E-posta
              </label>
              <input
                id="email"
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber"
                placeholder="ornek@sirket.com"
              />
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-ink">
                Şifre
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded border border-line bg-surface px-3 py-2 pr-10 text-sm text-ink outline-none focus:border-amber"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate hover:text-ink"
                  aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <p
                className="rounded border px-3 py-2 text-sm"
                style={{ borderColor: '#c43d3d4d', backgroundColor: '#c43d3d1a', color: '#c43d3d' }}
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded bg-ink py-2.5 text-sm font-medium text-white transition-colors hover:bg-ink-light disabled:opacity-60"
            >
              <LogIn size={16} />
              {submitting ? 'Giriş yapılıyor...' : 'Giriş Yap'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
