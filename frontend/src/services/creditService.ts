import { apiRequest } from './apiClient';

export interface CreditAccount { user_id: string; balance: number; updated_at?: string | null; }
export interface CreditTransaction { id: string; generation_job_id?: string | null; transaction_type: string; amount: number; description?: string | null; created_at: string; }

export interface CreditState { balance: number | null; status: 'loading' | 'ready' | 'unavailable'; }
let owner: string | null = null;
let revision = 0;
let state: CreditState = { balance: null, status: 'loading' };
const listeners = new Set<() => void>();
function publish(next: CreditState) { state = next; listeners.forEach(fn => fn()); }

export function creditLabel(user?: { availableCredits: number | null; creditStatus?: string } | null) {
  return user?.creditStatus === 'loading' ? 'Loading…' : user?.availableCredits == null ? 'Unavailable' : String(user.availableCredits);
}

export const creditService = {
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  snapshot: () => state,
  ownerId: () => owner,
  setOwner(id: string | null) { if (owner !== id) { owner = id; revision++; publish({ balance: null, status: 'loading' }); } },
  async getAccount() {
    const version = ++revision;
    try {
      const account = await apiRequest<CreditAccount>('/api/v1/credits');
      if (!Number.isFinite(account.balance) || account.balance < 0) throw new Error('Credit balance is unavailable');
      if (version === revision) publish({ balance: account.balance, status: 'ready' });
      return account;
    } catch (error) {
      if (version === revision) publish({ balance: null, status: 'unavailable' });
      throw error;
    }
  },
  refresh() { return creditService.getAccount().catch(() => undefined); },
  getHistory: async () => (await apiRequest<{ items: CreditTransaction[] }>('/api/v1/credits/transactions')).items,
};
