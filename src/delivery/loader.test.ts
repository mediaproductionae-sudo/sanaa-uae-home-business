import { describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
const read = vi.hoisted(() => vi.fn());
vi.mock('./delivery.functions', () => ({ readDelivery: read }));
import { loadDelivery } from './loader';

describe('administrator delivery browsing without company membership', () => {
  it('loads company records for the admin portal dashboard, not false zero metrics', async () => {
    read.mockReset().mockResolvedValueOnce({ platform: true, memberships: [] }).mockResolvedValueOnce({ rows: [], total: 0 });
    await loadDelivery(new QueryClient(), 'dashboard', false, 'verified-admin');
    expect(read.mock.calls[1]?.[0]).toEqual({ data: { view: 'companies', page: 0, filter: 'all' } });
  });
  it('uses existing platform authorization to read all shipments', async () => {
    read.mockReset().mockResolvedValueOnce({ platform: true, memberships: [] }).mockResolvedValueOnce({ rows: [] });
    await loadDelivery(new QueryClient(), 'shipments', false, 'verified-admin');
    expect(read.mock.calls[1]?.[0]).toEqual({ data: { view: 'shipments', page: 0, filter: 'all' } });
  });
  it('continues denying drivers and accounts without operational membership', async () => {
    read.mockReset().mockResolvedValue({ platform: false, memberships: [{ role: 'driver', available: false, company_id: 'company-a' }] });
    await loadDelivery(new QueryClient(), 'shipments', false, 'driver');
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('continues scoping operations staff to their actual company', async () => {
    read.mockReset().mockResolvedValueOnce({ platform: false, memberships: [{ role: 'operations', available: true, company_id: 'company-a' }] }).mockResolvedValueOnce({ rows: [] });
    await loadDelivery(new QueryClient(), 'shipments', false, 'operator');
    expect(read.mock.calls[1]?.[0]).toEqual({ data: { view: 'shipments', page: 0, filter: 'all', company_id: 'company-a' } });
  });
});