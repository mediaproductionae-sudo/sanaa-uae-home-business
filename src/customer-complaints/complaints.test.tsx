import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,waitFor} from '@testing-library/react';
import type {ComplaintInput,CustomerComplaint} from './schema';
const api=vi.hoisted(()=>({loadComplaints:vi.fn(),submitComplaint:vi.fn()}));
vi.mock('./api',()=>api);
vi.mock('@/sanaa/components/language',()=>({useLanguage:()=>({t:(v:string)=>v,language:'ar',locale:'ar-AE'})}));
import {CustomerComplaints} from './complaints';
const storeId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const stores=[{id:1,dbId:storeId,active:true,name:'متجر اختبار',description:''}];
const body='وصف شكوى كافٍ للاختبار المعزول';
const saved:CustomerComplaint={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',storeId,storeName:'متجر اختبار',body,status:'new',createdAt:'2026-11-26T00:00:00Z',replies:[]};
beforeEach(()=>{vi.resetAllMocks();api.loadComplaints.mockResolvedValue([]);api.submitComplaint.mockResolvedValue(saved)});
afterEach(cleanup);
async function ready(){
 const view=render(<CustomerComplaints accountId="customer-a" stores={stores}/>);
 await waitFor(()=>expect(view.getByLabelText('المتجر')).toBeEnabled());
 fireEvent.change(view.getByLabelText('المتجر'),{target:{value:storeId}});
 fireEvent.change(view.getByLabelText('نص الشكوى'),{target:{value:body}});
 return view;
}
describe('complaint submission persistence and safe retries',()=>{
 it('prevents duplicate submissions while a request is pending',async()=>{
  let resolve:((value:CustomerComplaint)=>void)|undefined;
  api.submitComplaint.mockImplementation(()=>new Promise<CustomerComplaint>(r=>{resolve=r}));
  const view=await ready();const form=view.getByLabelText('نص الشكوى').closest('form');
  if(!form)throw Error('Complaint form missing');
  fireEvent.submit(form);fireEvent.submit(form);
  expect(api.submitComplaint).toHaveBeenCalledTimes(1);
  resolve?.(saved);
  await waitFor(()=>expect(view.getByLabelText('نص الشكوى')).toHaveValue(''));
 });
 it('retains the same request identity and input after an uncertain failure',async()=>{
  api.submitComplaint.mockRejectedValueOnce(new Error('network failure'));
  const view=await ready();fireEvent.click(view.getByRole('button',{name:'إرسال الشكوى'}));
  await waitFor(()=>expect(view.getByRole('button',{name:'إرسال الشكوى'})).toBeEnabled());
  const first=api.submitComplaint.mock.calls[0]?.[0] as ComplaintInput|undefined;
  if(!first)throw Error('First request missing');
  expect(view.getByLabelText('نص الشكوى')).toHaveValue(body);
  fireEvent.click(view.getByRole('button',{name:'إرسال الشكوى'}));
  await waitFor(()=>expect(api.submitComplaint).toHaveBeenCalledTimes(2));
  expect(api.submitComplaint.mock.calls[1]?.[0]).toEqual(first);
  await waitFor(()=>expect(view.getByLabelText('نص الشكوى')).toHaveValue(''));
 });
 it('reads the saved complaint again after remount rather than relying on local state',async()=>{
  let records:CustomerComplaint[]=[];
  api.loadComplaints.mockImplementation(async()=>records);
  api.submitComplaint.mockImplementation(async()=>{records=[saved];return saved});
  const view=await ready();fireEvent.click(view.getByRole('button',{name:'إرسال الشكوى'}));
  await waitFor(()=>expect(view.getByLabelText('نص الشكوى')).toHaveValue(''));
  view.unmount();
  const reload=render(<CustomerComplaints accountId="customer-a" stores={stores}/>);
  await waitFor(()=>expect(reload.container.querySelector('.complaint-body')?.textContent).toBe(body));
  expect(api.loadComplaints).toHaveBeenCalledTimes(2);
 });
 it('does not submit or invent a saved complaint when the service is unavailable',async()=>{
  api.loadComplaints.mockRejectedValue(new Error('service unavailable'));
  const view=render(<CustomerComplaints accountId="customer-a" stores={stores}/>);
  await waitFor(()=>expect(view.getByLabelText('نص الشكوى')).toBeDisabled());
  const form=view.getByLabelText('نص الشكوى').closest('form');
  if(!form)throw Error('Complaint form missing');
  fireEvent.submit(form);
  expect(api.submitComplaint).not.toHaveBeenCalled();
  expect(view.container.querySelectorAll('.complaint-body')).toHaveLength(0);
 });
});