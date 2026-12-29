// Browser-only rehearsal data: never pass these IDs to delivery commands or persist them.
export type PreviewStatus = 'offered' | 'accepted' | 'rejected' | 'expired';
export type PreviewShipment = {
  id: string; status: PreviewStatus; pickup: [string, string]; dropoff: [string, string];
  item: [string, string]; quantity: number; fee: number; reason: string;
};
export function initialPreviewShipments(): PreviewShipment[] {
  return [
    { id: 'PREVIEW-101', status: 'offered', pickup: ['دبي · البرشاء', 'Dubai · Al Barsha'], dropoff: ['الشارقة · المجاز', 'Sharjah · Al Majaz'], item: ['سلة هدايا', 'Gift basket'], quantity: 2, fee: 2500, reason: '' },
    { id: 'PREVIEW-102', status: 'offered', pickup: ['عجمان · النعيمية', 'Ajman · Al Nuaimiya'], dropoff: ['دبي · مردف', 'Dubai · Mirdif'], item: ['قطعة خزفية', 'Ceramic piece'], quantity: 1, fee: 3000, reason: '' },
    { id: 'PREVIEW-103', status: 'accepted', pickup: ['أبوظبي · الخالدية', 'Abu Dhabi · Al Khalidiya'], dropoff: ['أبوظبي · المشرف', 'Abu Dhabi · Al Mushrif'], item: ['علبة بخور', 'Incense box'], quantity: 3, fee: 2000, reason: '' },
    { id: 'PREVIEW-104', status: 'rejected', pickup: ['دبي · جميرا', 'Dubai · Jumeirah'], dropoff: ['الشارقة · التعاون', 'Sharjah · Al Taawun'], item: ['مخبوزات', 'Baked goods'], quantity: 1, fee: 2500, reason: 'PREVIEW_CAPACITY' },
    { id: 'PREVIEW-105', status: 'expired', pickup: ['الشارقة · القاسمية', 'Sharjah · Al Qasimia'], dropoff: ['عجمان · الراشدية', 'Ajman · Al Rashidiya'], item: ['مشغولات يدوية', 'Handmade crafts'], quantity: 2, fee: 2000, reason: '' },
  ];
}
export type PreviewAction = { type: 'reset' } | { type: 'accept'; id: string } | { type: 'reject'; id: string; reason: string };
export function previewReducer(state: PreviewShipment[], action: PreviewAction): PreviewShipment[] {
  if (action.type === 'reset') return initialPreviewShipments();
  if (action.type === 'reject' && action.reason.trim().length < 3) return state;
  return state.map(shipment => shipment.id === action.id && shipment.status === 'offered'
    ? { ...shipment, status: action.type === 'accept' ? 'accepted' : 'rejected', reason: action.type === 'reject' ? action.reason.trim() : '' }
    : shipment);
}