import { describe, expect, it } from 'vitest';
import {
  buildCommitmentsIcs,
  escapeIcsText,
  foldIcsLine,
} from '../src/platform/calendarIcs';
import { dayStart, MS_PER_MINUTE } from '../src/domain/reminderPlanner';
import { Commitment } from '../src/types';

describe('RFC 5545 iCalendar (.ics) Commitment Exporter', () => {
  it('escapes special iCalendar characters and folds lines cleanly at <= 75 UTF-8 octets', () => {
    expect(escapeIcsText('چک, اول; مبلغ\\تست\nخط دوم')).toBe(
      'چک\\, اول\\; مبلغ\\\\تست\\nخط دوم',
    );

    const longSummary =
      'SUMMARY:سررسید پرداخت قسط بسیار طولانی تسهیلات مسکن و نوسازی بافت فرسوده مرحله چهارم برای تست تاشدن خط بدون شکستن نویسه';
    const folded = foldIcsLine(longSummary);
    const encoder = new TextEncoder();
    const physicalLines = folded.split('\r\n');
    expect(physicalLines.length).toBeGreaterThan(1);
    for (const line of physicalLines) {
      expect(encoder.encode(line).byteLength).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, '')).toBe(longSummary);
  });

  it('formats UTC DTSTART for 09:00 Tehran (05:30Z), builds VALARMs, and filters settled items', () => {
    // Choose a deterministic UTC epoch representing 09:00 Tehran time on a known UTC date:
    // 2026-06-10T12:00:00Z -> Tehran date is 2026-06-10
    const dueUtcNoon = Date.UTC(2026, 5, 10, 12, 0, 0);
    const active: Commitment = {
      id: 'c1',
      title: 'قسط وام ازدواج',
      provider: 'بانک ملی',
      kind: 'LOAN',
      totalAmountToman: 60_000_000,
      remainingAmountToman: 45_000_000,
      installmentCount: 12,
      paidInstallmentCount: 3,
      nextDueTimestamp: dueUtcNoon,
      isSettled: false,
    };
    const settled: Commitment = {
      ...active,
      id: 'c2',
      title: 'تسویه‌شده',
      isSettled: true,
    };

    const ics = buildCommitmentsIcs([active, settled], {
      nowMs: Date.UTC(2026, 5, 1, 0, 0, 0),
      leadDays: 3,
      minuteOfDay: 9 * 60,
    });
    expect(ics).not.toBeNull();
    expect(ics!).toContain('\r\n');
    expect(ics!).not.toContain('تسویه‌شده');
    // 09:00 Tehran (UTC+03:30) == 05:30Z on 2026-06-10
    expect(ics!).toContain('DTSTART:20260610T053000Z');
    expect(ics!).toContain('TRIGGER:-P3D');
    expect(ics!).toContain('TRIGGER:PT0M');

    const encoder = new TextEncoder();
    for (const physicalLine of ics!.trimEnd().split('\r\n')) {
      expect(encoder.encode(physicalLine).byteLength).toBeLessThanOrEqual(75);
    }

    const noLead = buildCommitmentsIcs([active], {
      nowMs: dayStart(20_500) + 60 * MS_PER_MINUTE,
      leadDays: 0,
      minuteOfDay: 540,
    });
    expect(noLead).not.toContain('TRIGGER:-P0D');
    expect(noLead).toContain('TRIGGER:PT0M');

    expect(
      buildCommitmentsIcs([settled], {
        nowMs: Date.now(),
        leadDays: 3,
        minuteOfDay: 540,
      }),
    ).toBeNull();
  });
});
