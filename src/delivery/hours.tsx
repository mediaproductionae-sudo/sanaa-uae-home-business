import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/sanaa/components/language';
import { commandDelivery } from './delivery.functions';
import { row, rows, text } from './schema';
import { copy, deliveryError } from './copy';

type Period={start:string;end:string};
type Day={status:'unknown'|'open'|'closed';periods:Period[]};
const dayNames=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
function initialDays(value:unknown):Day[] {
 const days=row(row(value)['days']);
 return dayNames.map((_,i)=>{const periods=rows(days[String(i+1)]).map(p=>({start:text(p['start']),end:text(p['end'])}));return {status:!Array.isArray(days[String(i+1)])?'unknown':periods.length?'open':'closed',periods};});
}
export function HoursEditor({id,kind,hours}:{id:string;kind:'company'|'service';hours:unknown}) {
 const {language}=useLanguage();const c=(key:string)=>copy(key,language);
 const [days,setDays]=useState<Day[]>(()=>initialDays(hours));const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 const receipt=useRef({fingerprint:'',key:''});const command=useServerFn(commandDelivery);const client=useQueryClient();
 const update=(index:number,value:Day)=>setDays(current=>current.map((day,i)=>i===index?value:day));
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy)return;setError('');setSaved(false);
  if(days.some(day=>day.status==='unknown'||day.status==='open'&&day.periods.length===0)){setError(c('hoursRequired'));return;}
  const schedule={timezone:'Asia/Dubai',days:Object.fromEntries(days.map((day,i)=>[String(i+1),day.status==='closed'?[]:day.periods]))};
  const reason=String(new FormData(event.currentTarget).get('reason')??'').trim();const action=kind==='company'?'company_hours':'service_hours';const data={id,hours:schedule};
  const fingerprint=JSON.stringify({action,data,reason});if(receipt.current.fingerprint!==fingerprint)receipt.current={fingerprint,key:crypto.randomUUID()};
  setBusy(true);
  try{await command({data:{key:receipt.current.key,action,data,reason}});await client.invalidateQueries({queryKey:['delivery']});setSaved(true);}
  catch(e){setError(deliveryError(e,language));}finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="delivery-hours"><h3>{c(kind==='company'?'companyHours':'serviceHours')}</h3><p className="delivery-empty">{c('hoursRequired')}</p>{days.map((day,i)=><div className="delivery-hours-day" key={i}><label className="delivery-field">{c(dayNames[i]??'')}<select value={day.status} required onChange={e=>{const status=e.target.value as Day['status'];update(i,{status,periods:status==='open'?(day.periods.length?day.periods:[{start:'',end:''}]):[]});}}><option value="unknown">{c('unknown')}</option><option value="open">{c('open')}</option><option value="closed">{c('closed')}</option></select></label>{day.status==='open'&&<div>{day.periods.map((period,j)=><div className="delivery-hours-period" key={j}><label className="delivery-field">{c('starts')}<input type="time" required value={period.start} onChange={e=>update(i,{...day,periods:day.periods.map((p,n)=>n===j?{...p,start:e.target.value}:p)})}/></label><label className="delivery-field">{c('ends')}<input type="text" inputMode="numeric" pattern="(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)" placeholder="HH:MM" required value={period.end} onChange={e=>update(i,{...day,periods:day.periods.map((p,n)=>n===j?{...p,end:e.target.value}:p)})}/></label><Button type="button" variant="outline" size="icon" title={c('removePeriod')} aria-label={`${c('removePeriod')} — ${c(dayNames[i]??'')} ${j+1}`} onClick={()=>update(i,{...day,periods:day.periods.filter((_,n)=>n!==j)})}><X/></Button></div>)}<Button type="button" variant="outline" disabled={day.periods.length>=4} onClick={()=>update(i,{...day,periods:[...day.periods,{start:'',end:''}]})}><Plus/>{c('addPeriod')}</Button></div>}</div>)}<label className="delivery-field">{c('reason')}<textarea name="reason" required minLength={3} maxLength={1000}/></label><div className="delivery-actions"><Button data-primary disabled={busy}>{busy?c('loading'):c('save')}</Button></div>{error&&<p role="alert" className="delivery-error">{error}</p>}{saved&&<p role="status" className="delivery-success">{c('saved')}</p>}</form>;
}
