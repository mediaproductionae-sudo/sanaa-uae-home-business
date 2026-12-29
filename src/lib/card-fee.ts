type BalanceTransaction = { fee: number; currency: string; exchange_rate?: number | null };

/** The provider's actual card fee in fils. The fee is reported in the settlement currency, so convert back to AED. */
export function cardFeeMinor(charge: unknown): number | null {
  if (!charge || typeof charge !== 'object') return null;
  const balance = (charge as { balance_transaction?: unknown }).balance_transaction;
  if (!balance || typeof balance !== 'object') return null;
  const { fee, currency, exchange_rate } = balance as BalanceTransaction;
  if (currency === 'aed') return fee;
  return exchange_rate ? Math.round(fee / exchange_rate) : null;
}
