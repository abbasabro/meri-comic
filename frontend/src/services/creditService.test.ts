import { beforeEach, expect, it, vi } from 'vitest';
import { apiRequest } from './apiClient';
import { creditLabel, creditService } from './creditService';
vi.mock('./apiClient', () => ({ apiRequest: vi.fn() }));
const request = vi.mocked(apiRequest);
beforeEach(() => { request.mockReset(); creditService.setOwner(crypto.randomUUID()); });
it('maps the authoritative balance without inventing a starting balance', async () => {
  expect(creditLabel({ availableCredits: null, creditStatus: creditService.snapshot().status })).toMatch(/^Loading/);
  request.mockResolvedValue({ user_id: 'owner', balance: 94 });
  await creditService.getAccount(); expect(creditService.snapshot()).toEqual({ balance: 94, status: 'ready' });
  expect(request).toHaveBeenCalledWith('/api/v1/credits');
});
it('distinguishes genuine zero from unavailable and loading', async () => {
  expect(creditLabel({ availableCredits: 0, creditStatus: 'ready' })).toBe('0');
  request.mockRejectedValue(new Error('offline')); await creditService.refresh();
  expect(creditService.snapshot()).toEqual({ balance: null, status: 'unavailable' });
  expect(creditLabel({ availableCredits: null, creditStatus: 'unavailable' })).toBe('Unavailable');
});
it('notifies all subscribers after reservation and settlement reads', async () => {
  const listener = vi.fn(); const unsubscribe = creditService.subscribe(listener);
  request.mockResolvedValueOnce({ balance: 94 }).mockResolvedValueOnce({ balance: 94 });
  await creditService.refresh(); await creditService.refresh();
  expect(listener).toHaveBeenCalledTimes(2); unsubscribe();
});
it('ignores late responses from another account', async () => {
  let resolve!: (value: unknown) => void;
  request.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  const old = creditService.getAccount(); creditService.setOwner('different-owner'); resolve({ balance: 100 }); await old;
  expect(creditService.snapshot().balance).toBeNull();
});
