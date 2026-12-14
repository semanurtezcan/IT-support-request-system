import { useState, useEffect, useCallback } from 'react';
import { PlusCircle, Pencil, KeyRound, Power, Search } from 'lucide-react';
import { usersApi, departmentsApi, getErrorMessage } from '../services/api';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';
import { useToast } from '../context/ToastContext';
import { ROLE_LABELS } from '../utils/constants';

const EMPTY_FORM = { full_name: '', email: '', password: '', role: 'employee', department_id: '', phone: '' };

export default function AdminUsers() {
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [pwUserId, setPwUserId] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [pwError, setPwError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    const params = {};
    if (search) params.search = search;
    if (roleFilter) params.role = roleFilter;
    usersApi.list(params).then((res) => setUsers(res.data.users)).finally(() => setLoading(false));
  }, [search, roleFilter]);

  useEffect(() => {
    const id = setTimeout(load, 250);
    return () => clearTimeout(id);
  }, [load]);

  useEffect(() => { departmentsApi.list().then((res) => setDepartments(res.data.departments)); }, []);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFormOpen(true);
  }

  function openEdit(u) {
    setEditingId(u.id);
    setForm({ full_name: u.full_name, email: u.email, password: '', role: u.role, department_id: u.department_id || '', phone: u.phone || '' });
    setFormError('');
    setFormOpen(true);
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = { ...form, department_id: form.department_id || null };
      if (editingId) {
        delete payload.password;
        await usersApi.update(editingId, payload);
      } else {
        await usersApi.create(payload);
      }
      setFormOpen(false);
      showToast(editingId ? 'Kullanıcı güncellendi.' : 'Kullanıcı oluşturuldu.');
      load();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(u) {
    try {
      await usersApi.setStatus(u.id, !u.is_active);
      showToast(u.is_active ? `${u.full_name} pasifleştirildi.` : `${u.full_name} aktifleştirildi.`);
      load();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  }

  async function handlePasswordReset(e) {
    e.preventDefault();
    setPwError('');
    if (newPassword.length < 6) { setPwError('Şifre en az 6 karakter olmalıdır.'); return; }
    try {
      await usersApi.resetPassword(pwUserId, newPassword);
      setPwUserId(null);
      setNewPassword('');
      showToast('Şifre sıfırlandı.');
    } catch (err) {
      setPwError(getErrorMessage(err));
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">Kullanıcılar</h1>
          <p className="text-sm text-slate">{users.length} kullanıcı</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-light">
          <PlusCircle size={16} /> Yeni Kullanıcı
        </button>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="İsim veya e-posta ile ara..."
            className="w-full rounded border border-line bg-surface py-2 pl-9 pr-3 text-sm outline-none focus:border-amber"
          />
        </div>
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber">
          <option value="">Tüm roller</option>
          {Object.entries(ROLE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-slate">
                <th className="px-4 py-3 font-medium">Ad Soyad</th>
                <th className="px-4 py-3 font-medium">E-posta</th>
                <th className="px-4 py-3 font-medium">Rol</th>
                <th className="px-4 py-3 font-medium">Departman</th>
                <th className="px-4 py-3 font-medium">Durum</th>
                <th className="px-4 py-3 font-medium text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-medium text-ink">{u.full_name}</td>
                  <td className="px-4 py-3 text-slate">{u.email}</td>
                  <td className="px-4 py-3 text-slate">{ROLE_LABELS[u.role]}</td>
                  <td className="px-4 py-3 text-slate">{u.department_name || '—'}</td>
                  <td className="px-4 py-3">
                    <span
                      className="rounded px-2 py-0.5 text-xs font-medium"
                      style={u.is_active ? { color: '#3f8f5f', backgroundColor: '#3f8f5f1a' } : { color: '#8a8f98', backgroundColor: '#8a8f981a' }}
                    >
                      {u.is_active ? 'Aktif' : 'Pasif'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => openEdit(u)} className="rounded p-1.5 text-slate hover:bg-paper hover:text-ink" aria-label="Düzenle" title="Düzenle">
                        <Pencil size={15} />
                      </button>
                      <button onClick={() => { setPwUserId(u.id); setNewPassword(''); setPwError(''); }} className="rounded p-1.5 text-slate hover:bg-paper hover:text-ink" aria-label="Şifre sıfırla" title="Şifre sıfırla">
                        <KeyRound size={15} />
                      </button>
                      <button onClick={() => toggleActive(u)} className="rounded p-1.5 text-slate hover:bg-paper hover:text-ink" aria-label="Aktif/Pasif" title={u.is_active ? 'Pasifleştir' : 'Aktifleştir'}>
                        <Power size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editingId ? 'Kullanıcıyı Düzenle' : 'Yeni Kullanıcı'}>
        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Ad Soyad</label>
            <input required value={form.full_name} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">E-posta</label>
            <input required type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber" />
          </div>
          {!editingId && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-ink">Şifre</label>
              <input required type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber" />
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Rol</label>
            <select value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))} className="w-full rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber">
              {Object.entries(ROLE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Departman</label>
            <select value={form.department_id} onChange={(e) => setForm((f) => ({ ...f, department_id: e.target.value }))} className="w-full rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber">
              <option value="">Seçilmedi</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Telefon</label>
            <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber" />
          </div>

          {formError && <p className="rounded border px-3 py-2 text-sm" style={{ borderColor: '#c43d3d4d', backgroundColor: '#c43d3d1a', color: '#c43d3d' }}>{formError}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded px-4 py-2 text-sm text-slate hover:text-ink">Vazgeç</button>
            <button type="submit" disabled={saving} className="rounded bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-light disabled:opacity-60">
              {saving ? 'Kaydediliyor...' : 'Kaydet'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={pwUserId != null} onClose={() => setPwUserId(null)} title="Şifreyi Sıfırla" maxWidth="max-w-sm">
        <form onSubmit={handlePasswordReset} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Yeni Şifre</label>
            <input required type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber" />
          </div>
          {pwError && <p className="text-sm" style={{ color: '#c43d3d' }}>{pwError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPwUserId(null)} className="rounded px-4 py-2 text-sm text-slate hover:text-ink">Vazgeç</button>
            <button type="submit" className="rounded bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-light">Sıfırla</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
