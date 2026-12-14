import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Ticket, Inbox, CheckCircle2, Clock3 } from 'lucide-react';
import { dashboardApi } from '../services/api';
import { StatusBadge, PriorityBadge } from '../components/Badges';
import Spinner from '../components/Spinner';
import { STATUS_META, PRIORITY_META, timeAgo } from '../utils/constants';

function StatCard({ icon: Icon, label, value }) {
  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <div className="flex items-center gap-2 text-slate">
        <Icon size={16} strokeWidth={1.75} />
        <p className="text-xs">{label}</p>
      </div>
      <p className="mt-2 text-2xl font-semibold text-ink">{value}</p>
    </div>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);

  useEffect(() => {
    dashboardApi.admin().then((res) => setData(res.data));
  }, []);

  if (!data) return <Spinner />;

  const categoryChartData = data.byCategory.map((c) => ({ name: c.label, count: c.count }));
  const maxPriority = Math.max(1, ...data.byPriority.map((p) => p.count));

  return (
    <div>
      <h1 className="mb-1 text-xl font-semibold text-ink">Dashboard</h1>
      <p className="mb-6 text-sm text-slate">Sistem genelinde ticket durumu ve IT ekibi performansı.</p>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Ticket} label="Toplam Ticket" value={data.total} />
        <StatCard icon={Inbox} label="Açık" value={data.openCount} />
        <StatCard icon={CheckCircle2} label="Kapatılan" value={data.closedCount} />
        <StatCard icon={Clock3} label="Ort. Çözüm Süresi" value={data.avgResolutionHours != null ? `${data.avgResolutionHours} sa` : '—'} />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {data.byStatus.map((s) => (
          <div key={s.key} className="rounded-lg border-l-4 bg-surface p-3.5" style={{ borderLeftColor: STATUS_META[s.key]?.color }}>
            <p className="text-2xl font-semibold text-ink">{s.count}</p>
            <p className="mt-0.5 text-xs text-slate">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-line bg-surface p-5 lg:col-span-2">
          <h2 className="mb-4 text-sm font-semibold text-ink">Kategoriye Göre Dağılım</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={categoryChartData} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ddd9cf" horizontal={false} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#5c6570' }} axisLine={{ stroke: '#ddd9cf' }} tickLine={false} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12, fill: '#16213a' }} axisLine={{ stroke: '#ddd9cf' }} tickLine={false} />
              <Tooltip cursor={{ fill: '#f6f5f1' }} contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#ddd9cf' }} />
              <Bar dataKey="count" fill="#3e7c7b" radius={[0, 3, 3, 0]} barSize={16} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-lg border border-line bg-surface p-5">
          <h2 className="mb-4 text-sm font-semibold text-ink">Önceliğe Göre Dağılım</h2>
          <div className="space-y-3">
            {data.byPriority.map((p) => (
              <div key={p.key}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">{p.label}</span>
                  <span className="text-slate">{p.count}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-paper">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${(p.count / maxPriority) * 100}%`, backgroundColor: PRIORITY_META[p.key]?.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-line bg-surface p-5">
          <h2 className="mb-4 text-sm font-semibold text-ink">IT Personeli İş Yükü</h2>
          <div className="space-y-3">
            {data.itWorkload.map((w) => (
              <div key={w.id} className="flex items-center justify-between rounded border border-line px-3 py-2.5 text-sm">
                <span className="font-medium text-ink">{w.full_name}</span>
                <span className="text-xs text-slate">
                  <strong className="text-ink">{w.open_count}</strong> açık · {w.in_progress_count} işlemde · {w.total_count} toplam
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-line bg-surface p-5">
          <h2 className="mb-4 text-sm font-semibold text-ink">Son Ticketlar</h2>
          <div className="space-y-1">
            {data.recentTickets.map((t) => (
              <button
                key={t.id}
                onClick={() => navigate(`/tickets/${t.id}`)}
                className="flex w-full items-center justify-between gap-3 rounded px-2 py-2 text-left text-sm hover:bg-paper"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{t.title}</p>
                  <p className="font-mono text-xs text-slate">{t.ticket_number} · {timeAgo(t.created_at)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <PriorityBadge priority={t.priority} />
                  <StatusBadge status={t.status} />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
