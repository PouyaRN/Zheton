import { dayStart, localDay, MS_PER_MINUTE } from '../domain/reminderPlanner';
import { Commitment } from '../types';
import { formatToman } from '../utils/format';

export const ICS_MIME = 'text/calendar;charset=utf-8';

export function escapeIcsText(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Folds an iCalendar content line at 75 UTF-8 octets without splitting multi-byte code points.
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const fullBytes = encoder.encode(line);
  if (fullBytes.byteLength <= 75) return line;

  const segments: string[] = [];
  let current = '';
  let currentBytes = 0;
  let maxOctets = 75;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).byteLength;
    if (currentBytes + chBytes > maxOctets && current.length > 0) {
      segments.push(current);
      current = ` ${ch}`;
      currentBytes = 1 + chBytes;
      maxOctets = 75;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    segments.push(current);
  }
  return segments.join('\r\n');
}

function formatUtcStamp(epochMs: number): string {
  const d = new Date(epochMs);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${mi}${ss}Z`;
}

export function buildCommitmentsIcs(
  commitments: readonly Commitment[],
  opts: { nowMs: number; leadDays: number; minuteOfDay: number },
): string | null {
  const active = commitments.filter(
    (c) => !c.isSettled && Number.isFinite(c.nextDueTimestamp) && c.nextDueTimestamp > 0,
  );
  if (active.length === 0) return null;

  const dtstamp = formatUtcStamp(opts.nowMs);
  const leadDays = Math.max(0, Math.trunc(opts.leadDays));
  const minuteOfDay = Math.max(0, Math.min(1439, Math.trunc(opts.minuteOfDay)));

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zheton//PWA//FA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:ژتون - سررسیدها',
  ];

  for (const c of active) {
    const dueDay = localDay(c.nextDueTimestamp);
    const startMs = dayStart(dueDay) + minuteOfDay * MS_PER_MINUTE;
    const installmentAmount =
      c.installmentCount > 0
        ? Math.round(c.totalAmountToman / c.installmentCount)
        : c.remainingAmountToman;

    const description = escapeIcsText(
      `ارائه‌دهنده: ${c.provider || 'سایر'}\nمبلغ قسط: ${formatToman(installmentAmount)} تومان\nمانده کل: ${formatToman(c.remainingAmountToman)} تومان`,
    );
    const summary = escapeIcsText(`سررسید ${c.title}`);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${c.id}-${dueDay}@zheton.pwa`);
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART:${formatUtcStamp(startMs)}`);
    lines.push('DURATION:PT30M');
    lines.push(`SUMMARY:${summary}`);
    lines.push(`DESCRIPTION:${description}`);
    lines.push(`CATEGORIES:${escapeIcsText(c.kind)}`);

    if (leadDays > 0) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`TRIGGER:-P${leadDays}D`);
      lines.push(`DESCRIPTION:${summary}`);
      lines.push('END:VALARM');
    }

    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push('TRIGGER:PT0M');
    lines.push(`DESCRIPTION:${summary}`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}
