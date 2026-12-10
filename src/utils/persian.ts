const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function normalizePersian(input: string): string {
  return input
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatJalaliFullDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleDateString('fa-IR');
  }
}

export function formatJalaliShortDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleDateString('fa-IR');
  }
}

export function formatTime24(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(timestamp));
  } catch {
    const d = new Date(timestamp);
    return toPersianDigits(
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    );
  }
}

export function formatDateTimeLabel(timestamp: number): string {
  return `${formatJalaliShortDate(timestamp)} · ${formatTime24(timestamp)}`;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return toPersianDigits(
    `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  );
}

export function getDayBucketKey(timestamp: number): string {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getWeekBucketKey(timestamp: number): string {
  const d = new Date(timestamp);
  // Persian week starts on Saturday (day 6 in JS getDay())
  const day = d.getDay();
  const diffToSaturday = (day + 1) % 7;
  const startOfWeek = new Date(d);
  startOfWeek.setDate(d.getDate() - diffToSaturday);
  startOfWeek.setHours(0, 0, 0, 0);
  return getDayBucketKey(startOfWeek.getTime());
}

export function getMonthBucketKey(timestamp: number): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date(timestamp));
    const y = parts.find((p) => p.type === 'year')?.value ?? '1400';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    return `${y}-${m}`;
  } catch {
    const d = new Date(timestamp);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
}

export function getMonthBucketLabel(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return formatJalaliShortDate(timestamp);
  }
}

export function getWeekBucketLabel(timestamp: number): string {
  const d = new Date(timestamp);
  const day = d.getDay();
  const diffToSaturday = (day + 1) % 7;
  const startOfWeek = new Date(d);
  startOfWeek.setDate(d.getDate() - diffToSaturday);
  return `هفته منتهی از ${formatJalaliShortDate(startOfWeek.getTime())}`;
}
