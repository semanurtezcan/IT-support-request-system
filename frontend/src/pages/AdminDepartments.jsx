import { useState, useEffect } from 'react';
import { PlusCircle, Pencil, Trash2 } from 'lucide-react';
import { departmentsApi, getErrorMessage } from '../services/api';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';

export default function AdminDepartments() {
  const { showToast } = useToast();
  const confirmAction = useConfirm();
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function load() {
    setLoading(true);
    departmentsApi.list().then((res) => setDepartments(res.data.departments)).finally(() => setLoading(false));
  }

  useEffect(load, []);

  function openCreate() {
    setEditingId(null);
    setName('');
    setError('');
    setModalOpen(true);
  }

  function openEdit(d) {
    setEditingId(d.id);
    setName(d.name);
    setError('');
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingId) await departmentsApi.update(editingId, name.trim());
      else await departmentsApi.create(name.trim());
      setModalOpen(false);
      showToast(editingId ? 'Departman güncellendi.' : 'Departman oluşturuldu.');
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(d) {
    const ok = await confirmAction({
      title: 'Departmanı Sil',
      message: `"${d.name}" departmanını silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`,
      confirmLabel: 'Sil',
      danger: true,
    });
    if (!ok) return;
    try {
      await departmentsApi.remove(d.id);
      showToast('Departman silindi.');
      load();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">Departmanlar</h1>
          <p className="text-sm text-slate">{departments.length} departman</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-light">
          <PlusCircle size={16} /> Yeni Departman
        </button>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-slate">
                <th className="px-4 py-3 font-medium">Departman Adı</th>
                <th className="px-4 py-3 font-medium">Kullanıcı Sayısı</th>
                <th className="px-4 py-3 font-medium text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody>
              {departments.map((d) => (
                <tr key={d.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-medium text-ink">{d.name}</td>
                  <td className="px-4 py-3 text-slate">{d.user_count}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => openEdit(d)} className="rounded p-1.5 text-slate hover:bg-paper hover:text-ink" title="Düzenle">
                        <Pencil size={15} />
                      </button>
                      <button onClick={() => handleDelete(d)} className="rounded p-1.5 text-slate hover:bg-paper hover:text-ink" title="Sil">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Departmanı Düzenle' : 'Yeni Departman'} maxWidth="max-w-sm">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Departman Adı</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber" />
          </div>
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
