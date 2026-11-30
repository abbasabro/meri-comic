import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { CheckCircle2, Coins, History, LockKeyhole } from 'lucide-react';
import { InkButton } from '../common/InkButton';
import { creditService, creditLabel, CreditTransaction } from '../../services/creditService';
import { getPlanById, subscriptionCatalog } from '../../config/subscriptionCatalog';

interface SubscriptionViewProps { onBackToStudio?: () => void; }

export const SubscriptionView: React.FC<SubscriptionViewProps> = ({ onBackToStudio }) => {
  const balance = useSyncExternalStore(creditService.subscribe, creditService.snapshot);
  const [history, setHistory] = useState<CreditTransaction[]>([]);
  const [selectedId, setSelectedId] = useState(subscriptionCatalog[1].id);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const selectedPlan = getPlanById(selectedId);

  useEffect(() => {
    let active = true;
    Promise.all([creditService.getAccount(), creditService.getHistory()])
      .then(([account, transactions]) => { if (active) { setHistory(transactions); } })
      .catch(() => { if (active) setError('Credit details are temporarily unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return <div className="max-w-6xl mx-auto p-4 lg:p-8 space-y-8">
    <div><h2 className="text-2xl font-black text-[#252238]">Subscription &amp; Credits</h2><p className="text-xs text-[#5F5B70] mt-1">Choose a future plan. Sample values are configurable and not commercially finalized.</p></div>
    {error && <div role="alert" className="p-3 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold">{error}</div>}
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="md:col-span-2 p-5 bg-[#FFFFFF] border-2 border-[#252238] rounded shadow-[2px_2px_0px_#252238]">
        <div className="flex items-center gap-2"><Coins className="w-5 h-5" /><span className="text-xs uppercase font-black tracking-wider">Current credit balance</span></div>
        <div className="text-4xl font-black mt-3">{loading ? '…' : creditLabel({ availableCredits: balance.balance, creditStatus: balance.status })} <span className="text-sm text-[#5F5B70]">credits</span></div>
        <p className="text-xs text-[#5F5B70] mt-2">Subscription status: <strong>Not configured</strong></p>
      </div>
      <div className="p-5 bg-[#F3EFE4] border-2 border-[#252238] rounded"><LockKeyhole className="w-5 h-5 mb-2" /><p className="text-xs font-bold">Payments are not enabled.</p><p className="text-xs text-[#5F5B70] mt-1">Clicking a plan never grants credits. A verified payment and webhook will be required.</p></div>
    </div>
    <section><h3 className="text-sm font-black uppercase tracking-wider mb-3">Available plans</h3><div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {subscriptionCatalog.map((plan) => <button key={plan.id} type="button" aria-pressed={selectedId === plan.id} onClick={() => setSelectedId(plan.id)} className={`text-left p-5 bg-[#FFFFFF] border-2 border-[#252238] rounded shadow-[2px_2px_0px_#252238] ${selectedId === plan.id ? 'ring-2 ring-[#FFD447]' : ''}`}>
        <div className="flex justify-between gap-2"><h4 className="font-black">{plan.name}</h4>{selectedId === plan.id && <CheckCircle2 className="w-4 h-4" />}</div><p className="text-xs text-[#5F5B70] mt-1">{plan.kind === 'monthly' ? 'Monthly subscription' : 'One-time package'}</p><p className="font-black mt-4">{plan.priceLabel}</p><p className="text-sm font-bold mt-1">{plan.credits} credits</p><ul className="mt-4 space-y-1 text-xs text-[#5F5B70]">{plan.benefits.map((item) => <li key={item}>• {item}</li>)}{plan.limitations.map((item) => <li key={item}>• {item}</li>)}</ul>
      </button>)}
    </div></section>
    <section className="p-5 bg-[#FFFFFF] border-2 border-[#252238] rounded shadow-[2px_2px_0px_#252238]"><h3 className="font-black">Selected plan</h3><p className="text-sm mt-2">{selectedPlan?.name} — {selectedPlan?.priceLabel}</p><p className="text-xs text-[#5F5B70] mt-1">{selectedPlan?.credits} credits included. Payment checkout is unavailable until provider approval and server-side verification are configured.</p><InkButton className="mt-4" disabled>Proceed to secure payment</InkButton></section>
    <section><div className="flex items-center gap-2 mb-3"><History className="w-4 h-4" /><h3 className="text-sm font-black uppercase tracking-wider">Purchase &amp; credit history</h3></div><div className="border-2 border-[#252238] bg-[#FFFFFF] rounded divide-y-2 divide-[#252238]">{loading ? <div className="p-4 text-xs text-[#5F5B70]">Loading credit history…</div> : history.length === 0 ? <div className="p-4 text-xs text-[#5F5B70]">No credit transactions yet.</div> : history.map((tx) => <div key={tx.id} className="p-3 flex justify-between text-xs"><span>{tx.description || tx.transaction_type}</span><strong>{tx.amount > 0 ? '+' : ''}{tx.amount}</strong></div>)}</div></section>
    {onBackToStudio && <InkButton variant="secondary" onClick={onBackToStudio}>Back to studio</InkButton>}
  </div>;
};
