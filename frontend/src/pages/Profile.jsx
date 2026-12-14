import { useState } from 'react';
import { KeyRound, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import { ROLE_LABELS } from '../utils/constants';

export default function Profile() {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState({ full_name: user.full_name, email: user.email, phone: user.phone || '' });
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  async function handleProfileSubmit(e) {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setSavingProfile(true);
    try {
      const res = await api.put('/auth/profile', form);
      updateUser(res.data.user);
      setProfileMsg('Profil bilgileriniz güncellendi.');
    } catch (err) {
      setProfileErr(getErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwErr('Yeni şifreler eşleşmiyor.');
      return;
    }
    setSavingPw(true);
    try {
      await api.put('/auth/password', { currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword });
      setPwMsg('Şifreniz güncellendi.');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setPwErr(getErrorMessage(err));
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Profilim</h1>
        <p className="mt-1 text-sm text-slate">{ROLE_LABELS[user.role]}</p>
      </div>

      <form onSubmit={handleProfileSubmit} className="space-y-4 rounded-lg border border-line bg-surface p-6">
        <h2 className="text-sm font-semibold text-ink">Kişisel Bilgiler</h2>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">Ad Soyad</label>
          <input
            value={form.full_name}
            onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
            className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">E-posta</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">Telefon</label>
          <input
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber"
          />
        </div>

        {profileMsg && <p className="text-sm" style={{ color: '#3f8f5f' }}>{profileMsg}</p>}
        {profileErr && <p className="text-sm" style={{ color: '#c43d3d' }}>{profileErr}</p>}

        <button
          type="submit"
          disabled={savingProfile}
          className="flex items-center gap-2 rounded bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-light disabled:opacity-60"
        >
          <Save size={16} /> {savingProfile ? 'Kaydediliyor...' : 'Kaydet'}
        </button>
      </form>

      <form onSubmit={handlePasswordSubmit} className="space-y-4 rounded-lg border border-line bg-surface p-6">
        <h2 className="text-sm font-semibold text-ink">Şifre Değiştir</h2>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">Mevcut Şifre</label>
          <input
            type="password"
            value={pwForm.currentPassword}
            onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
            className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">Yeni Şifre</label>
          <input
            type="password"
            value={pwForm.newPassword}
            onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
            className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">Yeni Şifre (Tekrar)</label>
          <input
            type="password"
            value={pwForm.confirmPassword}
            onChange={(e) => setPwForm((f) => ({ ...f, confirmPassword: e.target.value }))}
            className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber"
          />
        </div>

        {pwMsg && <p className="text-sm" style={{ color: '#3f8f5f' }}>{pwMsg}</p>}
        {pwErr && <p className="text-sm" style={{ color: '#c43d3d' }}>{pwErr}</p>}

        <button
          type="submit"
          disabled={savingPw}
          className="flex items-center gap-2 rounded border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-paper disabled:opacity-60"
        >
          <KeyRound size={16} /> {savingPw ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
        </button>
      </form>
    </div>
  );
}
