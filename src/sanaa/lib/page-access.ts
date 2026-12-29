/** Presentation access only; database policies remain authoritative for private reads and writes. */
export function canBrowsePage(signedIn: boolean, user: { isAdmin?: boolean; role?: string } | null | undefined, section: string) {
  if (!signedIn || !user) return false;
  if (user.isAdmin === true) return true;
  return section === 'seller' && user.role === 'seller';
}

/** UI guard only. Store commands independently verify role, permission and ownership in the database. */
export function canManageStore(signedIn: boolean, user: { isAdmin?: boolean; role?: string } | null | undefined, ownedStores: number[], storeId: number) {
  if (!signedIn || !user || storeId <= 0) return false;
  return user.isAdmin === true || (user.role === 'seller' && ownedStores.includes(storeId));
}