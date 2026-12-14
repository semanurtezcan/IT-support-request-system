import { useState, useEffect } from 'react';
import { PlusCircle, Pencil, Trash2 } from 'lucide-react';
import { categoriesApi, getErrorMessage } from '../services/api';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';

export default function AdminCategories() {
  const { showToast } = useToast();
  const confirmAction = useConfirm();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', is_active: true });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function load() {
    setLoading(true);
    categoriesApi.list(true).then((res) => setCategories(res.data.categories)).finally(() => setLoading(false));
  }

  useEffect(load, []);

  function openCreate() {
    setEditingId(null);
    setForm({ name: '', is_active: true });
    setError('');
    setModalOpen(true);
  }

  function openEdit(c) {
    setEditingId(c.id);
    setForm({ name: c.name, is_active: !!c.is_active });
    setError('');
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingId) await categoriesApi.update(editingId, { name: form.name.trim(), is_active: form.is_active });
      else await categoriesApi.create(form.name.trim());
      setModalOpen(false);
      showToast(editingId ? 'Kategori güncellendi.' : 'Kategori oluşturuldu.');
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(c) {
    const ok = await confirmAction({
      title: 'Kategoriyi Sil',
      message: `"${c.name}" kategorisini silmek istediğinize emin misiniz?`,
      confirmLabel: 'Sil',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await categoriesApi.remove(c.id);
      showToast(res.data.message?.includes('pasifleştirildi') ? res.data.message : 'Kategori silindi.');
      load();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">Kategoriler</h1>
          <p className="text-sm text-slate">{categories.length} kategori</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-light">
          <PlusCircle size={16} /> Yeni Kategori
        </button>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-slate">
                <th className="px-4 py-3 font-medium">Kategori Adı</th>
                <th className="px-4 py-3 font-medium">Ticket Sayısı</th>
                <th className="px-4 py-3 font-medium">Durum</th>
                <th className="px-4 py-3 font-medium text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-medium text-ink">{c.name}</td>
                  <td className="px-4 py-3 text-slate">{c.ticket_count}</td>
                  <td className="px-4 py-3">
                    <span
                      className="rounded px-2 py-0.5 text-xs font-medium"
                      style={c.is_active ? { color: '#3f8f5f', backgroundColor: '#3f8f5f1a' } : { color: '#8a8f98', backgroundColor: '#8a8f981a' }}
                    >
                      {c.is_active ? 'Aktif' : 'Pasif'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => openEdit(c)} className="rounded p-1.5 text-slate hover:bg-paper hover:text-ink" title="Düzenle">
                        <Pencil size={15} />
                      </button>
                      <button onClick={() => handleDelete(c)} className="rounded p-1.5 text-slate hover:bg-paper hover:text-ink" title="Sil">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Kategoriyi Düzenle' : 'Yeni Kategori'} maxWidth="max-w-sm">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Kategori Adı</label>
            <input required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber" />
          </div>
          {editingId && (
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} />
              Aktif (çalışanlar ticket oluştururken görebilir)
            </label>
          )}
          {error && <p className="text-sm" style={{ color: '#c43d3d' }}>{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded px-4 py-2 text-sm text-slate hover:text-ink">Vazgeç</button>
            <button type="submit" disabled={saving} className="rounded bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-light disabled:opacity-60">Kaydet</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
