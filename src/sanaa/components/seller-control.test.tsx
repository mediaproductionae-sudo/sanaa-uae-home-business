import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import type {ReactNode} from 'react';

const remote=vi.hoisted(()=>({
  stores:[] as Array<Record<string,unknown>>,
  save:vi.fn(async(_input:Record<string,unknown>)=>''),
  archive:vi.fn(async(_id:string)=>''),
}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{
  getSession:async()=>({data:{session:{user:{id:'verified-admin',email:'admin@example.test',user_metadata:{}}}}}),
  onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>{}}}}),
}}}));
vi.mock('@/sanaa/lib/catalog',()=>({
  fetchCatalog:async()=>({stores:remote.stores,products:[]}),
  fetchAccount:async()=>({name:'Administrator',role:'buyer',isAdmin:true}),
  fetchOwnedStoreIds:async()=>[],saveStoreRemote:remote.save,archiveStoreRemote:remote.archive,
  saveProductRemote:vi.fn(),archiveProductRemote:vi.fn(),
}));
vi.mock('@/sanaa/components/language',()=>({useLanguage:()=>({language:'ar',t:(value:unknown)=>value}),ContentText:({item}:{item:{name:string}})=><>{item.name}</>}));
vi.mock('@/sanaa/next-shim',()=>({Link:({href,children,...rest}:{href:string;children:ReactNode})=><a href={href} {...rest}>{children}</a>}));
vi.mock('@/sanaa/components/license-field',()=>({LicenseField:()=>null}));
import {DemoProvider} from './demo-state';
import SellerDashboard from './seller-dashboard';

const first='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const second='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
function open(){return render(<DemoProvider><SellerDashboard section="store"/></DemoProvider>);}
beforeEach(()=>{
  localStorage.clear();
  remote.stores=[first,second].map((dbId,index)=>({id:index+1,dbId,name:`Seller ${index+1}`,description:'Existing description',emirate:'دبي',area:'منطقة',category:'حرف وفنون',activity:'حرف وفنون',open:'09:00',close:'18:00',days:['الأحد'],contact:'+971501234567',logo:'',cover:'',active:true,license:'غير مقدم'}));
  remote.save.mockReset().mockImplementation(async input=>{remote.stores=remote.stores.map(store=>store['dbId']===input['dbId']?{...store,...input}:store);return '';});
  remote.archive.mockReset().mockImplementation(async id=>{remote.stores=remote.stores.filter(store=>store['dbId']!==id);return '';});
  HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  Element.prototype.scrollIntoView=()=>{};
});
afterEach(cleanup);
describe('administrator store controls without seller impersonation',()=>{
  it('saves the selected seller store using its own database id and reads it back after reopening',async()=>{
    open();await screen.findByRole('button',{name:'حفظ المتجر'});
    fireEvent.change(screen.getByRole('combobox',{name:'المتجر الحالي'}),{target:{value:'2'}});
    const name=screen.getByRole('textbox',{name:'اسم المتجر'});
    expect(name).toHaveValue('Seller 2');
    fireEvent.change(name,{target:{value:'Updated second seller'}});
    fireEvent.click(screen.getByRole('button',{name:'حفظ المتجر'}));
    await waitFor(()=>expect(remote.save).toHaveBeenCalledOnce());
    expect(remote.save.mock.calls[0]?.[0]['dbId']).toBe(second);
    expect(remote.stores.find(store=>store['dbId']===first)?.['name']).toBe('Seller 1');
    await waitFor(()=>expect(remote.stores.find(store=>store['dbId']===second)?.['name']).toBe('Updated second seller'));
    await waitFor(()=>expect(screen.getByRole('combobox',{name:'المتجر الحالي'})).toHaveValue('2'));
    cleanup();open();await screen.findByRole('button',{name:'حفظ المتجر'});
    fireEvent.change(screen.getByRole('combobox',{name:'المتجر الحالي'}),{target:{value:'2'}});
    await waitFor(()=>expect(screen.getByRole('textbox',{name:'اسم المتجر'})).toHaveValue('Updated second seller'));
  });
  it('does not remove a store until explicit confirmation and supports cancellation',async()=>{
    open();await screen.findByRole('button',{name:'حذف المتجر'});
    fireEvent.click(screen.getByRole('button',{name:'حذف المتجر'}));
    expect(remote.archive).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'إلغاء'}));
    expect(remote.archive).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('combobox',{name:'المتجر الحالي'}),{target:{value:'2'}});
    fireEvent.click(screen.getByRole('button',{name:'حذف المتجر'}));
    fireEvent.click(screen.getByRole('button',{name:'تأكيد حذف المتجر'}));
    await waitFor(()=>expect(remote.archive).toHaveBeenCalledWith(second));
    await waitFor(()=>expect(screen.getByRole('textbox',{name:'اسم المتجر'})).toHaveValue('Seller 1'));
    expect(remote.stores).toHaveLength(1);
  });
  it('retains the selected store when cloud deletion fails',async()=>{
    remote.archive.mockResolvedValue('تعذّر حذف المتجر. حاول مرة أخرى.');
    open();await screen.findByRole('button',{name:'حذف المتجر'});
    fireEvent.click(screen.getByRole('button',{name:'حذف المتجر'}));
    fireEvent.click(screen.getByRole('button',{name:'تأكيد حذف المتجر'}));
    await waitFor(()=>expect(remote.archive).toHaveBeenCalledWith(first));
    expect(screen.getByRole('textbox',{name:'اسم المتجر'})).toHaveValue('Seller 1');
    expect(remote.stores).toHaveLength(2);
  });
});