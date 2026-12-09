import { Icon } from '../../components/Icon';
import type { VerifiedMarketState } from '../../services/marketService';

interface MarketStatusBannerProps {
  marketState: VerifiedMarketState;
  quotesCount: number;
  isRefreshingRates: boolean;
  onRefreshRates: () => void;
}

export function MarketStatusBanner({
  marketState,
  quotesCount,
  isRefreshingRates,
  onRefreshRates,
}: MarketStatusBannerProps) {
  return (
    <>
      <div
        data-testid="market-freshness-state"
        data-freshness={marketState.freshness}
        data-verified={String(marketState.verified)}
        data-status-reason={marketState.statusReason}
        data-quotes-count={String(quotesCount)}
        className="sr-only"
      />
      {marketState.freshness !== 'fresh' && (
        <div
          data-testid="market-status-banner"
          data-freshness={marketState.freshness}
          role="status"
          className={`mb-3 flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-[12px] font-bold ${
            marketState.freshness === 'stale'
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Icon name="warning" size={16} />
            <span>
              {marketState.freshness === 'stale'
                ? 'نرخ‌های بازار قدیمی هستند (بیش از ۴۸ ساعت از آخرین بروزرسانی گذشته است).'
                : marketState.freshness === 'expired'
                ? 'نرخ‌های بازار منقضی شده‌اند (بیش از ۷ روز). ارزش دارایی‌ها تقریبی است.'
                : 'امضای دیجیتال نرخ‌های بازار تایید نشد؛ نمایش نرخ‌ها متوقف شده است.'}
            </span>
          </div>
          {(marketState.freshness === 'stale' || marketState.freshness === 'expired') && (
            <button
              type="button"
              data-testid="market-retry-button"
              onClick={onRefreshRates}
              disabled={isRefreshingRates}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                marketState.freshness === 'stale'
                  ? 'border-amber-300 bg-amber-100/80 text-amber-900 hover:bg-amber-200/70'
                  : 'border-rose-300 bg-rose-100/80 text-rose-900 hover:bg-rose-200/70'
              }`}
            >
              <Icon
                name="sync"
                size={13}
                className={isRefreshingRates ? 'animate-spin' : ''}
              />
              <span>تلاش مجدد</span>
            </button>
          )}
        </div>
      )}
    </>
  );
}
