/** UAE mobile and geographic landline numbers; no automatic international-country guessing. */
export function normalizeUaePhone(value:string):string|null{
 let number=value.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[\s()-]/g,'');
 if(number.startsWith('00971'))number='+'+number.slice(2);
 if(/^0(?:5[024568]\d{7}|[234679]\d{7})$/.test(number))number='+971'+number.slice(1);
 return /^\+971(?:5[024568]\d{7}|[234679]\d{7})$/.test(number)?number:null;
}
export const uaePhoneError='أدخل رقم هاتف إماراتياً صحيحاً، مثل 0501234567 أو +971501234567.';
