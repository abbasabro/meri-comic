/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Coins, X, ArrowUpRight, ArrowDownLeft, History, Plus } from 'lucide-react';
import { CreditTransaction, User } from '../../types/comic';
import { comicService } from '../../services/comicService';
import { InkButton } from '../common/InkButton';

interface CreditSummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreditUpdated?: (newUser: User) => void;
}

export const CreditSummaryModal: React.FC<CreditSummaryModalProps> = ({
  isOpen,
  onClose,
  onCreditUpdated,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [topUpSuccess, setTopUpSuccess] = useState(false);

  const loadData = async () => {
    setLoading(true);
    const u = await comicService.getCurrentUser();
    const tx = await comicService.getCreditHistory();
    setUser(u);
    setTransactions(tx);
    setLoading(false);
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
      setTopUpSuccess(false);
    }
  }, [isOpen]);

  const handleTopUp = async (amount: number) => {
    const updated = await comicService.topUpCredits(amount);
    setUser(updated);
    setTopUpSuccess(true);
    const tx = await comicService.getCreditHistory();
    setTransactions(tx);
    if (onCreditUpdated) onCreditUpdated(updated);
    setTimeout(() => setTopUpSuccess(false), 2500);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#252238]/60 backdrop-blur-[1px]"
    >
      <div className="relative w-full max-w-xl max-h-[90vh] flex flex-col bg-[#FFFDF7] border-2 border-[#252238] shadow-[6px_6px_0px_#252238] rounded overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b-2 border-[#252238] bg-[#FFFFFF]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#FFD447] border-2 border-[#252238] rounded">
              <Coins className="w-5 h-5 text-[#252238]" />
            </div>
            <div>
              <h2 id="credits-modal-title" className="text-lg font-extrabold text-[#252238]">
                Studio Credits & Usage
              </h2>
              <p className="text-xs text-[#5F5B70]">App-level creation quota • Labelled MOCK</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 border border-transparent hover:border-[#252238] rounded text-[#5F5B70] hover:text-[#252238]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Balance card */}
          <div className="p-5 bg-[#FFFFFF] border-2 border-[#252238] rounded flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs uppercase font-extrabold tracking-wider text-[#5F5B70]">
                Available Balance
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-4xl font-extrabold text-[#252238]">
                  {loading ? '…' : user?.availableCredits}
                </span>
                <span className="text-sm font-bold text-[#5F5B70]">credits</span>
              </div>
              <p className="text-xs text-[#5F5B70] mt-1 max-w-[45ch]">
                Non-token abstraction. Sufficient for ~{Math.floor((user?.availableCredits || 0) / 6)} full 3-page comics.
              </p>
            </div>

            <div className="flex flex-col gap-2 shrink-0">
              <span className="text-xs font-bold text-[#5F5B70]">Simulate Top-Up (FYP):</span>
              <div className="flex gap-2">
                <InkButton size="sm" variant="secondary" onClick={() => handleTopUp(20)}>
                  +20 Credits
                </InkButton>
                <InkButton size="sm" variant="primary" onClick={() => handleTopUp(50)}>
                  +50 Credits
                </InkButton>
              </div>
            </div>
          </div>

          {topUpSuccess && (
            <div className="p-3 bg-[#FFD447]/40 border-2 border-[#252238] rounded text-xs font-bold flex items-center gap-2 text-[#252238]">
              <Plus className="w-4 h-4" /> Credits successfully added to your account!
            </div>
          )}

          {/* Pricing Policy Breakdown */}
          <div className="border-2 border-[#252238] bg-[#F3EFE4] p-4 rounded space-y-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#252238]">
              Backend Rate Card (MOCK)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div className="bg-[#FFFFFF] p-2.5 border border-[#252238] rounded">
                <div className="font-bold text-[#252238]">Story Planning</div>
                <div className="text-[#5F5B70] mt-0.5">1 credit / story</div>
              </div>
              <div className="bg-[#FFFFFF] p-2.5 border border-[#252238] rounded">
                <div className="font-bold text-[#252238]">Character Consistency</div>
                <div className="text-[#5F5B70] mt-0.5">1 credit / cast</div>
              </div>
              <div className="bg-[#FFFFFF] p-2.5 border border-[#252238] rounded">
                <div className="font-bold text-[#252238]">Artwork Panel</div>
                <div className="text-[#5F5B70] mt-0.5">2 credits / panel</div>
              </div>
            </div>
          </div>

          {/* History */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <History className="w-4 h-4 text-[#252238]" />
              <h3 className="text-sm font-extrabold text-[#252238] uppercase tracking-wider">
                Usage & Grant History
              </h3>
            </div>

            <div className="border-2 border-[#252238] bg-[#FFFFFF] rounded divide-y-2 divide-[#252238] max-h-52 overflow-y-auto">
              {transactions.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#5F5B70]">No recent transactions</div>
              ) : (
                transactions.map((tx) => (
                  <div key={tx.id} className="p-3 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1 border border-[#252238] rounded bg-[#F3EFE4]">
                        {tx.type === 'top_up' ? (
                          <ArrowDownLeft className="w-3.5 h-3.5 text-[#252238]" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#252238]" />
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-[#252238]">{tx.description}</div>
                        <div className="text-[11px] text-[#5F5B70]">
                          {new Date(tx.timestamp).toLocaleString()}
                        </div>
                      </div>
                    </div>
                    <div
                      className={`font-black text-sm ${
                        tx.amount > 0 ? 'text-[#252238]' : 'text-[#252238]'
                      }`}
                    >
                      {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t-2 border-[#252238] bg-[#FFFFFF] flex justify-end">
          <InkButton variant="secondary" size="md" onClick={onClose}>
            Close
          </InkButton>
        </div>
      </div>
    </div>
  );
};
