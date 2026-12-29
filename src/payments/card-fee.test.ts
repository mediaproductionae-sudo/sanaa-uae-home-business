import { describe, expect, it } from 'vitest';
import { cardFeeMinor } from '@/lib/card-fee';

describe('actual card fee deducted from sellers', () => {
  it('uses the fee the provider charged', () => {
    expect(cardFeeMinor({ balance_transaction: { fee: 390, currency: 'aed', exchange_rate: null } })).toBe(390);
  });
  it('converts a fee settled in another currency back to dirhams', () => {
    expect(cardFeeMinor({ balance_transaction: { fee: 109, currency: 'usd', exchange_rate: 0.2725 } })).toBe(400);
  });
  it('stays unknown until the provider reports it, never an estimate', () => {
    expect(cardFeeMinor({ balance_transaction: 'txn_1' })).toBeNull();
    expect(cardFeeMinor(null)).toBeNull();
  });
});
