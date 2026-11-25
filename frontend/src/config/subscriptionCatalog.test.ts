import { describe, expect, it } from 'vitest';
import { getPlanById, subscriptionCatalog } from './subscriptionCatalog';

describe('subscription catalog', () => {
  it('contains configurable one-time and monthly sample plans', () => {
    expect(subscriptionCatalog.map((plan) => plan.id)).toEqual(['starter', 'creator', 'studio']);
    expect(subscriptionCatalog.filter((plan) => plan.kind === 'monthly')).toHaveLength(2);
    expect(getPlanById('creator')?.credits).toBe(300);
  });

  it('does not resolve an unknown plan', () => {
    expect(getPlanById('unapproved-plan')).toBeNull();
  });
});
