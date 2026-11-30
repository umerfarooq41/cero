import { useState } from 'react';
import { Landmark, PiggyBank, Wallet, Banknote, TrendingUp, CreditCard, Building, Star } from 'lucide-react';
import { Input } from '@/components/ui/input';
import CompactChoiceChip from '@/components/shared/CompactChoiceChip';
import { accountMatches, groupAccounts } from '@/lib/accountTypes';

const icons = {checking:Landmark,savings:PiggyBank,cash:Banknote,investment:TrendingUp,loan:Building,credit_card:CreditCard,installment:CreditCard,other_liability:CreditCard};
export default function AccountChoices({items,value,onChoose}) {
  const [query,setQuery]=useState('');
  const groups=groupAccounts(items.filter(a=>accountMatches(a,query)));
  return <div className="space-y-2">
    {items.length>5&&<Input aria-label="Search accounts" placeholder="Search accounts or institutions…" value={query} onChange={e=>setQuery(e.target.value)} className="h-9"/>}
    {groups.map(g=><section key={g.group}>
      <p className="px-1 py-1 text-xs text-muted-foreground">{g.group}</p>
      <div className="flex flex-wrap gap-2">{g.accounts.map(a=>{const Icon=icons[a.type]||Wallet;return <CompactChoiceChip key={a.id} selected={a.id===value} onClick={()=>onChoose(a.id)}>
        <span className="inline-flex flex-wrap items-center gap-1.5"><Icon size={14} className="shrink-0" style={{color:a.color||undefined}}/><span>{a.name}{a.institution_name&&a.institution_name.toLowerCase()!==a.name.toLowerCase()?' · '+a.institution_name:''}{a.is_archived?' · Archived':''}</span>{a.is_primary&&!a.is_archived&&<Star size={12} className="shrink-0 text-primary" aria-label="Primary account"/>}</span>
      </CompactChoiceChip>})}</div>
    </section>)}
    {!groups.length&&<p className="text-xs text-muted-foreground">No matching accounts.</p>}
  </div>;
}
