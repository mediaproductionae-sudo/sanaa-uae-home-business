import {useRef,useState} from 'react';
import {Trash2} from 'lucide-react';
import {AlertDialog,AlertDialogTrigger,AlertDialogContent,AlertDialogTitle,AlertDialogDescription,AlertDialogCancel} from '@/components/ui/alert-dialog';
import {useLanguage} from '@/sanaa/components/language';
import {deleteOwnCustomerAccount} from './api';
import './style.css';
export function CustomerAccountActions({signOut,accountType='customer'}:{signOut:()=>Promise<void>;accountType?:'customer'|'seller'}){
 const {t,language}=useLanguage();const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false);
 const remove=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await deleteOwnCustomerAccount(accountType)}catch(e){setError((e as Error).message);lock.current=false;setBusy(false);return}
  // The server has confirmed deletion. Local sign-out may fail with an already-revoked token.
  try{await signOut()}catch{}finally{window.location.replace('/')}
 };
 return <div className="customer-account-actions"><button type="button" className="text-button" disabled={busy} onClick={async()=>{await signOut();window.location.assign('/login/')}}>{t('تسجيل الخروج')}</button><AlertDialog open={open} onOpenChange={next=>{if(!busy){setOpen(next);setError('')}}}><AlertDialogTrigger asChild><button type="button" className="text-button customer-account-delete"><Trash2 size={18} aria-hidden="true"/>{t('حذف الحساب')}</button></AlertDialogTrigger><AlertDialogContent dir={language==='ar'?'rtl':'ltr'} className="customer-account-delete-dialog" onEscapeKeyDown={e=>{if(busy)e.preventDefault()}}><AlertDialogTitle>{t('هل أنت متأكد من عملية حذف الحساب؟')}</AlertDialogTitle><AlertDialogDescription>{t(accountType==='seller'?'سيُحذف حساب البائع نهائياً، بما فيه حساب المشتري إن وجد. الحسابات المرتبطة بمتاجر أو ملفات أو سجلات تتطلب مراجعة الدعم قبل الحذف.':'سيُحذف حسابك نهائياً ولن تتمكن من استعادته. قد تمنع الطلبات أو السجلات المرتبطة إتمام الحذف وتحتاج مراجعة الدعم.')}</AlertDialogDescription>{error&&<p role="alert" className="customer-account-delete-error">{t(error)}</p>}<div className="customer-account-delete-buttons"><AlertDialogCancel disabled={busy}>{t('إلغاء')}</AlertDialogCancel><button type="button" className="customer-account-delete-confirm" disabled={busy} onClick={()=>void remove()}>{t(busy?'جارٍ حذف الحساب…':'حذف الحساب نهائياً')}</button></div></AlertDialogContent></AlertDialog></div>;
}
