import { describe, expect, it } from 'vitest';
import {
  buildReportModel,
  buildTransactionsCsv,
  buildWorkbookSheets,
  csvCell,
} from '../src/platform/exportService';
import { AppPersistedState, INITIAL_STATE } from '../src/services/storageService';
import { getCurrentCycleWindow } from '../src/utils/cycleWindow';

describe('Report Model, Formula-Safe CSV & Workbook Sheets Exporter', () => {
  it('guards CSV cells against formula injection, escapes quotes/commas, and prepends UTF-8 BOM', () => {
    expect(csvCell('=SUM(1)')).toBe("'=SUM(1)");
    expect(csvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(42_000)).toBe('42000');

    const nowMs = Date.UTC(2026, 5, 10, 10, 0, 0);
    const state: AppPersistedState = {
      ...INITIAL_STATE,
      transactions: [
        {
          id: 't1',
          timestamp: nowMs,
          amountToman: 250_000,
          direction: 'DEBIT',
          categoryFa: 'خوراک',
          merchant: '=HYPERLINK("evil"), فروشگاه',
          note: 'یادداشت',
          necessity: 'NEED',
        },
      ],
    };

    const csv = buildTransactionsCsv(state);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('\r\n');
    expect(csv).toContain(`"'=HYPERLINK(""evil""), فروشگاه"`);
  });

  it('computes cycle report totals and masks 16-digit PANs in workbook sheets', () => {
    const nowMs = Date.UTC(2026, 5, 10, 12, 0, 0);
    const win = getCurrentCycleWindow(nowMs, 1);

    const state: AppPersistedState = {
      ...INITIAL_STATE,
      cycleConfig: { anchorDay: 1, targetMonthlyBudgetToman: 20_000_000 },
      accounts: [
        {
          id: 'acc1',
          bankKey: 'BLU',
          bankNameFa: 'بلو بانک',
          pan: '6219861912345678',
          balanceToman: 12_000_000,
          nickname: 'بلو اصلی',
          theme: 'default',
          updatedAt: nowMs,
        },
      ],
      transactions: [
        {
          id: 'tx-in',
          timestamp: win.startMs + 3600_000,
          amountToman: 5_000_000,
          direction: 'CREDIT',
          categoryFa: 'حقوق',
          merchant: 'واریز حقوق',
          necessity: 'SAVINGS',
        },
        {
          id: 'tx-out',
          timestamp: win.startMs + 7200_000,
          amountToman: 1_200_000,
          direction: 'DEBIT',
          categoryFa: 'خوراک',
          merchant: 'سوپرمارکت',
          necessity: 'NEED',
        },
        {
          id: 'tx-old',
          timestamp: win.startMs - 86_400_000,
          amountToman: 9_999_999,
          direction: 'DEBIT',
          categoryFa: 'سایر',
          merchant: 'دوره قبل',
          necessity: 'WANT',
        },
      ],
    };

    const report = buildReportModel(state, nowMs);
    expect(report.totalCreditToman).toBe(5_000_000);
    expect(report.totalDebitToman).toBe(1_200_000);
    expect(report.netToman).toBe(3_800_000);
    expect(report.liquidBalanceToman).toBe(12_000_000);
    expect(report.transactions).toHaveLength(2);

    const sheets = buildWorkbookSheets(state, nowMs);
    expect(sheets).toHaveLength(3);
    const accountsSheetJson = JSON.stringify(sheets[2]);
    expect(accountsSheetJson).not.toContain('6219861912345678');
    expect(accountsSheetJson).toContain('•••• 5678');
  });
});
