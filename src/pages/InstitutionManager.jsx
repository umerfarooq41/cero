import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Landmark,Pencil,Trash2,GitMerge,ChevronDown,Wallet,PiggyBank,CreditCard,TrendingUp,Banknote,Building } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter } from '@/components/ui/dialog';
import { ManagementSearch, ManagementAdd, managementRowClass, managementPageClass } from '@/components/shared/ManagementPrimitives';
import { getAccountType } from '@/lib/accountTypes';
import PageHeader from '@/components/layout/PageHeader';
import { useInstitutions,useManageInstitution } from '@/hooks/useInstitutions';
import { useAccounts } from '@/hooks/useBudgetData';
import { toast } from 'sonner';
export default function InstitutionManager(){
 const navigate=useNavigate();
 const {data:rows=[],isPending,isError,refetch}=useInstitutions();
 const {data:accounts=[],isPending:accountsPending,isError:accountsError}=useAccounts(true);
 const manage=useManageInstitution();
 const [search,setSearch]=useState(''),[dialog,setDialog]=useState(null),[value,setValue]=useState(''),[busy,setBusy]=useState(false);
 const open=(action,name='')=>{setDialog({action,name});setValue(action==='rename'?name:'');};
 const [expanded,setExpanded]=useState(null);
 const touch=useRef(null), suppress=useRef(0);
 const linked=name=>accounts.filter(a=>a.institution_name?.trim().toLowerCase()===name.trim().toLowerCase());
 const icons={checking:Landmark,savings:PiggyBank,digital_wallet:Wallet,credit_card:CreditCard,investment:TrendingUp,cash:Banknote,loan:Building,installment:CreditCard};
 const duplicate=dialog?.action!=='delete'&&dialog?.action!=='merge'&&rows.some(r=>r.name.toLowerCase()===value.trim().toLowerCase()&&r.name!==dialog?.name);
 const visible=rows.filter(r=>r.name.toLowerCase().includes(search.trim().toLowerCase()));
 const submit=async()=>{if(!dialog||busy)return;const {action,name}=dialog;setBusy(true);try{await manage(action,action==='add'?value.trim():name,['rename','merge'].includes(action)?value.trim():null);setExpanded(null);setDialog(null);toast.success('Institution updated');}catch(e){toast.error(e.message||'Could not update institution');}finally{setBusy(false);}};
 return <div className="min-h-full"><PageHeader title="Institutions" onBack={()=>navigate('/settings')} action={<ManagementAdd label="Add institution" onClick={()=>open('add')}/>}/><main className={managementPageClass}>
 <ManagementSearch label="Search institutions" value={search} onChange={setSearch}/>
 {isPending||accountsPending?<p className="py-6 text-sm text-muted-foreground">Loading institutions…</p>:isError||accountsError?<div className="space-y-2"><p className="py-6 text-sm text-muted-foreground">Unable to load institutions.</p><Button onClick={()=>refetch()}>Retry</Button></div>:<div>
 {!visible.length&&<p className="py-8 text-center text-sm text-muted-foreground">{rows.length?'No institutions found':'No institutions yet. Add one using the plus button.'}</p>}
 {visible.map(r=>{const items=linked(r.name),active=expanded===r.name;return <section key={r.name}>
 <button type="button" className={managementRowClass+' touch-pan-y'} aria-expanded={active}
 onClick={()=>{if(Date.now()>=suppress.current)setExpanded(active?null:r.name);}}
 onTouchStart={e=>{const t=e.touches[0];touch.current=e.touches.length===1?{x:t.clientX,y:t.clientY,name:r.name}:null;}}
 onTouchCancel={()=>{touch.current=null;}}
 onTouchEnd={e=>{const t=e.changedTouches[0],s=touch.current;touch.current=null;if(!s||!t||s.name!==r.name)return;const dx=t.clientX-s.x,dy=t.clientY-s.y;if(Math.abs(dx)>55&&Math.abs(dx)>1.5*Math.abs(dy)){suppress.current=Date.now()+450;setExpanded(r.name);open(dx>0?'rename':'delete',r.name);}}}>
 <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{r.name}</span><span className="block text-xs text-muted-foreground">{items.length} linked {items.length===1?'account':'accounts'}</span></span><ChevronDown className={'size-4 shrink-0 text-muted-foreground transition-transform '+(active?'rotate-180':'')}/></button>
 {active&&<div className="border-b border-border/60 px-2 pb-3 pt-2">
 <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-medium">Linked accounts</h3><div className="flex items-center gap-1">
 <button type="button" className="grid size-9 place-items-center text-muted-foreground" aria-label={'Rename '+r.name} title="Rename" onClick={()=>open('rename',r.name)}><Pencil size={17}/></button>
 <button type="button" className="grid size-9 place-items-center text-muted-foreground disabled:opacity-40" aria-label={'Merge '+r.name} title="Merge" disabled={rows.length<2} onClick={()=>open('merge',r.name)}><GitMerge size={17}/></button>
 <button type="button" className="grid size-9 place-items-center text-destructive" aria-label={'Remove '+r.name} title="Remove" onClick={()=>open('delete',r.name)}><Trash2 size={17}/></button></div></div>
 {items.length?items.map(a=>{const Icon=icons[a.type]||Wallet;return <div key={a.id} className="flex items-center gap-3 py-2"><Icon size={17} className="shrink-0 text-muted-foreground" style={{color:a.color||undefined}}/><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{a.name}</p><p className="text-xs text-muted-foreground">{getAccountType(a.type,a.category)?.label||a.type}{a.is_archived?' · Archived':''}</p></div></div>;}):<p className="py-2 text-xs text-muted-foreground">No linked accounts.</p>}
 </div>}</section>;})}</div>}
 <Dialog open={!!dialog} onOpenChange={o=>{if(!o&&!busy)setDialog(null);}}><DialogContent className="sm:max-w-md app-desktop-editor" onOpenAutoFocus={e=>e.preventDefault()}><DialogHeader><DialogTitle>{dialog?.action==='delete'?'Remove institution':dialog?.action==='merge'?'Merge institution':dialog?.action==='rename'?'Rename institution':'Add institution'}</DialogTitle><DialogDescription className={dialog?.action==='add'||dialog?.action==='rename'?'sr-only':undefined}>{dialog?.action==='delete'?'Only the institution assignment is removed. Accounts, balances and transactions remain unchanged.':dialog?.action==='merge'?'Linked accounts will use the destination institution.':''}</DialogDescription></DialogHeader>{dialog?.action==='merge'?<div className="flex flex-wrap gap-2">{rows.filter(r=>r.name!==dialog.name).map(r=><Button key={r.name} size="sm" variant={value===r.name?'default':'outline'} onClick={()=>setValue(r.name)}>{r.name}</Button>)}</div>:dialog?.action!=='delete'&&<label className="cero-account-input-row"><Landmark className="size-5 shrink-0 text-muted-foreground"/><span className="min-w-0 flex-1"><span className="block text-sm font-medium">Institution name</span><input maxLength={120} value={value} onChange={e=>setValue(e.target.value)} placeholder="e.g. Al Rajhi Bank" className="cero-account-value-input w-full bg-transparent text-sm outline-none"/></span></label>}{duplicate&&<p className="text-xs text-destructive">An institution with this name already exists. Use Merge instead.</p>}<DialogFooter className="app-dialog-actions"><Button className="hidden lg:inline-flex" variant="outline" disabled={busy} onClick={()=>setDialog(null)}>Cancel</Button><Button variant={dialog?.action==='delete'?'destructive':'default'} disabled={busy||duplicate||(dialog?.action!=='delete'&&!value.trim())} onClick={submit}>{busy?'Saving…':dialog?.action==='add'?'Create institution':dialog?.action==='rename'?'Save changes':'Confirm'}</Button></DialogFooter></DialogContent></Dialog></main></div>;
}
