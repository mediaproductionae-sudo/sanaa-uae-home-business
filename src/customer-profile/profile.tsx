import {useEffect,useRef,useState,type InputHTMLAttributes} from 'react';
import {UserRound} from 'lucide-react';
import {useLanguage} from '@/sanaa/components/language';
import {customerProfileSchema,emptyCustomerProfile,type CustomerProfileDraft,type SavedCustomerProfile} from './schema';
import {loadCustomerProfile,saveCustomerContact} from './api';
import {CustomerAddressBook} from './address-book';
import './profile.css';
export function CustomerAccountProfile({accountId,onSaved}:{accountId:string;onSaved:(name:string)=>void}){
 const {t}=useLanguage();const [draft,setDraft]=useState<CustomerProfileDraft>({...emptyCustomerProfile}),[record,setRecord]=useState<SavedCustomerProfile|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[loadError,setLoadError]=useState(''),[notice,setNotice]=useState(''),[error,setError]=useState(''),[errors,setErrors]=useState<Record<string,string>>({});
 const alive=useRef(true),lock=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 const load=async()=>{setLoading(true);setLoadError('');try{const result=await loadCustomerProfile();if(alive.current){setRecord(result);setDraft(result.draft)}}catch(e){if(alive.current)setLoadError((e as Error).message)}finally{if(alive.current)setLoading(false)}};
 useEffect(()=>{setDraft({...emptyCustomerProfile});setRecord(null);void load()},[accountId]);
 const change=<K extends keyof CustomerProfileDraft>(key:K,value:CustomerProfileDraft[K])=>{setDraft(d=>({...d,[key]:value}));setErrors(e=>({...e,[key]:''}));setNotice('');setError('')};
 const run=async(action:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await action()}catch(e){if(alive.current)setError((e as Error).message)}finally{lock.current=false;if(alive.current)setBusy(false)}};
 const field=(key:Exclude<keyof CustomerProfileDraft,'emirate'>,label:string,required:boolean,props:InputHTMLAttributes<HTMLInputElement>={})=><label htmlFor={'customer-'+key}>{t(label)}{required&&<span className="customer-required"> *</span>}<input {...props} id={'customer-'+key} value={draft[key]} required={required} onChange={e=>change(key,e.target.value)} aria-invalid={!!errors[key]} aria-describedby={errors[key]?'customer-'+key+'-error':undefined}/>{errors[key]&&<small id={'customer-'+key+'-error'} role="alert">{t(errors[key])}</small>}</label>;
 const save=()=>run(async()=>{const parsed=customerProfileSchema.pick({displayName:true,phone:true}).safeParse({displayName:draft.displayName,phone:draft.phone});if(!parsed.success){setErrors(Object.fromEntries(parsed.error.issues.map(i=>[i.path[0],i.message])));setError('راجع معلومات الحساب قبل الحفظ.');return}if(!record?.emailConfirmed)throw new Error('أكّد بريدك الإلكتروني أولاً.');const saved=await saveCustomerContact(parsed.data);if(alive.current){setDraft(d=>({...d,...saved.draft}));setRecord(saved);setErrors({});setNotice('تم حفظ معلومات الحساب.');onSaved(saved.draft.displayName)}});
 return <section className="customer-account" aria-labelledby="customer-account-title">
  <h2 id="customer-account-title"><UserRound size={24} aria-hidden="true"/>{t('حساب مشتري')}</h2>
  {loading&&<p role="status" aria-busy="true">{t('جارٍ تحميل معلومات الحساب…')}</p>}
  {loadError&&<div className="feedback" role="alert"><p>{t(loadError)}</p><button type="button" className="join" disabled={loading} onClick={()=>void load()}>{t('إعادة المحاولة')}</button></div>}
  {error&&<p className="feedback" role="alert">{t(error)}</p>}{notice&&<p className="feedback" role="status">{t(notice)}</p>}
  <form noValidate onSubmit={e=>{e.preventDefault();void save()}}><fieldset className="customer-account-fields" disabled={loading||busy||!!loadError}>
   <fieldset className="customer-account-section"><legend><UserRound size={22} aria-hidden="true"/>{t('معلومات الحساب والتواصل')}</legend><div className="customer-account-grid">
    {field('displayName','الاسم الكامل',true,{autoComplete:'name',minLength:2,maxLength:80})}
    <label>{t('البريد الإلكتروني')}<span className="customer-required"> *</span><input type="email" dir="ltr" value={record?.email||''} readOnly autoComplete="email"/><small className={record?.emailConfirmed?'customer-verified':''}>{t(record?.emailConfirmed?'البريد الإلكتروني مؤكد':'البريد الإلكتروني غير مؤكد')}</small></label>
    <div className="customer-phone">{field('phone','رقم الهاتف المتحرك',true,{type:'tel',autoComplete:'tel',dir:'ltr',maxLength:25,placeholder:'+971 50 123 4567'})}
    </div>
   </div></fieldset>
   <div className="customer-account-save"><button className="primary" type="submit">{t(busy?'جارٍ الحفظ…':'حفظ التغييرات')}</button></div>
  </fieldset></form>
  <CustomerAddressBook key={accountId} accountId={accountId}/>
 </section>;
}
