import { apiRequest } from './apiClient';

export interface CreditAccount { user_id: string; balance: number; updated_at?: string | null; }
export interface CreditTransaction { id: string; generation_job_id?: string | null; transaction_type: string; amount: number; description?: string | null; created_at: string; }

export const creditService = {
  getAccount: () => apiRequest<CreditAccount>('/api/v1/credits'),
  getHistory: async () => (await apiRequest<{ items: CreditTransaction[] }>('/api/v1/credits/transactions')).items,
};
