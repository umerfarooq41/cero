import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Search, Plus } from 'lucide-react';
import { Input } from '@/components/ui/input';
export function ManagementSearch({value,onChange,label}) {
 return <div className="relative my-3"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input aria-label={label} className="h-10 pl-9" placeholder={label} value={value} onChange={e=>onChange(e.target.value)}/></div>;
}
export function ManagementAdd({label,onClick}) {
 const location=useLocation();
 useEffect(()=>{window.addEventListener('cero:context-add',onClick);return()=>window.removeEventListener('cero:context-add',onClick);},[onClick]);
 useEffect(()=>{if(!location.state?.contextCreate)return;const key='cero:create:'+location.key;if(window[key])return;window[key]=true;onClick();},[location.key,location.state,onClick]);
 return <button type="button" aria-label={label} onClick={onClick} className="hidden size-9 place-items-center text-primary md:grid"><Plus className="size-5"/></button>;
}
export const managementRowClass='flex min-h-12 w-full items-center gap-3 border-b border-border/60 py-2.5 text-left hover:bg-muted/30';
export const managementPageClass='cero-page-content mx-auto w-full max-w-6xl px-4 pb-8 pt-2 lg:px-8';
