import { AppPersistedState } from '../services/storageService';
import { BankAccount, BudgetCap, Commitment, Transaction } from '../types';
import { getCurrentCycleWindow } from '../utils/cycleWindow';
import { getJalaliDate } from '../utils/format';
import { XlsxSheet } from './xlsxWriter';

export interface ReportModel {
  generatedAtMs: number;
  jalaliDateLabel: string;
  cycleStartMs: number;
  cycleEndMs: number;
  totalCreditToman: number;
  totalDebitToman: number;
  netToman: number;
  liquidBalanceToman: number;
  transactions: Transaction[];
  activeCommitments: Commitment[];
  budgetCaps: BudgetCap[];
  accounts: BankAccount[];
}

export type DeliveryResult = 'shared' | 'downloaded' | 'cancelled';

export function buildReportModel(state: AppPersistedState, nowMs: number): ReportModel {
  const window = getCurrentCycleWindow(nowMs, state.cycleConfig.anchorDay);
  const transactions = state.transactions
    .filter((tx) => tx.timestamp >= window.startMs && tx.timestamp < window.endMs)
    .slice()
    .sort((a, b) => b.timestamp - a.timestamp);

  let totalCreditToman = 0;
  let totalDebitToman = 0;
  for (const tx of transactions) {
    if (tx.direction === 'CREDIT') {
      totalCreditToman += tx.amountToman;
    } else {
      totalDebitToman += tx.amountToman;
    }
  }

  const liquidBalanceToman = state.accounts.reduce((sum, a) => sum + a.balanceToman, 0);
  const activeCommitments = state.commitments.filter((c) => !c.isSettled);

  return {
    generatedAtMs: nowMs,
    jalaliDateLabel: getJalaliDate(new Date(nowMs)).formatted,
    cycleStartMs: window.startMs,
    cycleEndMs: window.endMs,
    totalCreditToman,
    totalDebitToman,
    netToman: totalCreditToman - totalDebitToman,
    liquidBalanceToman,
    transactions,
    activeCommitments,
    budgetCaps: state.budgetCaps,
    accounts: state.accounts,
  };
}

export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') {
    return Number.isFinite(v) ? String(v) : '';
  }
  let text = String(v);
  // Neutralize spreadsheet formula injection vectors
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[,"\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildTransactionsCsv(state: AppPersistedState): string {
  const header = ['تاریخ', 'شرح', 'دسته', 'نوع', 'مبلغ (تومان)', 'یادداشت'].map(csvCell).join(',');
  const sorted = state.transactions.slice().sort((a, b) => b.timestamp - a.timestamp);
  const rows = sorted.map((tx) =>
    [
      getJalaliDate(new Date(tx.timestamp)).formatted,
      tx.merchant,
      tx.categoryFa,
      tx.direction === 'CREDIT' ? 'واریز' : 'برداشت',
      tx.amountToman,
      tx.note ?? '',
    ]
      .map(csvCell)
      .join(','),
  );
  return `\uFEFF${[header, ...rows].join('\r\n')}`;
}

function maskPanLast4(pan: string): string {
  const digits = pan.replace(/\D/g, '');
  const last4 = digits.length >= 4 ? digits.slice(-4) : pan.slice(-4);
  return last4 ? `•••• ${last4}` : '••••';
}

export function buildWorkbookSheets(state: AppPersistedState, nowMs: number): XlsxSheet[] {
  const sortedTxns = state.transactions.slice().sort((a, b) => b.timestamp - a.timestamp);
  const txRows = [
    ['تاریخ', 'شرح', 'دسته', 'نوع', 'مبلغ (تومان)', 'یادداشت'],
    ...sortedTxns.map((tx) => [
      getJalaliDate(new Date(tx.timestamp)).formatted,
      tx.merchant,
      tx.categoryFa,
      tx.direction === 'CREDIT' ? 'واریز' : 'برداشت',
      tx.direction === 'DEBIT' ? -Math.abs(tx.amountToman) : Math.abs(tx.amountToman),
      tx.note ?? '',
    ]),
  ];

  const cmtRows = [
    ['عنوان', 'ارائه‌دهنده', 'نوع', 'مبلغ کل', 'مانده', 'اقساط پرداخت‌شده', 'سررسید بعدی'],
    ...state.commitments.map((c) => [
      c.title,
      c.provider,
      c.kind,
      c.totalAmountToman,
      c.remainingAmountToman,
      `${c.paidInstallmentCount}/${c.installmentCount}`,
      c.nextDueTimestamp > 0 ? getJalaliDate(new Date(c.nextDueTimestamp)).formatted : '-',
    ]),
  ];

  const accRows = [
    ['بانک', 'عنوان حساب', 'شماره کارت', 'موجودی (تومان)'],
    ...state.accounts.map((acc) => [
      acc.bankNameFa,
      acc.nickname,
      maskPanLast4(acc.pan),
      acc.balanceToman,
    ]),
  ];

  void nowMs;
  return [
    { name: 'تراکنش‌ها', rows: txRows },
    { name: 'اقساط و چک‌ها', rows: cmtRows },
    { name: 'حساب‌ها', rows: accRows },
  ];
}

export function reportFileStamp(nowMs: number): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

export async function deliverFile(file: File, title: string): Promise<DeliveryResult> {
  if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
    try {
      if (navigator.canShare({ files: [file] }) && typeof navigator.share === 'function') {
        await navigator.share({ files: [file], title });
        return 'shared';
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to browser file download on non-cancellation Web Share errors
    }
  }

  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
