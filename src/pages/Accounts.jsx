import { WorkspaceTab, RegisterHeader, RegisterRow, RegisterInspector, RegisterEmpty } from '@/components/shared/WorkspacePrimitives';
import { Fragment, useState, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  TrendingUp,
  Building,
  Landmark,
  CreditCard,
  Banknote,
  PiggyBank,
  Wallet,
  ChevronDown,
  Plus,
  Settings,
  WifiOff,
  MoreHorizontal, ChevronLeft, ChevronRight, Star, Pencil, Trash2,
} from 'lucide-react';

import { useQueryClient } from '@tanstack/react-query';
import { accountsApi } from '@/lib/budgetData';
import { invalidateScheduledQueries } from '@/lib/queryInvalidation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import AccountChoices from '@/components/shared/AccountChoices';
import PageHeader from '@/components/layout/PageHeader';
import { useAccounts, useTransactions, useAllTransactions, useCategories, useRecurringTransactions, useSavingsGoals } from '@/hooks/useBudgetData';
import { format, addMonths } from 'date-fns';
import { getTransactionDeltas } from '@/lib/transactionEffects';
import { useCurrencyFormatter } from '@/hooks/useCurrency';
import { cn } from '@/lib/utils';
import { getAccountType, groupAccounts } from '@/lib/accountTypes';
import { usePageEntrance } from '@/hooks/usePageTransition';

const typeIcons = {
  checking: Landmark,
  savings: PiggyBank,
  credit_card: CreditCard,
  cash: Banknote,
  investment: TrendingUp,
  loan: Building,
  other: Wallet,
  digital_wallet: Wallet,
  installment: CreditCard,
  other_asset: Wallet,
  other_liability: CreditCard,
};

function InlineMoney({ children }) {
  return (
    <span className="inline-flex items-center align-middle whitespace-nowrap tabular-nums">
      {children}
    </span>
  );
}

function normalizeType(type = '') {
  return String(type).toLowerCase().replace(/\s+/g, '_');
}

function AccountSummaryCard({ cashAvailable, savingsTotal, debtTotal, formatCurrency }) {
  const items = [
    {
      label: 'Available',
      value: cashAvailable,
      Icon: Banknote,
      tone: 'text-emerald-600 dark:text-emerald-400',
      iconClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Savings',
      value: savingsTotal,
      Icon: PiggyBank,
      tone: 'text-blue-600 dark:text-blue-400',
      iconClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    },
    {
      label: 'Debt',
      value: debtTotal,
      Icon: CreditCard,
      tone: 'text-purple-600 dark:text-purple-400',
      iconClass: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
    },
  ];

  return (
    <section className="grid grid-cols-3 divide-x divide-border/40 overflow-hidden rounded-2xl app-card-surface lg:!rounded-none lg:!border-0 lg:!bg-transparent lg:!shadow-none lg:!backdrop-blur-none lg:py-3">
      {items.map(({ label, value, Icon, tone, iconClass }) => (
        <div key={label} className="flex min-w-0 flex-col items-center justify-center px-1.5 py-2.5 text-center sm:px-3">
          <div className="mb-1.5 flex flex-col items-center gap-1">
            <span
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                iconClass
              )}
            >
              <Icon className="h-4 w-4" />
            </span>

            <span className="text-[11px] font-medium text-muted-foreground sm:text-xs">
              {label}
            </span>
          </div>

          <div className={cn('flex min-w-0 justify-center text-[12px] font-semibold tabular-nums sm:text-base', tone)}>
            <InlineMoney>{formatCurrency(Math.abs(value))}</InlineMoney>
          </div>
        </div>
      ))}
    </section>
  );
}

export default function Accounts() {
  const scope = usePageEntrance();
  const navigate = useNavigate();
  const location = useLocation();
  
  const header = <PageHeader title={<><span className="md:hidden">Accounts</span><span className="hidden md:inline">Accounts</span></>} action={<div className="flex items-center gap-1">
    <button type="button" aria-label="Add account" onClick={() => navigate("/add-account", { state: { backgroundLocation: location } })} className="cero-header-icon md:hidden"><Plus size={22} /></button>
    {!navigator.onLine && <WifiOff className="size-[18px] text-muted-foreground" aria-label="Offline"/>}
    <button type="button" aria-label="Settings" onClick={() => navigate("/settings")} className="grid md:hidden size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted/60"><Settings className="size-[19px]" /></button>
  </div>} />;
  const formatCurrency = useCurrencyFormatter();
  const {
    data: accounts = [],
    isPending: accountsPending,
    isError: accountsError,
    refetch: refetchAccounts,
  } = useAccounts();

  const [tab,setTab]=useState('asset');
  const [selectedId,setSelectedId]=useState(null);
  const [swipe,setSwipe]=useState(null);
  const touch=useRef(null);
  const suppressClick=useRef(0);
  const [deleteId,setDeleteId]=useState(null);
  const [replacementId,setReplacementId]=useState('');
  const [deleting,setDeleting]=useState(false);
  const queryClient=useQueryClient();
  const {data:rules=[],isPending:rulesPending,isError:rulesError}=useRecurringTransactions();
  const {data:goals=[],isPending:goalsPending,isError:goalsError}=useSavingsGoals();
  const editAccount=id=>{setSwipe(null);navigate('/accounts/'+id+'/edit',{state:{backgroundLocation:location}});};
  const requestDelete=id=>{setSwipe(null);setReplacementId('');setDeleteId(id);};
  const toggleAccount=id=>{if(Date.now()<suppressClick.current)return;if(swipe){setSwipe(null);return;}setSelectedId(previous=>previous===id?null:id);};
  const [month,setMonth]=useState(()=>format(new Date(),'yyyy-MM'));
  const {data: allAccounts=[]}=useAccounts(true);
  const {data: monthly=[],isPending: monthlyPending,isError: monthlyError}=useTransactions(month);
  const {data: history=[],isPending: historyPending,isError: historyError}=useAllTransactions();
  const {data: categories=[]}=useCategories();

  if (accountsPending) {
    return (
      <div ref={scope} className="min-h-screen bg-transparent">
        {header}
        <main className="cero-page-content mx-auto flex min-h-[50vh] w-full max-w-7xl items-center justify-center px-4">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" />
        </main>
      </div>
    );
  }

  if (accountsError) {
    return (
      <div ref={scope} className="min-h-screen bg-transparent">
        {header}
        <main className="cero-page-content mx-auto flex min-h-[50vh] w-full max-w-7xl flex-col items-center justify-center gap-3 px-4 text-center">
          <h2 className="text-lg font-semibold">Couldn't load accounts</h2>
          <p className="text-sm text-muted-foreground">Your data has not been changed. Check your connection and try again.</p>
          <button type="button" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" onClick={() => refetchAccounts()}>
            Retry
          </button>
        </main>
      </div>
    );
  }

  const deleteAccount=accounts.find(a=>a.id===deleteId);
  const needsReplacement=!!deleteAccount&&(Math.abs(Number(deleteAccount.balance)||0)>0||rules.some(r=>r.account_id===deleteId||r.to_account_id===deleteId)||goals.some(g=>g.from_account_id===deleteId||g.to_account_id===deleteId));
  const replacementAccounts=accounts.filter(a=>a.id!==deleteId&&a.category===deleteAccount?.category&&!a.is_archived);
  const deleteReady=!rulesPending&&!goalsPending&&!rulesError&&!goalsError;
  const confirmDelete=async()=>{
    if(!deleteAccount||!deleteReady||deleting||(needsReplacement&&!replacementId))return;
    setDeleting(true);
    try{await accountsApi.delete(deleteId,replacementId||null);await invalidateScheduledQueries(queryClient);await queryClient.invalidateQueries({queryKey:['accounts']});setSelectedId(previous=>previous===deleteId?null:previous);setDeleteId(null);toast.success('Account deleted');}
    catch(error){toast.error(error.message||'Could not delete account');}
    finally{setDeleting(false);}
  };
  const assets = accounts.filter((account) => account.category === 'asset');
  const liabilities = accounts.filter(
    (account) => account.category === 'liability'
  );

  const totalAssets = assets.reduce(
    (sum, account) => sum + (Number(account.balance) || 0),
    0
  );

  const totalLiabilities = liabilities.reduce(
    (sum, account) => sum + Math.abs(Number(account.balance) || 0),
    0
  );

  const cashAvailable = assets.reduce((sum, account) => {
    const type = normalizeType(account.type);

    if (type === 'checking' || type === 'cash' || type === 'digital_wallet') {
      return sum + (Number(account.balance) || 0);
    }

    return sum;
  }, 0);

  const savingsTotal = assets.reduce((sum, account) => {
    return normalizeType(account.type) === 'savings'
      ? sum + (Number(account.balance) || 0)
      : sum;
  }, 0);

  const netWorth = totalAssets - totalLiabilities;

  const rows=tab==='archived'?allAccounts.filter(a=>a.is_archived):tab==='asset'?assets:liabilities;
  const groupedRows = groupAccounts(rows);
  const selected=rows.find(a=>a.id===selectedId);
  const activity=new Map();
  for(const tx of monthly){
    const deltas=getTransactionDeltas(tx,allAccounts.length?allAccounts:accounts);
    for(const [id,delta] of Object.entries(deltas)){
      const value=activity.get(id)||{inflow:0,outflow:0};
      if(delta>0)value.inflow+=delta;else value.outflow-=delta;
      activity.set(id,value);
    }
  }
  const money=value=><>{value<0?'−':''}{formatCurrency(Math.abs(value))}</>;
  const recent=selected?history.filter(t=>t.account_id===selected.id||t.to_account_id===selected.id).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,5):[];
    const renderActivityMonth = () => <div className="flex items-center gap-2"><button aria-label="Previous activity month" onClick={()=>setMonth(m=>format(addMonths(new Date(m+'-01T12:00:00'),-1),'yyyy-MM'))}><ChevronLeft size={16}/></button>{format(new Date(month+'-01T12:00:00'),'MMM yyyy')}<button aria-label="Next activity month" onClick={()=>setMonth(m=>format(addMonths(new Date(m+'-01T12:00:00'),1),'yyyy-MM'))}><ChevronRight size={16}/></button></div>;
    const renderDetails = () => <>
            {selected?<><div className="hidden workspace:flex items-center justify-between gap-2"><h2 className="hidden workspace:block text-lg font-semibold">{selected.name}</h2><button type="button" className="hidden" onClick={()=>setSelectedId(null)}>Close details</button>{!selected.is_archived&&<details className="relative hidden workspace:block"><summary aria-label="Account actions" className="cursor-pointer list-none"><MoreHorizontal size={20}/></summary><div className="absolute right-0 z-30 w-40 rounded-md border border-border bg-card p-1 shadow-lg"><button className="block w-full p-2 text-left" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');editAccount(selected.id);}}>Edit account</button><button className="block w-full p-2 text-left text-destructive" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');requestDelete(selected.id);}}>Delete account</button><button className="block w-full p-2 text-left" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');navigate('/transactions?account='+encodeURIComponent(selected.id));}}>View transactions</button></div></details>}</div><div className="hidden workspace:block"><p className="text-sm text-muted-foreground">Current balance</p><p className="text-2xl font-semibold">{money(Number(selected.balance)||0)}</p></div>
            <div className="cero-detail-section space-y-2 workspace:border-t workspace:border-border workspace:pt-3"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Monthly activity</h3>{!selected.is_archived&&<details className="relative workspace:hidden"><summary aria-label="Account actions" className="cursor-pointer list-none"><MoreHorizontal size={20}/></summary><div className="absolute right-0 z-30 w-40 rounded-md border border-border bg-card p-1 shadow-lg"><button className="block w-full p-2 text-left" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');editAccount(selected.id);}}>Edit account</button><button className="block w-full p-2 text-left text-destructive" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');requestDelete(selected.id);}}>Delete account</button><button className="block w-full p-2 text-left" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');navigate('/transactions?account='+encodeURIComponent(selected.id));}}>View transactions</button></div></details>}</div><div className="cero-mobile-activity-month flex justify-center text-xs workspace:hidden">{renderActivityMonth()}</div>{(selected.category==='liability'?[['Borrowed',activity.get(selected.id)?.inflow||0],['Repaid',activity.get(selected.id)?.outflow||0]]:[['Inflow',activity.get(selected.id)?.inflow||0],['Outflow',activity.get(selected.id)?.outflow||0],['Net movement',(activity.get(selected.id)?.inflow||0)-(activity.get(selected.id)?.outflow||0)]]).map(([label,value])=><div key={label} className="flex justify-between gap-2 text-sm"><span className="text-muted-foreground">{label}</span><span>{monthlyPending||monthlyError?'—':money(value)}</span></div>)}{selected.category!=='liability'&&!selected.is_archived&&<div className="flex justify-between gap-2 text-sm workspace:hidden"><span className="text-muted-foreground">Share of assets</span><span>{(totalAssets>0?(Number(selected.balance)||0)/totalAssets*100:0).toFixed(1)}%</span></div>}</div>
            <div className="cero-detail-section space-y-2 border-t border-border pt-2"><h3 className="font-semibold">Recent transactions</h3>{historyPending||historyError?<p className="text-sm text-muted-foreground">{historyError?'Unable to load transactions':'Loading…'}</p>:recent.length?recent.map(tx=>{const delta=getTransactionDeltas(tx,allAccounts.length?allAccounts:accounts)[selected.id]||0;return <div key={tx.id} className="flex items-center justify-between gap-2 text-sm"><div className="min-w-0"><p className="truncate first-letter:uppercase">{tx.type==="transfer" ? [(allAccounts.find(a=>a.id===tx.account_id)?.name||tx.account_name_snapshot||"Account"),(allAccounts.find(a=>a.id===tx.to_account_id)?.name||tx.to_account_name_snapshot||"Account")].join(" → ") : categories.find(c=>c.id===tx.category_id)?.name||tx.category_name_snapshot||tx.type}</p><p className="text-xs text-muted-foreground">{tx.date ? format(new Date(tx.date.slice(0,10)+'T12:00:00'),'d MMM yyyy') : '—'}</p></div><span className={cn('whitespace-nowrap',delta<0?'text-destructive':'text-emerald-500')}>{money(delta)}</span></div>}):<p className="text-sm text-muted-foreground">No transactions yet.</p>}{!selected.is_archived&&<Link className="text-sm text-primary" to={'/transactions?account='+encodeURIComponent(selected.id)}>View full history →</Link>}</div></>:<><h2 className="text-lg font-semibold">Account summary</h2><p className="text-sm text-muted-foreground">Select an account to see its balance and recent transactions.</p></>}
            </>;

  return (
    <div ref={scope} className="min-h-screen bg-transparent">
      {header}

      <main className="cero-page-content mx-auto w-full max-w-7xl px-4 py-3 pb-28 md:pb-8 md:px-6 md:py-5 lg:px-8 lg:py-3 lg:pb-8">
        <div className="cero-account-hero flex flex-wrap items-center justify-between gap-4 py-3">
          <div><p className="text-xs text-muted-foreground">Net worth</p><p className="mt-1 cero-primary-amount">{netWorth < 0 ? '−' : ''}{formatCurrency(Math.abs(netWorth))}</p></div>
          <div className="hidden md:block"><p className="text-xs text-muted-foreground">Total assets</p><p className="mt-1 text-lg font-semibold">{totalAssets < 0 ? '−' : ''}{formatCurrency(Math.abs(totalAssets))}</p></div>
          <div className="hidden md:block"><p className="text-xs text-muted-foreground">Total liabilities</p><p className="mt-1 text-lg font-semibold text-destructive">{formatCurrency(totalLiabilities)}</p></div>
          <button type="button" onClick={() => navigate('/add-account', {state:{backgroundLocation:location}})} className="cero-add-action cero-desktop-only-action"><Plus size={16}/>Add account</button>
        </div>
        <div className="py-2"><div className="flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label="Assets and liabilities proportion">{totalAssets + totalLiabilities > 0 && <><div className="bg-emerald-500" style={{width: `${Math.max(0, Math.min(100,totalAssets/(totalAssets+totalLiabilities)*100))}%`}}/><div className="flex-1 bg-destructive"/></>}</div><div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>Assets {totalAssets + totalLiabilities > 0 ? (totalAssets/(totalAssets+totalLiabilities)*100).toFixed(1) : "0.0"}%</span><span>Liabilities {totalAssets + totalLiabilities > 0 ? (totalLiabilities/(totalAssets+totalLiabilities)*100).toFixed(1) : "0.0"}%</span></div></div>
        <div className="grid grid-cols-3 gap-3 border-b border-border py-3">{[["Available",cashAvailable],["Savings",savingsTotal],["Debt",totalLiabilities]].map(([label,value]) => <div key={label} className="min-w-0 text-center"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-sm md:text-xl font-medium tabular-nums">{value < 0 ? "−" : ""}{formatCurrency(Math.abs(value))}</p></div>)}</div>
        <div>
          <nav aria-label="Account groups" className="cero-workplace-tabs flex flex-wrap items-center gap-2 border-b border-border workspace:gap-5">
            {[['asset','Assets'],['liability','Liabilities'],['archived','Archived']].map(([key,label])=><WorkspaceTab key={key} active={tab===key} onClick={()=>{setTab(key);setSelectedId(null);setSwipe(null)}}>{label}</WorkspaceTab>)}
            </nav><div className="cero-desktop-activity-month hidden workspace:flex justify-end py-1 text-sm">{renderActivityMonth()}</div>
          <div className="grid grid-cols-1 workspace:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] pt-3">
            <div className="overflow-x-auto"><table className={`cero-adaptive-register cero-account-register cero-account-${tab} w-full text-sm`}><RegisterHeader className="bg-muted/30"><tr>{(tab==='asset'?['Account','Type','Inflow','Outflow','Balance','Share']:tab==='liability'?['Account','Type','Borrowed','Repaid','Outstanding']:['Account','Type','Balance']).map((label,i)=><th key={label} className={cn('px-2 py-2 font-medium',i<2?'text-left':'text-right')}>{label}</th>)}</tr></RegisterHeader><tbody>
            {groupedRows.flatMap(({group,accounts: groupRows})=>groupRows.map((account,index)=>{const Icon=typeIcons[account.type]||Wallet;const v=activity.get(account.id)||{inflow:0,outflow:0};const balance=Number(account.balance)||0;const share=totalAssets>0?balance/totalAssets*100:0;return <Fragment key={account.id}>{index===0&&<tr className="cero-account-group-row"><td colSpan={tab==='asset'?6:tab==='liability'?5:3} className="px-2 pt-4 pb-1 text-xs font-medium text-muted-foreground">{group}</td></tr>}<RegisterRow onClick={()=>toggleAccount(account.id)} onTouchStart={event=>{if(account.is_archived||window.innerWidth>=1024||event.touches.length!==1)return;const t=event.touches[0];touch.current={id:account.id,x:t.clientX,y:t.clientY};}} onTouchCancel={()=>{touch.current=null;}} onTouchEnd={event=>{const start=touch.current;touch.current=null;if(!start||start.id!==account.id)return;const t=event.changedTouches[0];if(!t)return;const dx=t.clientX-start.x,dy=t.clientY-start.y;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.5){suppressClick.current=Date.now()+450;setSwipe({id:account.id,action:dx>0?'edit':'delete'});}}} selected={selectedId===account.id} className="cero-account-data-row cursor-pointer"><td className="px-2 py-3"><button aria-expanded={selectedId===account.id} onClick={event=>{event.stopPropagation();toggleAccount(account.id);}} className="flex items-center gap-2 text-left"><Icon size={16} style={{color:account.color||undefined}}/><span className="min-w-0"><span className="block">{account.name}{account.is_primary&&!account.is_archived&&<Star className="ml-1 inline size-3 text-primary" aria-label="Primary account"/>}</span><span className="cero-account-mobile-meta block text-xs text-muted-foreground">{[account.institution_name && account.institution_name.toLowerCase() !== account.name.toLowerCase()?account.institution_name:null,getAccountType(account.type,account.category)?.label||account.type].filter(Boolean).join(" · ")}</span>{account.institution_name && account.institution_name.toLowerCase() !== account.name.toLowerCase() && <span className="cero-account-desktop-institution block text-xs text-muted-foreground">{account.institution_name}</span>}</span></button></td><td className="cero-account-type-cell px-2 py-3 capitalize text-muted-foreground">{getAccountType(account.type,account.category)?.label || account.type}</td>{tab!=='archived'&&<><td className="px-2 py-3 text-right whitespace-nowrap text-emerald-500">{monthlyPending||monthlyError?'—':money(v.inflow)}</td><td className="px-2 py-3 text-right whitespace-nowrap text-destructive">{monthlyPending||monthlyError?'—':money(v.outflow)}</td></>}<td className="px-2 py-3 text-right whitespace-nowrap font-medium"><span className="cero-amount-nowrap">{money(tab==='liability'?Math.abs(balance):balance)}</span><ChevronDown aria-hidden="true" className={cn('cero-account-chevron size-4 text-muted-foreground workspace:hidden',selectedId===account.id&&'rotate-180')}/></td>{tab==='asset'&&<td className="px-2 py-3 text-right"><span>{share.toFixed(1)}%</span><div className="ml-auto mt-1 h-1 w-10 rounded bg-muted"><div className="h-full rounded bg-primary" style={{width:Math.max(0,Math.min(100,share))+'%'}}/></div></td>}</RegisterRow>{swipe?.id===account.id&&<tr className="cero-account-swipe-row workspace:hidden"><td colSpan={tab==='asset'?6:tab==='liability'?5:3}><div className={cn('flex py-1',swipe.action==='edit'?'justify-start':'justify-end')}><button type="button" className={cn('inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium',swipe.action==='edit'?'bg-primary text-primary-foreground':'bg-destructive text-destructive-foreground')} onClick={()=>swipe.action==='edit'?editAccount(account.id):requestDelete(account.id)}>{swipe.action==='edit'?<><Pencil size={16}/>Edit</>:<><Trash2 size={16}/>Delete</>}</button></div></td></tr>}{selectedId===account.id&&<tr className="cero-inline-detail-row workspace:hidden"><td colSpan={tab==='asset'?6:tab==='liability'?5:3}><div className="cero-detail-panel">{renderDetails()}</div></td></tr>}</Fragment>}))}
            </tbody></table>{!rows.length&&<RegisterEmpty className="p-6">No accounts in this section.</RegisterEmpty>}{monthlyError&&<p className="p-2 text-sm text-destructive">Monthly activity could not be loaded.</p>}</div>
            <RegisterInspector className="hidden workspace:block cero-detail-panel">{renderDetails()}</RegisterInspector>
          </div>
        </div>

      </main>
      <Dialog open={!!deleteAccount} onOpenChange={open=>{if(!open&&!deleting)setDeleteId(null);}}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Delete {deleteAccount?.name}?</DialogTitle><DialogDescription>{!deleteReady?'Checking linked recurring payments and goals…':needsReplacement?'This account has a balance or linked future activity. Select a replacement account of the same classification.':'Historical transactions will be preserved by the account deletion process.'}</DialogDescription></DialogHeader>
          {deleteReady&&needsReplacement&&<div className="max-h-56 overflow-y-auto"><AccountChoices items={replacementAccounts} value={replacementId} onChoose={setReplacementId}/><p className="mt-2 text-xs text-muted-foreground">Remaining balance and linked future activity will move to the replacement where permitted. Historical transactions are not reassigned.</p></div>}
          {(rulesError||goalsError)&&<p className="text-sm text-destructive">Could not verify linked activity. Refresh before deleting.</p>}
          <DialogFooter><Button variant="outline" disabled={deleting} onClick={()=>setDeleteId(null)}>Cancel</Button><Button variant="destructive" disabled={deleting||!deleteReady||(needsReplacement&&!replacementId)} onClick={confirmDelete}>{deleting?'Deleting…':'Delete account'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
