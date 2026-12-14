export default function Spinner({ label = 'Yükleniyor...' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-amber" />
      {label}
    </div>
  );
}
