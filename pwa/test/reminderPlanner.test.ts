import { describe, expect, it } from 'vitest';
import {
  commitmentsToReminderItems,
  dailyKey,
  dayStart,
  dueKey,
  localDay,
  localMinuteOfDay,
  MAX_ONE_SHOTS,
  MS_PER_DAY,
  MS_PER_MINUTE,
  NIGHT_QUIET_HOURS,
  planReminders,
  quietHoursContains,
  shiftOutOfQuiet,
  TEHRAN_OFFSET_MS,
} from '../src/domain/reminderPlanner';
import { Commitment, QuietHours, ReminderItem } from '../src/types';

describe('ReminderPlanner Domain Engine', () => {
  it('computes Tehran UTC+03:30 day and minute consistently across UTC midnight', () => {
    // 2026-06-01T20:30:00Z == 2026-06-02T00:00:00 Tehran time
    const utcMs = Date.UTC(2026, 5, 1, 20, 30, 0);
    const day = localDay(utcMs);
    expect(localMinuteOfDay(utcMs)).toBe(0);
    expect(dayStart(day)).toBe(utcMs);
    expect(localDay(utcMs - MS_PER_MINUTE)).toBe(day - 1);
    expect(localMinuteOfDay(utcMs - MS_PER_MINUTE)).toBe(1439);
  });

  it('handles midnight-wrapping and daytime quiet hours accurately', () => {
    expect(quietHoursContains(NIGHT_QUIET_HOURS, 23 * 60)).toBe(true);
    expect(quietHoursContains(NIGHT_QUIET_HOURS, 2 * 60)).toBe(true);
    expect(quietHoursContains(NIGHT_QUIET_HOURS, 8 * 60)).toBe(false);
    expect(quietHoursContains(NIGHT_QUIET_HOURS, 14 * 60)).toBe(false);

    const day100 = 20_500;
    const lateNight = dayStart(day100) + (23 * 60 + 30) * MS_PER_MINUTE;
    const earlyMorning = dayStart(day100) + (2 * 60 + 15) * MS_PER_MINUTE;
    const afternoon = dayStart(day100) + 14 * 60 * MS_PER_MINUTE;

    expect(shiftOutOfQuiet(lateNight, NIGHT_QUIET_HOURS)).toBe(
      dayStart(day100 + 1) + 8 * 60 * MS_PER_MINUTE,
    );
    expect(shiftOutOfQuiet(earlyMorning, NIGHT_QUIET_HOURS)).toBe(
      dayStart(day100) + 8 * 60 * MS_PER_MINUTE,
    );
    expect(shiftOutOfQuiet(afternoon, NIGHT_QUIET_HOURS)).toBe(afternoon);

    const equalBounds: QuietHours = { enabled: true, startMinuteOfDay: 600, endMinuteOfDay: 600 };
    expect(quietHoursContains(equalBounds, 600)).toBe(false);
    expect(TEHRAN_OFFSET_MS).toBe(210 * 60_000);
  });

  it('plans up to MAX_ONE_SHOTS sorted ascending, marks overdue, and honors firedKeys & horizon', () => {
    const todayDay = 20_500;
    const nowMs = dayStart(todayDay) + 8 * 60 * MS_PER_MINUTE; // 08:00 Tehran

    const items: ReminderItem[] = Array.from({ length: 12 }, (_, idx) => ({
      kind: 'INSTALLMENT' as const,
      id: `cmt-${idx}`,
      title: `قسط ${idx}`,
      amountToman: 1_000_000,
      dueAt: dayStart(todayDay + idx) + 12 * 60 * MS_PER_MINUTE,
    }));

    // Add one overdue within grace (-2 days), one too old (-10 days), and one beyond horizon (+50 days)
    items.push(
      {
        kind: 'CHECK',
        id: 'overdue-grace',
        title: 'چک معوق',
        amountToman: 5_000_000,
        dueAt: dayStart(todayDay - 2) + 12 * 60 * MS_PER_MINUTE,
      },
      {
        kind: 'CHECK',
        id: 'too-old',
        title: 'چک خیلی قدیمی',
        amountToman: 1_000_000,
        dueAt: dayStart(todayDay - 10) + 12 * 60 * MS_PER_MINUTE,
      },
      {
        kind: 'INSTALLMENT',
        id: 'too-far',
        title: 'قسط دوردست',
        amountToman: 1_000_000,
        dueAt: dayStart(todayDay + 50) + 12 * 60 * MS_PER_MINUTE,
      },
    );

    const fired = [dueKey('INSTALLMENT', 'cmt-0', items[0].dueAt)];
    const plan = planReminders(items, undefined, nowMs, fired);

    expect(plan.oneShots).toHaveLength(MAX_ONE_SHOTS);
    expect(plan.oneShots.some((f) => f.itemId === 'cmt-0')).toBe(false);
    expect(plan.oneShots.some((f) => f.itemId === 'too-old')).toBe(false);
    expect(plan.oneShots.some((f) => f.itemId === 'too-far')).toBe(false);
    expect(plan.oneShots.find((f) => f.itemId === 'overdue-grace')?.overdue).toBe(true);
    for (let i = 1; i < plan.oneShots.length; i++) {
      expect(plan.oneShots[i].fireAt).toBeGreaterThanOrEqual(plan.oneShots[i - 1].fireAt);
    }
    // Today digest at 09:00 Tehran is still ahead of 08:00 nowMs
    expect(plan.dailySummaryAt).toBe(dayStart(todayDay) + 9 * 60 * MS_PER_MINUTE);

    // If daily digest already fired today, shifts to tomorrow
    const nextPlan = planReminders(items, undefined, nowMs, [dailyKey(todayDay)]);
    expect(nextPlan.dailySummaryAt).toBe(dayStart(todayDay) + MS_PER_DAY + 9 * 60 * MS_PER_MINUTE);
  });

  it('converts active commitments to ReminderItems and skips settled items', () => {
    const commitments: Commitment[] = [
      {
        id: 'c1',
        title: 'چک تامین',
        provider: 'بانک ملت',
        kind: 'CHECK',
        totalAmountToman: 15_000_000,
        remainingAmountToman: 15_000_000,
        installmentCount: 1,
        paidInstallmentCount: 0,
        nextDueTimestamp: 1_780_000_000_000,
        isSettled: false,
      },
      {
        id: 'c2',
        title: 'قسط تسویه‌شده',
        provider: 'بلو',
        kind: 'LOAN',
        totalAmountToman: 2_000_000,
        remainingAmountToman: 0,
        installmentCount: 2,
        paidInstallmentCount: 2,
        nextDueTimestamp: 1_780_000_000_000,
        isSettled: true,
      },
    ];
    const items = commitmentsToReminderItems(commitments);
    expect(items).toEqual([
      {
        kind: 'CHECK',
        id: 'c1',
        title: 'چک تامین',
        amountToman: 15_000_000,
        dueAt: 1_780_000_000_000,
      },
    ]);
  });
});
