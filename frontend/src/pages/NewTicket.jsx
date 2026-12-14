import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Paperclip, Send } from 'lucide-react';
import { ticketsApi, categoriesApi, attachmentsApi, getErrorMessage } from '../services/api';

export default function NewTicket() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    categoriesApi.list().then((res) => {
      setCategories(res.data.categories);
      if (res.data.categories.length) setCategoryId(String(res.data.categories[0].id));
    });
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!title.trim() || !description.trim() || !categoryId) {
      setError('Lütfen başlık, açıklama ve kategori alanlarını doldurun.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await ticketsApi.create({ title: title.trim(), description: description.trim(), category_id: Number(categoryId) });
      const ticket = res.data.ticket;
      if (file) {
        try {
          await attachmentsApi.upload(ticket.id, file);
        } catch {
          // Ticket olustu ama dosya eklenemedi; kullaniciyi engelleme, detay sayfasindan tekrar deneyebilir.
        }
      }
      navigate(`/tickets/${ticket.id}`);
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-xl font-semibold text-ink">Yeni Ticket Oluştur</h1>
      <p className="mt-1 text-sm text-slate">Sorununuzu olabildiğince net anlatın; IT ekibi en kısa sürede dönüş yapacaktır.</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5 rounded-lg border border-line bg-surface p-6">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">Başlık</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Örn: Bilgisayarım açılmıyor"
            className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">Kategori</label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">Açıklama</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={5}
            placeholder="Sorunu ne zaman fark ettiniz, hangi adımları denediniz, hata mesajı aldınız mı?"
            className="w-full resize-none rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">Dosya / Ekran Görüntüsü (opsiyonel)</label>
          <label className="flex cursor-pointer items-center gap-2 rounded border border-dashed border-line px-3 py-2.5 text-sm text-slate transition-colors hover:border-amber hover:text-ink">
            <Paperclip size={16} />
            {file ? file.name : 'Dosya seçmek için tıklayın'}
            <input type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
        </div>

        <div className="flex items-center justify-between rounded bg-paper px-3 py-2.5 text-xs text-slate">
          <span>Öncelik</span>
          <span className="font-medium text-ink">Orta — IT ekibi değerlendirip gerekirse güncelleyecektir</span>
        </div>

        {error && (
          <p className="rounded border px-3 py-2 text-sm" style={{ borderColor: '#c43d3d4d', backgroundColor: '#c43d3d1a', color: '#c43d3d' }}>
            {error}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <button type="button" onClick={() => navigate(-1)} className="rounded px-4 py-2 text-sm font-medium text-slate hover:text-ink">
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-2 rounded bg-ink px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-ink-light disabled:opacity-60"
          >
            <Send size={16} />
            {submitting ? 'Oluşturuluyor...' : 'Ticket Oluştur'}
          </button>
        </div>
      </form>
    </div>
  );
}
