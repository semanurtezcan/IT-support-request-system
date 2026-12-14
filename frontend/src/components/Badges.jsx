import { STATUS_META, PRIORITY_META } from '../utils/constants';

export function StatusBadge({ status }) {
  const meta = STATUS_META[status] || { label: status, color: '#8a8f98' };
  return (
    <span
      className="inline-flex items-center whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium text-white"
      style={{ backgroundColor: meta.color }}
    >
      {meta.label}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const meta = PRIORITY_META[priority] || { label: priority, color: '#8a8f98' };
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium" style={{ color: meta.color }}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: meta.color }} />
      {meta.label}
    </span>
  );
}
