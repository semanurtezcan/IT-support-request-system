import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Paperclip, Send, CheckCircle2, RotateCcw, UserPlus, Hand, Download,
  Clock, Pencil, History as HistoryIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ticketsApi, commentsApi, attachmentsApi, usersApi, categoriesApi,
  downloadAttachment, getErrorMessage,
} from '../services/api';
import { StatusBadge, PriorityBadge } from '../components/Badges';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';
import {
  STATUS_META, PRIORITY_META, STAFF_TRANSITIONS, formatDateTime, timeAgo,
  MAX_FILE_SIZE, MAX_FILE_SIZE_MESSAGE, ACCEPTED_FILE_TYPES, statusLabel,
} from '../utils/constants';

export default function TicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isStaff = user.role !== 'employee';

  const [ticket, setTicket] = useState(null);
  const [comments, setComments] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [commentInternal, setCommentInternal] = useState(false);
  const [commentFile, setCommentFile] = useState(null);
  const [posting, setPosting] = useState(false);

  const [assignOpen, setAssignOpen] = useState(false);
  const [itStaffList, setItStaffList] = useState([]);
  const [selectedAssignee, setSelectedAssignee] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [categories, setCategories] = useState([]);
  const [editForm, setEditForm] = useState({ title: '', description: '', category_id: '' });

  const load = useCallback(async () => {
    const [tRes, cRes, aRes] = await Promise.all([
      ticketsApi.get(id),
      commentsApi.list(id),
      attachmentsApi.list(id),
    ]);
    setTicket(tRes.data.ticket);
    setComments(cRes.data.comments);
    setAttachments(aRes.data.attachments);
    if (isStaff) {
      const hRes = await ticketsApi.history(id);
      setHistory(hRes.data.history);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isStaff]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (isStaff) usersApi.itStaff().then((res) => setItStaffList(res.data.users));
    categoriesApi.list(true).then((res) => setCategories(res.data.categories));
  }, [isStaff]);

  if (loading) return <Spinner />;
  if (!ticket) return null;

  async function runAction(fn) {
    setBusy(true);
    setActionError('');
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddComment(e) {
    e.preventDefault();
    if (!commentText.trim()) return;
    if (commentFile && commentFile.size > MAX_FILE_SIZE) {
      setActionError(MAX_FILE_SIZE_MESSAGE);
      return;
    }
    setPosting(true);
    setActionError('');
    try {
      const res = await commentsApi.add(id, { message: commentText.trim(), is_internal: commentInternal });
      setCommentText('');
      setCommentInternal(false);
      if (commentFile) {
        // Yorum kaydedildi; dosya yüklenemezse yorumu tekrar göndermeye gerek kalmasın
        try {
          await attachmentsApi.upload(id, commentFile, res.data.comment.id);
        } catch (uploadErr) {
          setActionError(`Yorumunuz gönderildi ancak dosya eklenemedi: ${getErrorMessage(uploadErr)}`);
        }
        setCommentFile(null);
      }
      await load();
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setPosting(false);
    }
  }

  function openEdit() {
    setEditForm({ title: ticket.title, description: ticket.description, category_id: String(ticket.category_id || '') });
    setEditOpen(true);
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    await runAction(() => ticketsApi.update(id, {
      title: editForm.title.trim(),
      description: editForm.description.trim(),
      category_id: Number(editForm.category_id),
    }));
    setEditOpen(false);
  }

  async function handleAssignSubmit(e) {
    e.preventDefault();
    if (!selectedAssignee) return;
    await runAction(() => ticketsApi.assign(id, Number(selectedAssignee)));
    setAssignOpen(false);
  }

  const canEdit = user.role === 'admin' || (user.role === 'employee' && ticket.created_by === user.id && ticket.status === 'new');
  const canTake = isStaff && ticket.status === 'new';
  const statusOptions = STAFF_TRANSITIONS[ticket.status] || [];
  const isOwnerWaitingOnResolution = user.role === 'employee' && ticket.status === 'resolved';

  return (
    <div>
      <button onClick={() => navigate('/tickets')} className="mb-4 text-sm text-slate hover:text-ink">← Ticket listesine dön</button>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-lg border border-line bg-surface p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-slate">{ticket.ticket_number}</p>
                <h1 className="mt-1 text-lg font-semibold text-ink">{ticket.title}</h1>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={ticket.status} />
                {canEdit && (
                  <button onClick={openEdit} className="rounded p-1.5 text-slate hover:bg-paper hover:text-ink" aria-label="Düzenle">
                    <Pencil size={16} />
                  </button>
                )}
              </div>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-ink">{ticket.description}</p>
          </div>

          {isOwnerWaitingOnResolution && (
            <div className="rounded-lg border p-4" style={{ borderColor: '#3f8f5f4d', backgroundColor: '#3f8f5f14' }}>
              <p className="text-sm font-medium text-ink">IT ekibi bu ticket'ı çözüldü olarak işaretledi.</p>
              <p className="mt-1 text-sm text-slate">Sorununuz gerçekten çözüldü mü?</p>
              <div className="mt-3 flex gap-2">
                <button
                  disabled={busy}
                  onClick={() => runAction(() => ticketsApi.resolutionResponse(id, 'confirm'))}
                  className="flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                  style={{ backgroundColor: STATUS_META.resolved.color }}
                >
                  <CheckCircle2 size={16} /> Sorunum çözüldü
                </button>
                <button
                  disabled={busy}
                  onClick={() => runAction(() => ticketsApi.resolutionResponse(id, 'reopen'))}
                  className="flex items-center gap-1.5 rounded border border-line px-3 py-1.5 text-sm font-medium text-ink hover:bg-paper disabled:opacity-60"
                >
                  <RotateCcw size={16} /> Sorun devam ediyor
                </button>
              </div>
            </div>
          )}

          <div className="rounded-lg border border-line bg-surface p-6">
            <h2 className="mb-4 text-sm font-semibold text-ink">Yorumlar</h2>
            <div className="space-y-4">
              {comments.length === 0 && <p className="text-sm text-slate">Henüz yorum yok.</p>}
              {comments.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border p-3.5"
                  style={c.is_internal ? { borderColor: '#d98e3c4d', backgroundColor: '#d98e3c0f' } : { borderColor: 'var(--color-line)' }}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-ink">
                      {c.author_name}
                      {/* is_internal SQLite'tan 0/1 gelir; `0 && ...` React'te ekrana "0" yazdırır */}
                      {Boolean(c.is_internal) && (
                        <span className="ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white" style={{ backgroundColor: PRIORITY_META.high.color }}>
                          Dahili Not
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate">{timeAgo(c.created_at)}</p>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm text-ink">{c.message}</p>
                  {c.attachments?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {c.attachments.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => downloadAttachment(id, a.id, a.file_name)}
                          className="flex items-center gap-1.5 rounded border border-line bg-surface px-2 py-1 text-xs text-slate hover:text-ink"
                        >
                          <Paperclip size={12} /> {a.file_name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddComment} className="mt-5 space-y-2 border-t border-line pt-5">
              <textarea
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                rows={3}
                placeholder="Yorumunuzu yazın..."
                className="w-full resize-none rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate hover:text-ink">
                    <Paperclip size={14} />
                    {commentFile ? commentFile.name : 'Dosya ekle'}
                    <input
                      type="file"
                      accept={ACCEPTED_FILE_TYPES}
                      className="hidden"
                      onChange={(e) => {
                        setCommentFile(e.target.files?.[0] || null);
                        e.target.value = ''; // aynı dosya tekrar seçilebilsin
                      }}
                    />
                  </label>
                  {isStaff && (
                    <label className="flex items-center gap-1.5 text-xs text-slate">
                      <input type="checkbox" checked={commentInternal} onChange={(e) => setCommentInternal(e.target.checked)} />
                      Dahili not (çalışan göremez)
                    </label>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={posting || !commentText.trim()}
                  className="flex items-center gap-1.5 rounded bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-ink-light disabled:opacity-60"
                >
                  <Send size={14} /> {posting ? 'Gönderiliyor...' : 'Gönder'}
                </button>
              </div>
            </form>
          </div>

          {isStaff && history.length > 0 && (
            <div className="rounded-lg border border-line bg-surface p-6">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink"><HistoryIcon size={16} /> Ticket Geçmişi</h2>
              <ul className="space-y-3">
                {history.map((h) => (
                  <li key={h.id} className="flex gap-3 text-sm">
                    <Clock size={14} className="mt-0.5 shrink-0 text-slate" />
                    <p className="text-slate">
                      <span className="font-medium text-ink">{h.changed_by_name}</span>{' '}
                      {h.field_name === 'created' && <>ticket'ı oluşturdu</>}
                      {h.field_name === 'status' && <>durumu <strong>{statusLabel(h.old_value)}</strong> → <strong>{statusLabel(h.new_value)}</strong> yaptı</>}
                      {h.field_name === 'priority' && <>önceliği <strong>{PRIORITY_META[h.old_value]?.label || h.old_value}</strong> → <strong>{PRIORITY_META[h.new_value]?.label || h.new_value}</strong> yaptı</>}
                      {h.field_name === 'assigned_to' && <>atamayı <strong>{h.old_value || 'Atanmamış'}</strong> → <strong>{h.new_value}</strong> yaptı</>}
                      {h.field_name === 'title' && <>başlığı <strong>{h.old_value}</strong> → <strong>{h.new_value}</strong> olarak değiştirdi</>}
                      {h.field_name === 'category' && <>kategoriyi <strong>{h.old_value}</strong> → <strong>{h.new_value}</strong> yaptı</>}
                      {h.field_name === 'description' && <>açıklamayı güncelledi</>}
                      {' '}· {formatDateTime(h.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-lg border border-line bg-surface p-5">
            <h2 className="mb-3 text-sm font-semibold text-ink">Detaylar</h2>
            <dl className="space-y-2.5 text-sm">
              <Row label="Kategori" value={ticket.category_name} />
              <Row label="Departman" value={ticket.department_name} />
              <Row label="Öncelik" value={<PriorityBadge priority={ticket.priority} />} />
              <Row label="Oluşturan" value={ticket.created_by_name} />
              <Row label="Atanan" value={ticket.assigned_to_name || 'Atanmamış'} />
              <Row label="Oluşturulma" value={formatDateTime(ticket.created_at)} />
              <Row label="Güncellenme" value={formatDateTime(ticket.updated_at)} />
              {ticket.resolved_at && <Row label="Çözülme" value={formatDateTime(ticket.resolved_at)} />}
              {ticket.closed_at && <Row label="Kapanma" value={formatDateTime(ticket.closed_at)} />}
            </dl>
          </div>

          {isStaff && (
            <div className="rounded-lg border border-line bg-surface p-5">
              <h2 className="mb-3 text-sm font-semibold text-ink">İşlemler</h2>
              <div className="space-y-2.5">
                {canTake && (
                  <button
                    disabled={busy}
                    onClick={() => runAction(() => ticketsApi.take(id))}
                    className="flex w-full items-center justify-center gap-2 rounded bg-ink px-3 py-2 text-sm font-medium text-white hover:bg-ink-light disabled:opacity-60"
                  >
                    <Hand size={16} /> Üzerime Al
                  </button>
                )}

                <button
                  onClick={() => setAssignOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-paper"
                >
                  <UserPlus size={16} /> {ticket.assigned_to ? 'Yeniden Ata' : 'Ata'}
                </button>

                {statusOptions.length > 0 && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate">Durumu Değiştir</label>
                    <select
                      value=""
                      disabled={busy}
                      onChange={(e) => e.target.value && runAction(() => ticketsApi.setStatus(id, e.target.value))}
                      className="w-full rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber"
                    >
                      <option value="">Durum seçin...</option>
                      {statusOptions.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
                    </select>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate">Önceliği Değiştir</label>
                  <select
                    value={ticket.priority}
                    disabled={busy}
                    onChange={(e) => runAction(() => ticketsApi.setPriority(id, e.target.value))}
                    className="w-full rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber"
                  >
                    {Object.entries(PRIORITY_META).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="rounded-lg border border-line bg-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Dosyalar</h2>
              <label className="cursor-pointer text-xs font-medium text-teal hover:underline">
                + Dosya Ekle
                <input
                  type="file"
                  accept={ACCEPTED_FILE_TYPES}
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = ''; // aynı dosya tekrar seçilebilsin
                    if (!f) return;
                    if (f.size > MAX_FILE_SIZE) {
                      setActionError(MAX_FILE_SIZE_MESSAGE);
                      return;
                    }
                    await runAction(() => attachmentsApi.upload(id, f));
                  }}
                />
              </label>
            </div>
            {attachments.length === 0 ? (
              <p className="text-sm text-slate">Henüz dosya eklenmemiş.</p>
            ) : (
              <ul className="space-y-2">
                {attachments.map((a) => (
                  <li key={a.id}>
                    <button
                      onClick={() => downloadAttachment(id, a.id, a.file_name)}
                      className="flex w-full items-center gap-2 rounded border border-line px-2.5 py-2 text-left text-xs text-ink hover:bg-paper"
                    >
                      <Paperclip size={14} className="shrink-0 text-slate" />
                      <span className="flex-1 truncate">{a.file_name}</span>
                      <Download size={14} className="shrink-0 text-slate" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {actionError && (
            <p className="rounded border px-3 py-2 text-sm" style={{ borderColor: '#c43d3d4d', backgroundColor: '#c43d3d1a', color: '#c43d3d' }}>
              {actionError}
            </p>
          )}
        </div>
      </div>

      <Modal open={assignOpen} onClose={() => setAssignOpen(false)} title="IT Personeline Ata">
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <select
            value={selectedAssignee}
            onChange={(e) => setSelectedAssignee(e.target.value)}
            className="w-full rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber"
          >
            <option value="">Personel seçin...</option>
            {itStaffList.map((u) => (
              <option key={u.id} value={u.id}>{u.full_name} ({u.open_ticket_count} açık ticket)</option>
            ))}
          </select>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAssignOpen(false)} className="rounded px-4 py-2 text-sm text-slate hover:text-ink">Vazgeç</button>
            <button type="submit" disabled={!selectedAssignee || busy} className="rounded bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-light disabled:opacity-60">Ata</button>
          </div>
        </form>
      </Modal>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Ticket'ı Düzenle" maxWidth="max-w-lg">
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Başlık</label>
            <input
              value={editForm.title}
              onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Kategori</label>
            <select
              value={editForm.category_id}
              onChange={(e) => setEditForm((f) => ({ ...f, category_id: e.target.value }))}
              className="w-full rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber"
            >
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Açıklama</label>
            <textarea
              value={editForm.description}
              onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
              rows={4}
              className="w-full resize-none rounded border border-line px-3 py-2 text-sm outline-none focus:border-amber"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditOpen(false)} className="rounded px-4 py-2 text-sm text-slate hover:text-ink">Vazgeç</button>
            <button type="submit" disabled={busy} className="rounded bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-light disabled:opacity-60">Kaydet</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate">{label}</dt>
      <dd className="text-right font-medium text-ink">{value}</dd>
    </div>
  );
}
