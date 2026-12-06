const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';

const DATE_TIME_FORMAT: Intl.DateTimeFormatOptions = {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: VIETNAM_TIMEZONE
};

function parseBackendTimestamp(value: string, source: 'utc' | 'local') {
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(value)) return new Date(value);
  return new Date(source === 'utc' ? `${value}Z` : `${value}+07:00`);
}

export function formatVietnamDateTime(value: string | null | undefined, source: 'utc' | 'local' = 'local') {
  if (!value) return '—';
  const date = parseBackendTimestamp(value, source);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN', DATE_TIME_FORMAT);
}

export function formatVietnamUtcDateTime(value: string | null | undefined) {
  return formatVietnamDateTime(value, 'utc');
}

export function formatVietnamLocalDateTime(value: string | null | undefined) {
  return formatVietnamDateTime(value, 'local');
}
