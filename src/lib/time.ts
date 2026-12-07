import { format, parseISO } from 'date-fns';
import type { TimeFormat, UserSettings } from '../types/lifeflow.ts';

export function getLocalTodayStr(timezone?: string): string {
  try {
    if (timezone && timezone !== 'UTC') {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      if (/^\d{4}-\d{2}-\d{2}$/.test(parts)) return parts;
    }
  } catch {
    // Fallback to local runtime date
  }
  return format(new Date(), 'yyyy-MM-dd');
}

export function getGreeting(timezone?: string): string {
  let hour = new Date().getHours();
  try {
    if (timezone && timezone !== 'UTC') {
      const hourStr = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        hour: 'numeric',
        hour12: false,
      }).format(new Date());
      const parsed = parseInt(hourStr, 10);
      if (!Number.isNaN(parsed)) hour = parsed;
    }
  } catch {
    // Fallback to browser hour
  }
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatClockTime(hhmm: string, timeFormat: TimeFormat = '12h'): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  if (timeFormat === '24h') {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatDisplayDate(
  dateStr: string,
  dateFormat: UserSettings['dateFormat'] = 'MMM d, yyyy'
): string {
  try {
    return format(parseISO(dateStr), dateFormat);
  } catch {
    return dateStr;
  }
}

export function formatDayName(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'EEEE');
  } catch {
    return '';
  }
}

export function formatHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationMinutes(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatDurationSeconds(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe < 60 && safe > 0) return `${safe}s`;
  return formatDurationMinutes(Math.round(safe / 60));
}
