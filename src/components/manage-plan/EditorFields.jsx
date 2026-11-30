import AmountKeypad from '@/components/shared/AmountKeypad';
import {EditorField} from '@/components/shared/EditorPrimitives';
import {Wallet,Tag,Banknote} from 'lucide-react';
import {useState} from 'react';
import {ChevronDown, Delete} from 'lucide-react';
import AccountChoices from '@/components/shared/AccountChoices';
import CompactChoiceChip from '@/components/shared/CompactChoiceChip';
import {cn} from '@/lib/utils';
export function EditorChoice({value,onChange,items,accounts=false,placeholder='Select',disabled=false,label,icon}){
 const [open,setOpen]=useState(false);
 const selected=items.find(i=>i.id===value);
 return <EditorField icon={icon||(accounts?Wallet:Tag)} label={label} value={selected?.name||placeholder} open={open} disabled={disabled} onToggle={()=>setOpen(v=>!v)}>{accounts?<AccountChoices items={items} value={value} onChoose={id=>{onChange(id);setOpen(false)}}/>:<div className="flex flex-wrap gap-1.5">{items.map(i=><CompactChoiceChip key={i.id} selected={value===i.id} item={i.icon?i:undefined} onClick={()=>{onChange(i.id);setOpen(false)}}>{i.name}</CompactChoiceChip>)}</div>}</EditorField>;
}
export function EditorAmount({value,onChange,disabled,placeholder='0.00',integer=false,label,signed=false,onDone}){
 const [open,setOpen]=useState(false);
 const [fresh,setFresh]=useState(true);
 const press=k=>{let s=String(value??'');if(k==='sign'&&signed){onChange(s.startsWith('-')?s.slice(1):'-'+(s||'0'));setFresh(false);return;}if(k==='back'){onChange(s.slice(0,-1));setFresh(false);return;}if(k==='.'&&(integer||(!fresh&&s.includes('.'))))return;let next=(fresh?'':s)+k;if(next==='.')next='0.';if((signed?/^-?\d*(\.\d{0,2})?$/:/^\d*(\.\d{0,2})?$/).test(next))onChange(next);setFresh(false);};
 return <div className="min-w-0"><div className="cero-account-input-row"><Banknote className="size-5 shrink-0 text-muted-foreground"/><div className="min-w-0 flex-1"><span className="block text-sm font-medium">{label}</span><input type="number" min={signed?undefined:0} step={integer?1:0.01} onBlur={onDone} disabled={disabled} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} style={{fontFamily:"inherit",fontFeatureSettings:"normal",fontVariantNumeric:"normal"}} className="cero-account-value-input hidden w-full bg-transparent text-sm md:block"/><button type="button" disabled={disabled} onClick={()=>{setOpen(v=>!v);setFresh(true)}} aria-expanded={open} style={{fontFamily:"inherit",fontFeatureSettings:"normal",fontVariantNumeric:"normal"}} className="cero-account-field-value flex w-full items-center text-left text-sm md:hidden disabled:opacity-50">{value||placeholder}</button></div></div>{open&&!disabled&&<div className="md:hidden"><AmountKeypad integer={integer} signed={signed} onKey={press} onClear={()=>{onChange('');setFresh(true)}} onDone={()=>{setOpen(false);onDone?.()}}/></div>}</div>;
}
