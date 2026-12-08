import { DailyClosePoint, HoldingLot, HoldingLotSummary, HoldingPosition, RatePeriod } from '../types';

export const PNL_EPS = 1e-9;
export const UNCOVERED_EPS = 1e-7;
export const DAILY_RATE_KEEP_DAYS = 5 * 366 + 30; // 1860 days (~5 years + buffer)
export const PERIOD_GRACE_DAYS = 3;

export const RATE_PERIOD_DAYS: Record<RatePeriod, number> = {
  WEEK: 7,
  MONTH: 30,
  MONTH_3: 91,
  YEAR: 365,
  YEAR_5: 5 * 365 + 1,
};

export function isValidLot(lot: HoldingLot | null | undefined): lot is HoldingLot {
  if (!lot) return false;
  if (lot.side !== 'BUY' && lot.side !== 'SELL') return false;
  if (!Number.isFinite(lot.amount) || lot.amount <= PNL_EPS) return false;
  if (!Number.isFinite(lot.unitPriceToman) || lot.unitPriceToman < 0) return false;
  if (!Number.isFinite(lot.totalToman) || lot.totalToman < 0) return false;
  if (!Number.isFinite(lot.occurredAt)) return false;
  return true;
}

/**
 * Summarizes buy/sell lots using oldest-first weighted average cost basis.
 */
export function summarizeLots(lots: readonly HoldingLot[] | undefined): HoldingLotSummary {
  const valid = (lots ?? []).filter(isValidLot).slice().sort((a, b) => {
    if (a.occurredAt !== b.occurredAt) return a.occurredAt - b.occurredAt;
    return a.id.localeCompare(b.id);
  });

  let qty = 0;
  let totalCost = 0;
  let realized = 0;
  let costKnown = true;

  for (const lot of valid) {
    const lotTotal = lot.totalToman > 0 ? lot.totalToman : lot.amount * lot.unitPriceToman;
    if (lot.side === 'BUY') {
      qty += lot.amount;
      totalCost += lotTotal;
    } else {
      const covered = Math.min(lot.amount, qty);
      if (covered < lot.amount - PNL_EPS) {
        costKnown = false;
      }
      if (covered > PNL_EPS && qty > PNL_EPS) {
        const avgCost = totalCost / qty;
        const soldCost = avgCost * covered;
        const proportion = covered / lot.amount;
        realized += lotTotal * proportion - soldCost;
        qty = Math.max(0, qty - covered);
        totalCost = Math.max(0, totalCost - soldCost);
      } else if (qty <= PNL_EPS) {
        costKnown = false;
      }
    }
  }

  return {
    currentQty: qty > PNL_EPS ? qty : 0,
    averageCostToman: qty > PNL_EPS ? totalCost / qty : 0,
    totalCostToman: qty > PNL_EPS ? totalCost : 0,
    realizedPnlToman: realized,
    costKnown,
    lotCount: valid.length,
  };
}

export function positionOf(
  currentQty: number,
  spotUnitPriceToman: number,
  lots: readonly HoldingLot[] | undefined,
): HoldingPosition {
  const summary = summarizeLots(lots);
  const qty = Number.isFinite(currentQty) && currentQty > 0 ? currentQty : 0;
  const spot = Number.isFinite(spotUnitPriceToman) && spotUnitPriceToman > 0 ? spotUnitPriceToman : 0;
  const marketValueToman = qty * spot;

  const rawUncovered = qty - summary.currentQty;
  const uncoveredAmount = rawUncovered > UNCOVERED_EPS ? rawUncovered : 0;
  const costKnown = summary.costKnown && uncoveredAmount === 0;

  if (qty <= PNL_EPS) {
    return {
      qty: 0,
      marketValueToman: 0,
      costBasisToman: 0,
      unrealizedPnlToman: 0,
      unrealizedPnlPct: 0,
      realizedPnlToman: summary.realizedPnlToman,
      totalPnlToman: summary.realizedPnlToman,
      costKnown,
      uncoveredAmount: 0,
    };
  }

  const coveredQty = Math.min(qty, summary.currentQty);
  const costBasisToman =
    summary.currentQty > PNL_EPS ? summary.averageCostToman * coveredQty : 0;
  const unrealizedPnlToman = costKnown ? marketValueToman - costBasisToman : 0;
  const unrealizedPnlPct =
    costKnown && costBasisToman > PNL_EPS ? (unrealizedPnlToman / costBasisToman) * 100 : 0;

  return {
    qty,
    marketValueToman,
    costBasisToman,
    unrealizedPnlToman,
    unrealizedPnlPct,
    realizedPnlToman: summary.realizedPnlToman,
    totalPnlToman: summary.realizedPnlToman + unrealizedPnlToman,
    costKnown,
    uncoveredAmount,
  };
}

export function recordClose(
  dailyRates: Record<string, Record<number, number>> | undefined,
  rateKey: string,
  epochDay: number,
  closeToman: number,
): Record<string, Record<number, number>> {
  const next: Record<string, Record<number, number>> = { ...(dailyRates ?? {}) };
  if (!rateKey || !Number.isFinite(epochDay) || !Number.isFinite(closeToman) || closeToman <= 0) {
    return next;
  }
  const normalizedDay = Math.floor(epochDay);
  const minKeepDay = normalizedDay - DAILY_RATE_KEEP_DAYS;
  const existing = next[rateKey] ?? {};
  const pruned: Record<number, number> = {};
  for (const [k, v] of Object.entries(existing)) {
    const dayNum = Number(k);
    if (Number.isFinite(dayNum) && dayNum >= minKeepDay && Number.isFinite(v) && v > 0) {
      pruned[dayNum] = v;
    }
  }
  pruned[normalizedDay] = closeToman;
  next[rateKey] = pruned;
  return next;
}

export function rateSeries(
  closesByDay: Record<number, number> | undefined,
  period: RatePeriod,
  todayDay: number,
): DailyClosePoint[] {
  if (!closesByDay || !Number.isFinite(todayDay)) return [];
  const lookbackDays = RATE_PERIOD_DAYS[period];
  const minDay = Math.floor(todayDay) - lookbackDays - PERIOD_GRACE_DAYS;
  const maxDay = Math.floor(todayDay);

  const points: DailyClosePoint[] = [];
  for (const [k, v] of Object.entries(closesByDay)) {
    const day = Number(k);
    if (Number.isFinite(day) && day >= minDay && day <= maxDay && Number.isFinite(v) && v > 0) {
      points.push({ day, closeToman: v });
    }
  }
  points.sort((a, b) => a.day - b.day);
  return points;
}

export interface DayChangeResult {
  latestDay: number;
  prevDay: number;
  changeToman: number;
  changePct: number;
}

export function dayChange(
  closesByDay: Record<number, number> | undefined,
  todayDay: number,
  maxGapDays = 3,
): DayChangeResult | null {
  if (!closesByDay || !Number.isFinite(todayDay)) return null;
  const maxDay = Math.floor(todayDay);
  const points: DailyClosePoint[] = [];
  for (const [k, v] of Object.entries(closesByDay)) {
    const day = Number(k);
    if (Number.isFinite(day) && day <= maxDay && Number.isFinite(v) && v > 0) {
      points.push({ day, closeToman: v });
    }
  }
  if (points.length < 2) return null;
  points.sort((a, b) => b.day - a.day);

  const latest = points[0];
  const prev = points[1];
  if (latest.day - prev.day > maxGapDays) return null;

  const changeToman = latest.closeToman - prev.closeToman;
  const changePct = prev.closeToman > 0 ? (changeToman / prev.closeToman) * 100 : 0;
  return {
    latestDay: latest.day,
    prevDay: prev.day,
    changeToman,
    changePct,
  };
}
