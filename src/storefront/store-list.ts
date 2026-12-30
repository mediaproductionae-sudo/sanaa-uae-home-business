import type {Store,CatalogProduct} from '@/sanaa/lib/seller-data';
type StoreIdentity=Store&{dbId?:string};
type ProductIdentity=Pick<CatalogProduct,'id'|'storeId'>&{dbId?:string};
/** Identity, never the display name, defines a store. Inputs must already be public/visible. */
export function uniqueStores<T extends StoreIdentity>(stores:readonly T[]):T[]{
 const seen=new Set<string>();return stores.filter(store=>{const key=store.dbId?`uuid:${store.dbId}`:`id:${store.id}`;if(seen.has(key))return false;seen.add(key);return true});
}
export function storeProductCount(store:StoreIdentity,products:readonly ProductIdentity[]):number{
 return new Set(products.filter(product=>product.storeId===store.id).map(product=>product.dbId?`uuid:${product.dbId}`:`id:${product.id}`)).size;
}
