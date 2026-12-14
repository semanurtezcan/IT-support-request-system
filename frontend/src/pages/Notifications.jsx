import { useState, useEffect } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Bell, BellOff, CheckCheck } from 'lucide-react';
import { notificationsApi } from '../services/api';
import EmptyState from '../components/EmptyState';
import Spinner from '../components/Spinner';
import { timeAgo } from '../utils/constants';

export default function Notifications() {
  const navigate = useNavigate();
  const context = useOutletContext();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  function load() {
    notificationsApi.list().then((res) => {
      setItems(res.data.notifications);
      setLoading(false);
    });
  }

  useEffect(load, []);

  async function handleClick(n) {
    if (!n.is_read) await notificationsApi.markRead(n.id);
    context?.refreshNotifications?.();
    if (n.ticket_id) navigate(`/tickets/${n.ticket_id}`);
    else load();
  }

  async function markAllRead() {
    await notificationsApi.markAllRead();
    context?.refreshNotifications?.();
    load();
  }

  const unreadCount = items.filter((n) => !n.is_read).length;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-ink">Bildirimler</h1>
        {unreadCount > 0 && (
          <button onClick={markAllRead} className="flex items-center gap-1.5 text-sm font-medium text-teal hover:underline">
            <CheckCheck size={16} /> Tümünü okundu işaretle
          </button>
        )}
      </div>

      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <EmptyState icon={BellOff} title="Bildirim yok" description="Ticketlarınızla ilgili gelişmeler burada görünecek." />
      ) : (
        <ul className="space-y-2">
          {items.map((n) => (
            <li key={n.id}>
              <button
                onClick={() => handleClick(n)}
                className={`flex w-full items-start gap-3 rounded-lg border p-4 text-left transition-colors ${
                  n.is_read ? 'border-line bg-surface hover:bg-paper' : 'border-amber/40 bg-surface hover:bg-paper'
                }`}
                style={!n.is_read ? { borderColor: '#d98e3c66', backgroundColor: '#d98e3c0d' } : undefined}
              >
                <Bell size={16} className={`mt-0.5 shrink-0 ${n.is_read ? 'text-slate' : ''}`} style={!n.is_read ? { color: '#d98e3c' } : undefined} />
                <div className="flex-1">
                  <p className={`text-sm ${n.is_read ? 'text-ink' : 'font-medium text-ink'}`}>{n.message}</p>
                  <p className="mt-1 text-xs text-slate">{timeAgo(n.created_at)}</p>
                </div>
                {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: '#d98e3c' }} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
