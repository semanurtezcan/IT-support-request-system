export const STATUSES = ['new', 'assigned', 'in_progress', 'waiting_user', 'resolved', 'closed'];

export const STATUS_META = {
  new: { label: 'Yeni', color: '#5b7fa6' },
  assigned: { label: 'Atandı', color: '#8b6fb5' },
  in_progress: { label: 'İşlemde', color: '#d98e3c' },
  waiting_user: { label: 'Yanıt Bekleniyor', color: '#c96a4b' },
  resolved: { label: 'Çözüldü', color: '#3f8f5f' },
  closed: { label: 'Kapatıldı', color: '#8a8f98' },
};

export const PRIORITIES = ['low', 'medium', 'high', 'critical'];

export const PRIORITY_META = {
  low: { label: 'Düşük', color: '#7c8894' },
  medium: { label: 'Orta', color: '#3e7c7b' },
  high: { label: 'Yüksek', color: '#d98e3c' },
  critical: { label: 'Kritik', color: '#c43d3d' },
};

export const STAFF_TRANSITIONS = {
  new: ['assigned', 'in_progress'],
  assigned: ['in_progress', 'waiting_user', 'resolved'],
  in_progress: ['waiting_user', 'resolved', 'assigned'],
  waiting_user: ['in_progress', 'resolved'],
  resolved: ['in_progress', 'closed'],
  closed: ['in_progress'],
};

export const ROLE_LABELS = { employee: 'Çalışan', it_staff: 'IT Personeli', admin: 'Yönetici' };

// Dosya yükleme sınırları (backend ile aynı: en fazla 10 MB)
export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_FILE_SIZE_MESSAGE = 'Dosya boyutu en fazla 10 MB olabilir.';
export const ACCEPTED_FILE_TYPES = '.png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.zip';

// Geçmiş kayıtlarında durum adları Türkçe etiketle saklanır; eski kayıtlardaki ham anahtarları da etikete çevirir.
export function statusLabel(value) {
  return STATUS_META[value]?.label || value;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value.replace(' ', 'T') + 'Z');
  return d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(value) {
  if (!value) return '—';
  const d = new Date(value.replace(' ', 'T') + 'Z');
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'az önce';
  if (mins < 60) return `${mins} dk önce`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} sa önce`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} gün önce`;
  return formatDateTime(value);
}
