import {describe,expect,it} from 'vitest';
import {uniqueStores,storeProductCount} from './store-list';
import type {Store} from '@/sanaa/lib/seller-data';
const store=(id:number,dbId:string,name='ROBELLA'):Store&{dbId:string}=>({id,dbId,name,description:'',emirate:'عجمان',area:'',category:'أزياء وإكسسوارات',activity:'',initial:'R',logo:'',cover:'',open:'09:00',close:'18:00',days:[],contact:'',active:true,license:'غير مقدم'});
describe('one directory entry per canonical store',()=>{
 it('does not derive store cards from product count and updates counts after a new product',()=>{const s=store(1,'store-uuid');const products=Array.from({length:6},(_,i)=>({id:i+1,storeId:1}));expect(uniqueStores([s])).toHaveLength(1);expect(storeProductCount(s,products)).toBe(6);products.push({id:7,storeId:1});expect(uniqueStores([s])).toHaveLength(1);expect(storeProductCount(s,products)).toBe(7)});
 it('deduplicates repeated canonical UUIDs but keeps distinct stores with the same name',()=>{const a=store(1,'a'),b=store(2,'b');expect(uniqueStores([a,{...a},b])).toEqual([a,b]);expect(uniqueStores([{...a,dbId:''},{...a,dbId:''}])).toHaveLength(1)});
 it('counts only the store products, deduplicates identities and keeps empty stores valid',()=>{const s=store(1,'a');expect(storeProductCount(s,[{id:1,dbId:'p',storeId:1},{id:1,dbId:'p',storeId:1},{id:2,dbId:'q',storeId:2}])).toBe(1);expect(storeProductCount(s,[])).toBe(0);expect(uniqueStores([s])).toEqual([s])});
});
