import { describe, expect, it } from 'vitest';
import { initialPreviewShipments, previewReducer } from './preview-state';
describe('isolated delivery preview', () => {
  it('simulates acceptance without mutating the original fixtures', () => {
    const state = initialPreviewShipments();
    const next = previewReducer(state, { type: 'accept', id: 'PREVIEW-101' });
    expect(next.find(s => s.id === 'PREVIEW-101')?.status).toBe('accepted');
    expect(state.find(s => s.id === 'PREVIEW-101')?.status).toBe('offered');
  });
  it('requires a reason and retains it for simulated rejection', () => {
    const state = initialPreviewShipments();
    expect(previewReducer(state, { type: 'reject', id: 'PREVIEW-101', reason: '  ' })).toBe(state);
    const next = previewReducer(state, { type: 'reject', id: 'PREVIEW-101', reason: ' Capacity reached ' });
    expect(next.find(s => s.id === 'PREVIEW-101')).toMatchObject({ status: 'rejected', reason: 'Capacity reached' });
  });
  it('cannot respond to an expired or already accepted offer', () => {
    const state = initialPreviewShipments();
    expect(previewReducer(state, { type: 'accept', id: 'PREVIEW-105' })).toEqual(state);
    expect(previewReducer(state, { type: 'reject', id: 'PREVIEW-103', reason: 'Capacity reached' })).toEqual(state);
  });
  it('resets every local change and never contains genuine shipment UUIDs', () => {
    const state = previewReducer(initialPreviewShipments(), { type: 'accept', id: 'PREVIEW-101' });
    expect(previewReducer(state, { type: 'reset' })).toEqual(initialPreviewShipments());
    expect(state.every(s => s.id.startsWith('PREVIEW-'))).toBe(true);
  });
});