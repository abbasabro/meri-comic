# Meri Comic payment integration boundary

Phase 3B intentionally does not connect a payment provider or grant credits from the browser.

The frontend reads `credit_accounts` and `credit_transactions` through the authenticated FastAPI read-only endpoints. The subscription catalog contains sample values for product review only. Selecting a plan does not create a purchase, update a balance, or return a simulated success.

Before a provider is approved, the backend must add a provider adapter that:

1. Creates checkout sessions server-side from a server-owned catalog/price mapping.
2. Keeps provider credentials in backend environment variables only.
3. Verifies webhook signatures and payment status server-side.
4. Uses the provider event ID as an idempotency key in a transactional credit-grant workflow.
5. Grants the configured package amount only after a verified, successful event.
6. Records a traceable purchase transaction tied to the authenticated user and provider event.
7. Handles retries, refunds, disputes, and subscription renewal/cancellation events without trusting browser input.

No database migration is required for this foundation. The existing `credit_transactions.idempotency_key` is the intended duplicate-event guard when the approved payment integration is implemented.
