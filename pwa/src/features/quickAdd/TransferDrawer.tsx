import React from 'react';
import { Icon } from '../../components/Icon';
import { BankAccount } from '../../types';
import { formatCardPan, formatSheba, formatToman } from '../../utils/format';

interface TransferDrawerProps {
  isOpen: boolean;
  accounts: BankAccount[];
  privacyMode: boolean;
  onClose: () => void;
  onCopy: (text: string, id: string, label: string) => void;
  onOpenAddCard: () => void;
}

export const TransferDrawer: React.FC<TransferDrawerProps> = ({
  isOpen,
  accounts,
  privacyMode,
  onClose,
  onCopy,
  onOpenAddCard,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-md bg-[#f8f9fc] rounded-t-[32px] sm:rounded-[32px] max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 bg-white border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-full bg-surface-container-low flex items-center justify-center text-primary">
              <Icon name="credit_card" size={20} />
            </span>
            <div>
              <h3 className="text-body-lg text-primary">کارت‌ها و شماره شبا</h3>
              <p className="text-label-sm text-outline">کپی سریع کارت و شبا جهت انتقال وجه</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-surface-container-low flex items-center justify-center"
            type="button"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="bg-white rounded-[24px] p-4 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] space-y-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-body-lg text-primary">{acc.bankNameFa}</h4>
                  <span className="text-label-sm text-outline">{acc.nickname}</span>
                </div>
                <span className="text-headline-sm text-primary num-tabular">
                  {formatToman(acc.balanceToman, privacyMode)} ت
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-surface-container-low flex items-center justify-between">
                <span dir="ltr" className="font-mono text-sm font-bold text-primary">
                  {formatCardPan(acc.pan, false, privacyMode)}
                </span>
                <button
                  onClick={() => onCopy(acc.pan, `modal_pan_${acc.id}`, 'شماره کارت')}
                  className="px-3 py-1 rounded-full bg-primary text-white text-label-sm"
                  type="button"
                >
                  کپی کارت
                </button>
              </div>

              {acc.sheba && (
                <div className="px-3 py-2 rounded-xl bg-surface-container-low/60 flex items-center justify-between">
                  <span dir="ltr" className="font-mono text-[11px] text-on-surface-variant">
                    {formatSheba(acc.sheba)}
                  </span>
                  <button
                    onClick={() => onCopy(acc.sheba!, `modal_sheba_${acc.id}`, 'شماره شبا')}
                    className="text-secondary font-bold text-label-sm"
                    type="button"
                  >
                    کپی شبا
                  </button>
                </div>
              )}
            </div>
          ))}

          <button
            onClick={() => {
              onClose();
              onOpenAddCard();
            }}
            className="w-full py-3.5 rounded-full bg-primary text-white font-bold text-xs"
            type="button"
          >
            + افزودن کارت بانکی جدید
          </button>
        </div>
      </div>
    </div>
  );
};
