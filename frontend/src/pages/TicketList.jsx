import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, PlusCircle, Inbox } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ticketsApi, categoriesApi, usersApi } from '../services/api';
import { StatusBadge, PriorityBadge } from '../components/Badges';
import EmptyState from '../components/EmptyState';
import Spinner from '../components/Spinner';
import { STATUSES, STATUS_META, PRIORITIES, PRIORITY_META, timeAgo } from '../utils/constants';

const PAGE_SIZE = 15;

export default function TicketList() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isStaff = user.role !== 'employee';

  const [tickets, setTickets] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [scope, setScope] = useState('all');

  const [categories, setCategories] = useState([]);
  const [itStaffList, setItStaffList] = useState([]);

  useEffect(() => {
    categoriesApi.list().then((res) => setCategories(res.data.categories)).catch(() => {});
    if (isStaff) usersApi.itStaff().then((res) => setItStaffList(res.data.users)).catch(() => {});
  }, [isStaff]);

  const fetchTickets = useCallback(() => {
    setLoading(true);
    const params = { page, pageSize: PAGE_SIZE };
    if (search) params.search = search;
    if (status) params.status = status;
    if (priority) params.priority = priority;
    if (categoryId) params.category_id = categoryId;
    if (isStaff) {
      if (assignedTo) params.assigned_to = assignedTo;
      if (scope !== 'all') params.scope = scope;
    }
    ticketsApi
      .list(params)
      .then((res) => {
        setTickets(res.data.tickets);
        setTotal(res.data.total);
      })
      .finally(() => setLoading(false));
  }, [page, search, status, priority, categoryId, assignedTo, scope, isStaff]);

  useEffect(() => {
    const id = setTimeout(fetchTickets, 300);
    return () => clearTimeout(id);
  }, [fetchTickets]);

  useEffect(() => {
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status, priority, categoryId, assignedTo, scope]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">{isStaff ? 'Ticketlar' : 'Ticketlarım'}</h1>
          <p className="text-sm text-slate">{total} kayıt bulundu</p>
        </div>
        <button
          onClick={() => navigate('/tickets/new')}
          className="flex items-center gap-2 rounded bg-ink px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-ink-light"
        >
          <PlusCircle size={16} />
          Yeni Ticket
        </button>
      </div>

      {isStaff && (
        <div className="mb-4 flex gap-1 border-b border-line">
          {[
            { key: 'all', label: 'Tümü' },
            { key: 'mine', label: 'Bana Atananlar' },
            { key: 'unassigned', label: 'Atanmamış' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setScope(tab.key)}
              className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                scope === tab.key ? 'border-amber text-ink' : 'border-transparent text-slate hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ticket no, başlık veya açıklamada ara..."
            className="w-full rounded border border-line bg-surface py-2 pl-9 pr-3 text-sm outline-none focus:border-amber"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber">
          <option value="">Tüm durumlar</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
        </select>
        <select value={priority} onChange={(e) => setPriority(e.target.value)} className="rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber">
          <option value="">Tüm öncelikler</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}
        </select>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber">
          <option value="">Tüm kategoriler</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {isStaff && (
          <select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} className="rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-amber">
            <option value="">Tüm IT personeli</option>
            {itStaffList.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
          </select>
        )}
      </div>

      {loading ? (
        <Spinner />
      ) : tickets.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Kayıt bulunamadı"
          description="Seçtiğiniz filtrelere uyan ticket yok. Filtreleri temizleyip tekrar deneyebilirsiniz."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-slate">
                <th className="px-4 py-3 font-medium">Ticket</th>
                <th className="px-4 py-3 font-medium">Kategori</th>
                <th className="px-4 py-3 font-medium">Durum</th>
                <th className="px-4 py-3 font-medium">Öncelik</th>
                {isStaff && <th className="px-4 py-3 font-medium">Oluşturan</th>}
                <th className="px-4 py-3 font-medium">Atanan</th>
                <th className="px-4 py-3 font-medium">Güncellenme</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => navigate(`/tickets/${t.id}`)}
                  className="cursor-pointer border-b border-line last:border-0 hover:bg-paper"
                >
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs text-slate">{t.ticket_number}</p>
                    <p className="font-medium text-ink">{t.title}</p>
                  </td>
                  <td className="px-4 py-3 text-slate">{t.category_name}</td>
                  <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                  <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
                  {isStaff && <td className="px-4 py-3 text-slate">{t.created_by_name}</td>}
                  <td className="px-4 py-3 text-slate">{t.assigned_to_name || '—'}</td>
                  <td className="px-4 py-3 text-slate">{timeAgo(t.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-slate">
          <span>Sayfa {page} / {totalPages}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border border-line px-3 py-1.5 disabled:opacity-40">Önceki</button>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border border-line px-3 py-1.5 disabled:opacity-40">Sonraki</button>
          </div>
        </div>
      )}
    </div>
  );
}
