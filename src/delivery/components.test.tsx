// Adapted from GitHub 1d9a87f; verify command payloads, not visual snapshots.
import {beforeEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import type {ReactNode} from 'react';
import {row} from './schema';
const fixture=vi.hoisted(()=>({access:{} as Record<string,unknown>,data:{} as Record<string,unknown>,command:vi.fn(async(_input:unknown)=>({id:'created'}))}));
vi.mock('@/sanaa/components/language',()=>({useLanguage:()=>({language:'ar'})}));
vi.mock('@tanstack/react-router',()=>({useRouteContext:()=>({deliveryActorId:'verified-account'})}));
vi.mock('@tanstack/react-start',()=>({useServerFn:()=>fixture.command}));
vi.mock('./delivery.functions',()=>({commandDelivery:()=>{}}));
vi.mock('./queries',()=>({deliveryQuery:(request:unknown)=>({queryKey:['delivery',request]})}));
vi.mock('@tanstack/react-query',()=>({useQueryClient:()=>({invalidateQueries:async()=>{}}),useQuery:()=>({data:{rows:[]}}),useSuspenseQuery:(options:{queryKey:[string,{view:string}]})=>({data:options.queryKey[1].view==='access'?fixture.access:fixture.data,refetch:async()=>{}})}));
vi.mock('@/sanaa/next-shim',()=>({Link:({href,children}:{href:string;children:ReactNode})=><a href={href}>{children}</a>,useRouter:()=>({push:vi.fn()})}));
import {DeliveryPage} from './components';
beforeEach(()=>{cleanup();fixture.access={platform:false,memberships:[{company_id:'company-a',name:'مؤسسة أ',role:'operations',available:true}]};fixture.data={shipment:{id:'shipment-a',status:'allocated',pickup:{},dropoff:{}},items:[],assignments:[{id:'offer-a',company_id:'company-a',status:'offered'}]};fixture.command.mockClear();HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};});
describe('delivery offer command serialization',()=>{
 for(const [action,label] of [['accept','قبول الشحنة'],['reject','رفض الشحنة']] as const)it(`submits the exact offer id and reason for ${action}`,async()=>{
  const {container}=render(<DeliveryPage view="shipment" id="shipment-a"/>);fireEvent.click(screen.getByRole('button',{name:label}));
  const form=container.querySelector('dialog[open] form');const reason=form?.querySelector('textarea');if(!form||!reason)throw new Error('No offer decision form');
  fireEvent.change(reason,{target:{value:'قرار موثق ضمن المهلة'}});fireEvent.submit(form);await waitFor(()=>expect(fixture.command).toHaveBeenCalledOnce());
  const payload=row(row(fixture.command.mock.calls[0]?.[0])['data']);expect(payload['action']).toBe(action);expect(row(payload['data'])['assignment_id']).toBe('offer-a');expect(payload['reason']).toBe('قرار موثق ضمن المهلة');
 });
 it('serializes company settings without inventing operating hours',async()=>{
  fixture.access={platform:true,memberships:[]};fixture.data={rows:[],total:0};const {container}=render(<DeliveryPage view="companies" platform/>);
  for(const [name,value] of Object.entries({name_ar:'مؤسسة توصيل',approval_status:'approved',capacity_daily:'5',reason:'اعتماد إعداد المؤسسة'})){const input=container.querySelector(`[name="${name}"]`);if(!input)throw new Error('Missing field');fireEvent.change(input,{target:{value}});}
  const form=container.querySelector('form');if(!form)throw new Error('Missing company form');fireEvent.submit(form);await waitFor(()=>expect(fixture.command).toHaveBeenCalledOnce());const payload=row(row(fixture.command.mock.calls[0]?.[0])['data']);expect(payload['action']).toBe('company');expect(row(payload['data'])['capacity_daily']).toBe(5);expect(row(payload['data'])['hours']).toBeUndefined();
 });
});