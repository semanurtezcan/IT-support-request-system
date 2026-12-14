import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Inbox } from 'lucide-react';
import { dashboardApi } from '../services/api';
import { StatusBadge, PriorityBadge } from '../components/Badges';
import EmptyState from '../components/EmptyState';
import Spinner from '../components/Spinner';
import { timeAgo, STATUS_META } from '../utils/constants';

export default function MyWorkload() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);

  useEffect(() => {
    dashboardApi.myWorkload().then((res) => setData(res.data));
  }, []);

  if (!data) return <Spinner />;

  return (
    <div>
      <h1 className="mb-1 text-xl font-semibold text-ink">İş Yüküm</h1>
      <p className="mb-6 text-sm text-slate">Size atanmış, henüz kapatılmamış ticketlar.</p>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {data.byStatus.map((s) => (
          <div key={s.key} className="rounded-lg border-l-4 bg-surface p-3.5" style={{ borderLeftColor: STATUS_META[s.key]?.color }}>
            <p className="text-2xl font-semibold text-ink">{s.count}</p>
            <p className="mt-0.5 text-xs text-slate">{s.label}</p>
          </div>
        ))}
      </div>

      {data.tickets.length === 0 ? (
        <EmptyState icon={Inbox} title="Üzerinize açık ticket yok" description="Yeni bir ticket size atandığında burada görünecek." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-slate">
                <th className="px-4 py-3 font-medium">Ticket</th>
                <th className="px-4 py-3 font-medium">Oluşturan</th>
                <th className="px-4 py-3 font-medium">Durum</th>
                <th className="px-4 py-3 font-medium">Öncelik</th>
                <th className="px-4 py-3 font-medium">Güncellenme</th>
              </tr>
            </thead>
            <tbody>
              {data.tickets.map((t) => (
                <tr key={t.id} onClick={() => navigate(`/tickets/${t.id}`)} className="cursor-pointer border-b border-line last:border-0 hover:bg-paper">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs text-slate">{t.ticket_number}</p>
                    <p className="font-medium text-ink">{t.title}</p>
                  </td>
                  <td className="px-4 py-3 text-slate">{t.created_by_name}</td>
                  <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                  <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
                  <td className="px-4 py-3 text-slate">{timeAgo(t.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
