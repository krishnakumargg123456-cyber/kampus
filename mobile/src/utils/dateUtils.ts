/**
 * KAMPUS Safe Date Utilities
 * Bulletproof date parsing & formatting to prevent Hermes runtime crashes
 * (e.g. RangeError: Invalid time value) on Android.
 */

export function safeFormatDate(
  value: any,
  options?: Intl.DateTimeFormatOptions,
  fallback = 'Recently'
): string {
  if (!value) return fallback;
  try {
    const d = typeof value === 'number' ? new Date(value) : new Date(String(value));
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString(undefined, options || { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return fallback;
  }
}

export function safeFormatDateTime(
  value: any,
  dateOptions?: Intl.DateTimeFormatOptions,
  timeOptions?: Intl.DateTimeFormatOptions,
  fallback = 'Recently'
): string {
  if (!value) return fallback;
  try {
    const d = typeof value === 'number' ? new Date(value) : new Date(String(value));
    if (isNaN(d.getTime())) return fallback;
    const datePart = d.toLocaleDateString(undefined, dateOptions || { month: 'short', day: 'numeric' });
    const timePart = d.toLocaleTimeString([], timeOptions || { hour: '2-digit', minute: '2-digit' });
    return `${datePart}, ${timePart}`;
  } catch {
    return fallback;
  }
}

export function safeFormatRelative(value: any, fallback = 'Recently'): string {
  if (!value) return fallback;
  try {
    const d = typeof value === 'number' ? new Date(value) : new Date(String(value));
    if (isNaN(d.getTime())) return fallback;
    const now = Date.now();
    const diffMs = now - d.getTime();
    if (diffMs < 0) return 'Just now';
    const diffSec = Math.floor(diffMs / 1000);
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}h ago`;
    const diffDays = Math.floor(diffHour / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return fallback;
  }
}
