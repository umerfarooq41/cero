import { useState } from 'react';
import { Landmark, PiggyBank, Wallet, Banknote, TrendingUp, CreditCard, Building } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { accountMatches, groupAccounts, getAccountType } from '@/lib/accountTypes';

const icons = {checking:Landmark,savings:PiggyBank,cash:Banknote,investment:TrendingUp,loan:Building,credit_card:CreditCard,installment:CreditCard,other_liability:CreditCard};
export default function AccountChoices({items,value,onChoose}) {
  const [query,setQuery]=useState('');
  const groups=groupAccounts(items.filter(a=>accountMatches(a,query)));
  return <div className="space-y-2">
    {items.length>5&&<Input aria-label="Search accounts" placeholder="Search accounts or institutions…" value={query} onChange={e=>setQuery(e.target.value)} className="h-9"/>}
    {groups.map(g=><section key={g.group}>
      <p className="px-1 py-1 text-xs text-muted-foreground">{g.group}</p>
      {g.accounts.map(a=>{const Icon=icons[a.type]||Wallet;return <button key={a.id} type="button" aria-pressed={a.id===value} onClick={()=>onChoose(a.id)} className={cn('flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted',a.id===value&&'bg-primary/10 text-primary')}>
        <Icon size={16} className="shrink-0" style={{color:a.color||undefined}}/><span className="min-w-0 flex-1"><span className="block">{a.name}{a.is_primary&&!a.is_archived?' · Primary':''}</span><span className="block text-xs text-muted-foreground">{[a.institution_name,getAccountType(a.type,a.category)?.label,a.is_archived?'Archived':null].filter(Boolean).join(' · ')}</span></span>
      </button>})}
    </section>)}
    {!groups.length&&<p className="text-xs text-muted-foreground">No matching accounts.</p>}
  </div>;
}
