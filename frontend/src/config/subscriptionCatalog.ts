export type PlanKind = 'one_time' | 'monthly';

export interface SubscriptionPlan {
  id: string;
  name: string;
  kind: PlanKind;
  priceLabel: string;
  credits: number;
  benefits: string[];
  limitations: string[];
}

// Sample values for product review only. They are not commercial pricing.
export const subscriptionCatalog: SubscriptionPlan[] = [
  {
    id: 'starter', name: 'Starter', kind: 'one_time', priceLabel: 'Sample price: PKR 499', credits: 100,
    benefits: ['100 creation credits', 'No recurring billing'], limitations: ['Credits are not refundable until payment integration exists'],
  },
  {
    id: 'creator', name: 'Creator', kind: 'monthly', priceLabel: 'Sample price: PKR 999 / month', credits: 300,
    benefits: ['300 credits each month', 'Best for regular creators'], limitations: ['Monthly renewal requires a verified payment provider'],
  },
  {
    id: 'studio', name: 'Studio', kind: 'monthly', priceLabel: 'Sample price: PKR 2,499 / month', credits: 1_000,
    benefits: ['1,000 credits each month', 'For larger comic projects'], limitations: ['Monthly renewal requires a verified payment provider'],
  },
];

export const getPlanById = (id: string) => subscriptionCatalog.find((plan) => plan.id === id) ?? null;
