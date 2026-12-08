import React from 'react';
import { createPortal } from 'react-dom';
import { buildReportModel } from '../platform/exportService';
import { AppPersistedState } from '../services/storageService';
import { formatToman, getJalaliDate } from '../utils/format';

interface PrintReportProps {
  state: AppPersistedState;
  nowMs: number;
}

function maskLast4(pan: string): string {
  const digits = pan.replace(/\D/g, '');
  const last4 = digits.length >= 4 ? digits.slice(-4) : pan.slice(-4);
  return last4 ? `•••• ${last4}` : '••••';
}

export const PrintReport: React.FC<PrintReportProps> = ({ state, nowMs }) => {
  if (typeof document === 'undefined' || !document.body) return null;

  const model = buildReportModel(state, nowMs);
  const cycleStartLabel = getJalaliDate(new Date(model.cycleStartMs)).formatted;
  const cycleEndLabel = getJalaliDate(new Date(model.cycleEndMs)).formatted;

  const content = (
    <div className="print-report" dir="rtl" lang="fa">
      <header>
        <h1>گزارش مالی ژتون</h1>
        <p>
          تاریخ تهیه: {model.jalaliDateLabel} | دوره: {cycleStartLabel} تا {cycleEndLabel}
        </p>
      </header>

      <section>
        <h2>خلاصه وضعیت دوره</h2>
        <table>
          <thead>
            <tr>
              <th>مجموع واریز</th>
              <th>مجموع برداشت</th>
              <th>تراز خالص دوره</th>
              <th>موجودی نقد حساب‌ها</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <span className="num">{formatToman(model.totalCreditToman)}</span> تومان
              </td>
              <td>
                <span className="num">{formatToman(model.totalDebitToman)}</span> تومان
              </td>
              <td>
                <span className="num">{formatToman(model.netToman)}</span> تومان
              </td>
              <td>
                <span className="num">{formatToman(model.liquidBalanceToman)}</span> تومان
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>تراکنش‌های دوره</h2>
        {model.transactions.length === 0 ? (
          <p>در این دوره تراکنشی ثبت نشده است.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>تاریخ</th>
                <th>شرح / پذیرنده</th>
                <th>دسته‌بندی</th>
                <th>نوع</th>
                <th>مبلغ (تومان)</th>
              </tr>
            </thead>
            <tbody>
              {model.transactions.map((tx) => (
                <tr key={tx.id}>
                  <td>{getJalaliDate(new Date(tx.timestamp)).formatted}</td>
                  <td>{tx.merchant}</td>
                  <td>{tx.categoryFa}</td>
                  <td>{tx.direction === 'CREDIT' ? 'واریز' : 'برداشت'}</td>
                  <td>
                    <span className="num">{formatToman(tx.amountToman)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h2>تعهدات، اقساط و چک‌های فعال</h2>
        {model.activeCommitments.length === 0 ? (
          <p>تعهد فعالی وجود ندارد.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>عنوان</th>
                <th>ارائه‌دهنده</th>
                <th>نوع</th>
                <th>مبلغ کل</th>
                <th>مانده</th>
                <th>اقساط</th>
              </tr>
            </thead>
            <tbody>
              {model.activeCommitments.map((c) => (
                <tr key={c.id}>
                  <td>{c.title}</td>
                  <td>{c.provider}</td>
                  <td>{c.kind}</td>
                  <td>
                    <span className="num">{formatToman(c.totalAmountToman)}</span>
                  </td>
                  <td>
                    <span className="num">{formatToman(c.remainingAmountToman)}</span>
                  </td>
                  <td>
                    <span className="num">
                      {c.paidInstallmentCount}/{c.installmentCount}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {model.budgetCaps.length > 0 && (
        <section>
          <h2>سقف‌های بودجه ماهانه</h2>
          <table>
            <thead>
              <tr>
                <th>دسته‌بندی</th>
                <th>سقف ماهانه (تومان)</th>
              </tr>
            </thead>
            <tbody>
              {model.budgetCaps.map((cap) => (
                <tr key={cap.categoryFa}>
                  <td>{cap.categoryFa}</td>
                  <td>
                    <span className="num">{formatToman(cap.monthlyLimitToman)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section>
        <h2>حساب‌های بانکی</h2>
        {model.accounts.length === 0 ? (
          <p>حساب بانکی ثبت نشده است.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>بانک</th>
                <th>عنوان حساب</th>
                <th>شماره کارت</th>
                <th>موجودی (تومان)</th>
              </tr>
            </thead>
            <tbody>
              {model.accounts.map((acc) => (
                <tr key={acc.id}>
                  <td>{acc.bankNameFa}</td>
                  <td>{acc.nickname}</td>
                  <td>
                    <span className="num">{maskLast4(acc.pan)}</span>
                  </td>
                  <td>
                    <span className="num">{formatToman(acc.balanceToman)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );

  return createPortal(content, document.body);
};
