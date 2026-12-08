import { describe, expect, it } from 'vitest';
import {
  DAILY_RATE_KEEP_DAYS,
  dayChange,
  isValidLot,
  positionOf,
  rateSeries,
  recordClose,
  summarizeLots,
} from '../src/domain/holdingPnl';
import { HoldingLot } from '../src/types';

describe('HoldingPnl Domain Engine', () => {
  it('computes oldest-first average cost, realized PnL, and unrealized PnL across buys and partial sells', () => {
    const lots: HoldingLot[] = [
      {
        id: 'lot-2',
        side: 'BUY',
        amount: 2,
        unitPriceToman: 5_000_000,
        totalToman: 10_000_000,
        occurredAt: 2_000,
      },
      {
        id: 'lot-1',
        side: 'BUY',
        amount: 2,
        unitPriceToman: 4_000_000,
        totalToman: 8_000_000,
        occurredAt: 1_000,
      },
      {
        id: 'lot-3',
        side: 'SELL',
        amount: 1,
        unitPriceToman: 6_000_000,
        totalToman: 6_000_000,
        occurredAt: 3_000,
      },
    ];

    // Before sell: 4 units costing 18,000,000 (avg 4,500,000).
    // Sell 1 @ 6,000,000 => realized +1,500,000; 3 units remain @ 4,500,000 (13,500,000).
    const summary = summarizeLots(lots);
    expect(summary.costKnown).toBe(true);
    expect(summary.currentQty).toBeCloseTo(3, 8);
    expect(summary.averageCostToman).toBeCloseTo(4_500_000, 4);
    expect(summary.totalCostToman).toBeCloseTo(13_500_000, 4);
    expect(summary.realizedPnlToman).toBeCloseTo(1_500_000, 4);

    // Spot = 5,500,000 => market value 16,500,000; unrealized = +3,000,000; total = +4,500,000
    const pos = positionOf(3, 5_500_000, lots);
    expect(pos.costKnown).toBe(true);
    expect(pos.uncoveredAmount).toBe(0);
    expect(pos.marketValueToman).toBeCloseTo(16_500_000, 4);
    expect(pos.costBasisToman).toBeCloseTo(13_500_000, 4);
    expect(pos.unrealizedPnlToman).toBeCloseTo(3_000_000, 4);
    expect(pos.totalPnlToman).toBeCloseTo(4_500_000, 4);
    expect(pos.unrealizedPnlPct).toBeCloseTo((3_000_000 / 13_500_000) * 100, 6);
  });

  it('flags unknown cost for uncovered buys or oversells and clamps floating noise <= 1e-7', () => {
    const buyOnly: HoldingLot[] = [
      {
        id: 'b1',
        side: 'BUY',
        amount: 2,
        unitPriceToman: 1_000_000,
        totalToman: 2_000_000,
        occurredAt: 100,
      },
    ];

    const noisyPos = positionOf(2 + 1e-8, 1_200_000, buyOnly);
    expect(noisyPos.uncoveredAmount).toBe(0);
    expect(noisyPos.costKnown).toBe(true);

    const uncoveredPos = positionOf(3, 1_200_000, buyOnly);
    expect(uncoveredPos.costKnown).toBe(false);
    expect(uncoveredPos.uncoveredAmount).toBeCloseTo(1, 8);

    const oversellLots: HoldingLot[] = [
      ...buyOnly,
      {
        id: 's1',
        side: 'SELL',
        amount: 4,
        unitPriceToman: 1_200_000,
        totalToman: 4_800_000,
        occurredAt: 200,
      },
    ];
    const oversellSummary = summarizeLots(oversellLots);
    expect(oversellSummary.costKnown).toBe(false);
    expect(oversellSummary.currentQty).toBe(0);
  });

  it('filters invalid lots cleanly', () => {
    expect(isValidLot(null)).toBe(false);
    expect(
      isValidLot({
        id: 'bad',
        side: 'BUY',
        amount: 0,
        unitPriceToman: 100,
        totalToman: 0,
        occurredAt: 1,
      }),
    ).toBe(false);
    expect(
      isValidLot({
        id: 'bad-neg',
        side: 'BUY',
        amount: 1,
        unitPriceToman: -5,
        totalToman: 10,
        occurredAt: 1,
      }),
    ).toBe(false);
  });

  it('records daily closes with 5-year retention and computes series and day change', () => {
    const today = 20_500;
    let rates = recordClose(undefined, 'GOLD18', today - DAILY_RATE_KEEP_DAYS - 5, 4_000_000);
    rates = recordClose(rates, 'GOLD18', today - 2, 4_800_000);
    rates = recordClose(rates, 'GOLD18', today, 5_040_000);

    expect(rates.GOLD18[today - DAILY_RATE_KEEP_DAYS - 5]).toBeUndefined();
    const weekSeries = rateSeries(rates.GOLD18, 'WEEK', today);
    expect(weekSeries).toEqual([
      { day: today - 2, closeToman: 4_800_000 },
      { day: today, closeToman: 5_040_000 },
    ]);

    const delta = dayChange(rates.GOLD18, today, 3);
    expect(delta).not.toBeNull();
    expect(delta?.changeToman).toBe(240_000);
    expect(delta?.changePct).toBeCloseTo(5, 6);

    expect(dayChange({ [today - 10]: 4_000_000, [today]: 4_500_000 }, today, 3)).toBeNull();
  });
});
