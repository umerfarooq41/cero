import {EditorField} from '@/components/shared/EditorPrimitives';
import {Wallet,Tag} from 'lucide-react';
import {useState} from 'react';
import {ChevronDown, Delete} from 'lucide-react';
import AccountChoices from '@/components/shared/AccountChoices';
import CompactChoiceChip from '@/components/shared/CompactChoiceChip';
import {cn} from '@/lib/utils';
export function EditorChoice({value,onChange,items,accounts=false,placeholder='Select',disabled=false}){
 const [open,setOpen]=useState(false);
 const selected=items.find(i=>i.id===value);
 return <EditorField icon={accounts?Wallet:Tag} label={undefined} value={selected?.name||placeholder} open={open} disabled={disabled} onToggle={()=>setOpen(v=>!v)}>{accounts?<AccountChoices items={items} value={value} onChoose={id=>{onChange(id);setOpen(false)}}/>:<div className="flex flex-wrap gap-1.5">{items.map(i=><CompactChoiceChip key={i.id} selected={value===i.id} item={i.icon?i:undefined} onClick={()=>{onChange(i.id);setOpen(false)}}>{i.name}</CompactChoiceChip>)}</div>}</EditorField>;
}
export function EditorAmount({value,onChange,disabled,placeholder='0.00',integer=false}){
 const [open,setOpen]=useState(false);
 const [fresh,setFresh]=useState(true);
 const press=k=>{let s=String(value??'');if(k==='delete'){onChange(s.slice(0,-1));setFresh(false);return;}if(k==='.'&&(integer||(!fresh&&s.includes('.'))))return;let next=(fresh?'':s)+k;if(next==='.')next='0.';if(/^\d*(\.\d{0,2})?$/.test(next))onChange(next);setFresh(false);};
 return <div className="min-w-0"><input type="number" min="0" step={integer?1:0.01} disabled={disabled} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} className="hidden h-10 w-full border-b border-border/60 bg-background px-0 text-sm md:block"/><button type="button" disabled={disabled} onClick={()=>{setOpen(v=>!v);setFresh(true)}} aria-expanded={open} className="flex h-10 w-full items-center border-b border-border/60 px-0 text-left text-sm tabular-nums [font-variant-numeric:tabular-nums] [font-feature-settings:normal] md:hidden disabled:opacity-50">{value||placeholder}</button>{open&&!disabled&&<div className="mt-2 grid grid-cols-3 gap-1 md:hidden">{['1','2','3','4','5','6','7','8','9','.','0','delete'].map(k=><button type="button" key={k} disabled={integer&&k==='.'} onClick={()=>press(k)} className="grid h-9 place-items-center rounded-md bg-muted text-sm">{k==='delete'?<Delete size={16}/>:k}</button>)}<button type="button" onClick={()=>setOpen(false)} className="col-span-3 py-2 text-sm font-medium text-primary">Done</button></div>}</div>;
}
