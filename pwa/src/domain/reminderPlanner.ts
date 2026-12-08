import {
  Commitment,
  QuietHours,
  ReminderFire,
  ReminderItem,
  ReminderKind,
  ReminderPlan,
  ReminderSettings,
} from '../types';

// Iran Standard Time (UTC+03:30) fixed offset matching Android's ReminderPlanner.
export const TEHRAN_OFFSET_MS = 210 * 60_000;
export const MS_PER_MINUTE = 60_000;
export const MINUTES_PER_DAY = 1440;
export const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE;

export const DEFAULT_LEAD_DAYS = 3;
export const MAX_LEAD_DAYS = 30;
export const DEFAULT_MINUTE_OF_DAY = 9 * 60; // 09:00 Tehran time
export const HORIZON_DAYS = 45;
export const OVERDUE_GRACE_DAYS = 7;
export const MAX_ONE_SHOTS = 8;
export const SOON_DELAY_MS = 5_000;
export const DAILY_LOOKAHEAD_DAYS = 2;
export const DUE_SOON_DAYS = 7;

export const NIGHT_QUIET_HOURS: QuietHours = {
  enabled: true,
  startMinuteOfDay: 23 * 60,
  endMinuteOfDay: 8 * 60,
};

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: true,
  leadDays: DEFAULT_LEAD_DAYS,
  notifyMinuteOfDay: DEFAULT_MINUTE_OF_DAY,
  dailyDigestEnabled: true,
  quietHours: NIGHT_QUIET_HOURS,
};

function floorMod(a: number, b: number): number {
  return ((a % b) + b) % b;
}

export function localDay(epochMs: number): number {
  return Math.floor((epochMs + TEHRAN_OFFSET_MS) / MS_PER_DAY);
}

export function localMinuteOfDay(epochMs: number): number {
  const totalMinutes = Math.floor((epochMs + TEHRAN_OFFSET_MS) / MS_PER_MINUTE);
  return floorMod(totalMinutes, MINUTES_PER_DAY);
}

export function dayStart(epochDay: number): number {
  return epochDay * MS_PER_DAY - TEHRAN_OFFSET_MS;
}

export function normalizeQuietHours(q?: Partial<QuietHours>): QuietHours {
  return {
    enabled: q?.enabled ?? NIGHT_QUIET_HOURS.enabled,
    startMinuteOfDay: floorMod(
      Math.trunc(q?.startMinuteOfDay ?? NIGHT_QUIET_HOURS.startMinuteOfDay),
      MINUTES_PER_DAY,
    ),
    endMinuteOfDay: floorMod(
      Math.trunc(q?.endMinuteOfDay ?? NIGHT_QUIET_HOURS.endMinuteOfDay),
      MINUTES_PER_DAY,
    ),
  };
}

export function quietHoursContains(q: QuietHours, minuteOfDay: number): boolean {
  if (!q.enabled || q.startMinuteOfDay === q.endMinuteOfDay) return false;
  const m = floorMod(Math.trunc(minuteOfDay), MINUTES_PER_DAY);
  if (q.startMinuteOfDay < q.endMinuteOfDay) {
    return m >= q.startMinuteOfDay && m < q.endMinuteOfDay;
  }
  // Spans across midnight (e.g. 23:00 -> 08:00)
  return m >= q.startMinuteOfDay || m < q.endMinuteOfDay;
}

export function shiftOutOfQuiet(epochMs: number, q: QuietHours): number {
  if (!q.enabled || q.startMinuteOfDay === q.endMinuteOfDay) return epochMs;
  const m = localMinuteOfDay(epochMs);
  if (!quietHoursContains(q, m)) return epochMs;
  const currentDay = localDay(epochMs);
  const targetDay = m >= q.endMinuteOfDay ? currentDay + 1 : currentDay;
  return dayStart(targetDay) + q.endMinuteOfDay * MS_PER_MINUTE;
}

export function normalizeReminderSettings(s?: Partial<ReminderSettings>): ReminderSettings {
  const rawLead = s?.leadDays ?? DEFAULT_LEAD_DAYS;
  const rawMinute = s?.notifyMinuteOfDay ?? DEFAULT_MINUTE_OF_DAY;
  return {
    enabled: s?.enabled ?? true,
    leadDays: Math.min(MAX_LEAD_DAYS, Math.max(0, Math.trunc(rawLead))),
    notifyMinuteOfDay: floorMod(Math.trunc(rawMinute), MINUTES_PER_DAY),
    dailyDigestEnabled: s?.dailyDigestEnabled ?? true,
    quietHours: normalizeQuietHours(s?.quietHours),
  };
}

export function dueKey(kind: ReminderKind, id: string, dueAt: number): string {
  return `${kind}:${id}:${localDay(dueAt)}`;
}

export function dailyKey(epochDay: number): string {
  return `DAILY:${epochDay}`;
}

export function commitmentsToReminderItems(commitments: readonly Commitment[]): ReminderItem[] {
  return commitments
    .filter((c) => !c.isSettled && Number.isFinite(c.nextDueTimestamp) && c.nextDueTimestamp > 0)
    .map((c) => {
      const installmentAmountToman =
        c.installmentCount > 0
          ? Math.round(c.totalAmountToman / c.installmentCount)
          : c.remainingAmountToman;
      return {
        kind: c.kind === 'CHECK' ? 'CHECK' : 'INSTALLMENT',
        id: c.id,
        title: c.title,
        amountToman: installmentAmountToman,
        dueAt: c.nextDueTimestamp,
      };
    });
}

export function planReminders(
  items: readonly ReminderItem[],
  settings: Partial<ReminderSettings> | undefined,
  nowMs: number,
  firedKeys: readonly string[] = [],
): ReminderPlan {
  const s = normalizeReminderSettings(settings);
  if (!s.enabled) {
    return { oneShots: [], dailySummaryAt: null, dueSoonCount: 0 };
  }

  const today = localDay(nowMs);
  const firedSet = new Set(firedKeys);
  const oneShots: ReminderFire[] = [];
  let dueSoonCount = 0;
  let hasDigestCandidate = false;

  for (const item of items) {
    if (!Number.isFinite(item.dueAt) || item.dueAt <= 0) continue;
    const dueDay = localDay(item.dueAt);
    const diffDays = dueDay - today;

    if (diffDays < -OVERDUE_GRACE_DAYS) continue;
    if (diffDays <= DUE_SOON_DAYS) {
      dueSoonCount += 1;
    }
    if (diffDays <= DAILY_LOOKAHEAD_DAYS) {
      hasDigestCandidate = true;
    }
    if (diffDays > HORIZON_DAYS) continue;

    const key = dueKey(item.kind, item.id, item.dueAt);
    if (firedSet.has(key)) continue;

    const fireDay = Math.max(dueDay - s.leadDays, today);
    let rawFire = dayStart(fireDay) + s.notifyMinuteOfDay * MS_PER_MINUTE;
    if (rawFire < nowMs) {
      rawFire = nowMs + SOON_DELAY_MS;
    }
    const fireAt = shiftOutOfQuiet(rawFire, s.quietHours);

    oneShots.push({
      key,
      kind: item.kind,
      itemId: item.id,
      title: item.title,
      amountToman: item.amountToman,
      dueAt: item.dueAt,
      fireAt,
      overdue: diffDays < 0,
    });
  }

  oneShots.sort((a, b) => a.fireAt - b.fireAt);
  const limitedOneShots = oneShots.slice(0, MAX_ONE_SHOTS);

  let dailySummaryAt: number | null = null;
  if (s.dailyDigestEnabled && hasDigestCandidate) {
    const todayRaw = dayStart(today) + s.notifyMinuteOfDay * MS_PER_MINUTE;
    const candidateDay = firedSet.has(dailyKey(today)) || todayRaw < nowMs ? today + 1 : today;
    if (!firedSet.has(dailyKey(candidateDay))) {
      const candidateRaw = dayStart(candidateDay) + s.notifyMinuteOfDay * MS_PER_MINUTE;
      dailySummaryAt = shiftOutOfQuiet(candidateRaw, s.quietHours);
    }
  }

  return {
    oneShots: limitedOneShots,
    dailySummaryAt,
    dueSoonCount,
  };
}
