import { useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import EditorTypeTabs from '@/components/shared/EditorTypeTabs';
import FinancialSummaryMetrics from '@/components/shared/FinancialSummaryMetrics';
import { WorkplaceMobileRow, WorkplaceMobileDetails, WorkplaceDetailLine, WorkplaceProgress } from './WorkplaceMobileRows';
import { WorkspaceAddButton, WorkspaceIconButton, ManagementStatus, RegisterHeader, RegisterRow, RegisterInspector, RegisterEmpty } from '@/components/shared/WorkspacePrimitives';
import { format as formatRegisterDate, parseISO as parseRegisterDate } from 'date-fns';
import MobileHeaderActions from '@/components/layout/MobileHeaderActions';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Pencil, Plus, ChevronDown, MoreHorizontal, CheckCircle2, Target } from 'lucide-react';
import { toast } from 'sonner';
import CategoryIcon from '@/components/shared/CategoryIcon';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Select } from '@/components/ui/select';
import { postGoalContribution, invalidateGoalContributionQueries } from '@/lib/goalContributionEffects';
import { todayIsoDate } from '@/lib/goals';
import { savingsGoalsApi, recurringTransactionsApi } from '@/lib/budgetData';
import { getGoalRemaining, getGoalProgress, sortGoalsByPriority, attachGoalFundingProgress, isGoalFundUseTransaction } from '@/lib/goals';
import { useCurrencyFormatter } from '@/hooks/useCurrency';
import { useAccounts, useAllTransactions, useCategories } from '@/hooks/useBudgetData';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/utils';
import { sumPostedGoalTransactionsByGoal, getGoalCompletionDates } from './goalPanelHelpers';

import GoalDialog from './GoalDialog';
import { GoalActionSheet, GoalSection } from './GoalSections';

export default function ManageGoalsPanel({embedded=false,request=null}) {
  const [desktopTab,setDesktopTab] = useState('active');
  const [desktopSelected,setDesktopSelected] = useState(null);
  const queryClient = useQueryClient();
  const navigate=useNavigate();
  const location=useLocation();
  const launchGoalPayment=(goal,type)=>{setWithdrawGoal(null);navigate('/add-transaction',{state:{backgroundLocation:location,returnToOrigin:true,goalFunding:{id:goal.id,accountId:goal.to_account_id,type}}});};
  const formatCurrency = useCurrencyFormatter();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const { data: categories = [] } = useCategories();
  const { data: accounts = [] } = useAccounts();
  const { data: allTransactions = [] } = useAllTransactions();

  const { data: savingsGoals = [] } = useQuery({
    queryKey: ['manage-savings-goals', userId],
    queryFn: () => savingsGoalsApi.list(),
    enabled: Boolean(userId),
  });

  const postedGoalTotals = useMemo(
    () => sumPostedGoalTransactionsByGoal(allTransactions),
    [allTransactions]
  );

  const goalCompletionDates = useMemo(
    () => getGoalCompletionDates(savingsGoals, allTransactions),
    [allTransactions, savingsGoals]
  );


  const normalizedGoals = useMemo(
    () => attachGoalFundingProgress(savingsGoals, allTransactions).map((goal) => {
      const postedTotal = Number(postedGoalTotals[goal.id] || 0);
      const startingAmount = Math.max(
        0,
        Number(goal.starting_amount ?? (Number(goal.current_amount || 0) - postedTotal))
      );

      return {
        ...goal,
        starting_amount: startingAmount,
        posted_occurrence_count: allTransactions.filter((tx) => tx.savings_goal_id === goal.id && !isGoalFundUseTransaction(tx) && Number(tx.amount) > 0).length,
      };
    }),
    [postedGoalTotals, savingsGoals, allTransactions]
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [goalSaveError, setGoalSaveError] = useState('');
  const [actionTarget, setActionTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const deleteLock = useRef(false);

  const groupedGoals = useMemo(() => {
    const sortedGoals = sortGoalsByPriority(normalizedGoals);

    return {
      active: sortedGoals.filter((goal) => !goal.is_archived && getGoalRemaining(goal) > 0),
      completed: sortedGoals.filter((goal) => !goal.is_archived && getGoalRemaining(goal) <= 0),
      archived: sortedGoals.filter((goal) => goal.is_archived),
    };
  }, [normalizedGoals]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['manage-savings-goals', userId] });
    queryClient.invalidateQueries({ queryKey: ['savings-goals'] });
    queryClient.invalidateQueries({ queryKey: ['allocations'] });
    queryClient.invalidateQueries({ queryKey: ['all-allocations'] });
    queryClient.invalidateQueries({ queryKey: ['budget-summary'] });
    queryClient.invalidateQueries({ queryKey: ['plan-data'] });
  };

  const openNew = () => {
    setGoalSaveError('');
    setEditingGoal(null);
    setDialogOpen(true);
  };

  const handledRequest = useRef(null);
  useEffect(()=>{if(!request||handledRequest.current===request)return;if(!request.row){handledRequest.current=request;openNew();}else {const goal=normalizedGoals.find(item=>item.id===request.row.id);if(goal){handledRequest.current=request;setEditingGoal(goal);setDialogOpen(true);}}},[request,normalizedGoals]);
  const handleSave = async (payload) => {
    setGoalSaveError('');
    setSaving(true);

    try {
      if (editingGoal?.id) {
        if (getGoalRemaining(editingGoal) <= 0) {
          await savingsGoalsApi.update(editingGoal.id, { name: payload.name, icon_key: payload.icon_key, color_key: payload.color_key, note: payload.note, category_id: payload.category_id });
          toast.success('Completed goal updated');
        } else {
        const postedTotal = Number(postedGoalTotals[editingGoal.id] || 0);
        const goalPayload = {
          ...payload,
          current_amount: Math.min(
            Number(payload.target_amount),
            Number(payload.starting_amount || 0) + postedTotal
          ),
        };

        await savingsGoalsApi.update(editingGoal.id, goalPayload);
        toast.success('Savings goal updated');
        }
      } else {
        const goalPayload = {
          ...payload,
          current_amount: Number(payload.starting_amount || 0),
        };

        const created = await savingsGoalsApi.create(goalPayload);
        const goal = Array.isArray(created) ? created[0] : created;
        const today = todayIsoDate();
        if (goalPayload.contribution_mode === 'fixed' && goalPayload.next_due_date === today) {
          try {
            if (!goal?.id || goal.next_due_date !== today) throw new Error('First contribution could not be confirmed');
            await postGoalContribution({ goal, date: today });
            toast.success('Savings goal created and first contribution posted');
          } catch (postingError) {
            console.error('First goal contribution not confirmed:', postingError);
            toast.warning('Goal saved. Check Scheduled for the first contribution before posting again.');
          }
          invalidateGoalContributionQueries(queryClient);
        } else {
          toast.success('Savings goal created');
        }
      }

      refresh();
      setDialogOpen(false);
      setEditingGoal(null);
    } catch (error) {
      console.error('Savings goal save failed:', error);
      const details = [error?.message, error?.details, error?.hint].filter(Boolean).join(' · ');
      setGoalSaveError(details || 'Could not save savings goal');
      toast.error(details || 'Could not save savings goal');
    } finally {
      setSaving(false);
    }
  };

  const [linkGoal,setLinkGoal]=useState(null);
  const [linkSearch,setLinkSearch]=useState('');
  const [linkBusy,setLinkBusy]=useState(false);
  const linkLock=useRef(false);
  const openLink=goal=>{setLinkSearch('');setLinkGoal(goal);};
  const linkCandidates=linkGoal?allTransactions.filter(t=>t.account_id===linkGoal.to_account_id&&!t.savings_goal_id&&!t.goal_id&&['expense','transfer'].includes(t.type)&&(t.funded_by_goal_id===linkGoal.id||(!t.funded_by_goal_id&&Number(t.amount)<=Number(linkGoal.current_amount)))&&[t.date,t.note,t.payee_name,t.amount].join(' ').toLowerCase().includes(linkSearch.toLowerCase())).sort((a,b)=>String(b.date).localeCompare(String(a.date))):[];
  const changeFunding=async(t)=>{
    if(linkLock.current||!linkGoal)return;
    linkLock.current=true;setLinkBusy(true);
    try{
      const {error}=await supabase.rpc('cero_link_goal_funding',{p_transaction_id:t.id,p_goal_id:t.funded_by_goal_id===linkGoal.id?null:linkGoal.id});
      if(error)throw error;
      await queryClient.invalidateQueries();
      setLinkGoal(null);
      toast.success('Goal funding updated');
    }catch(error){toast.error(error.message||'Could not update goal funding');}
    finally{linkLock.current=false;setLinkBusy(false);}
  };
  const {data:debtRules=[]}=useQuery({queryKey:['goal-funded-debt-rules',userId],queryFn:()=>recurringTransactionsApi.list(),enabled:Boolean(userId)});
  const [debtGoal,setDebtGoal]=useState(null);
  const [debtRuleId,setDebtRuleId]=useState('');
  const [debtAmount,setDebtAmount]=useState('');
  const [debtBusy,setDebtBusy]=useState(false);
  const debtLock=useRef(false);
  const eligibleDebts=debtRules.filter(r=>r.type==='transfer'&&r.is_active&&!r.is_archived&&accounts.some(a=>a.id===r.to_account_id&&a.category==='liability'&&!a.is_archived));
  const chosenDebt=eligibleDebts.find(r=>r.id===debtRuleId);
  const debtRemaining=r=>r?.total_amount>0?Math.max(0,Number(r.total_amount)-allTransactions.filter(t=>t.recurring_transaction_id===r.id).reduce((n,t)=>n+Number(t.amount||0),0)):Infinity;
  const chooseDebt=id=>{const r=eligibleDebts.find(x=>x.id===id);setDebtRuleId(id);setDebtAmount(r?String(Math.min(Number(r.amount),debtRemaining(r))):'');};
  const openDebt=goal=>{setDebtGoal(goal);setWithdrawGoal(null);setDebtRuleId('');setDebtAmount('');};
  const payDebt=async()=>{
    if(debtLock.current||!chosenDebt||!debtGoal||!/^\\d+(\\.\\d{1,2})?$/.test(debtAmount)||Number(debtAmount)<=0||Number(debtAmount)>Math.min(withdrawable(debtGoal),debtRemaining(chosenDebt)))return;
    debtLock.current=true;setDebtBusy(true);
    try{const {error}=await supabase.rpc('cero_post_goal_funded_debt',{p_goal_id:debtGoal.id,p_recurring_transaction_id:chosenDebt.id,p_amount:Number(debtAmount),p_transaction_date:todayIsoDate(),p_posted_for_date:chosenDebt.next_due_date||todayIsoDate(),p_note:null});if(error)throw error;await queryClient.invalidateQueries();setDebtGoal(null);toast.success('Debt payment recorded');}catch(error){toast.error(error.message||'Could not post debt payment');}finally{debtLock.current=false;setDebtBusy(false);}
  };
  const [withdrawGoal,setWithdrawGoal]=useState(null);
  const [withdrawAmount,setWithdrawAmount]=useState('');
  const [withdrawing,setWithdrawing]=useState(false);
  const withdrawLock=useRef(false);
  const openWithdrawal=goal=>{setWithdrawAmount('');setWithdrawGoal(goal);};
  const withdrawable=goal=>Math.max(0,Math.min(Number(goal?.current_amount||0),Number(accounts.find(a=>a.id===goal?.to_account_id)?.balance||0)));
  const validWithdrawal=Boolean(withdrawGoal)&&/^\d+(\.\d{1,2})?$/.test(withdrawAmount)&&Number(withdrawAmount)>0&&Number(withdrawAmount)<=withdrawable(withdrawGoal);
  const handleWithdrawal=async()=>{
    if(withdrawLock.current||!validWithdrawal)return;
    withdrawLock.current=true;setWithdrawing(true);
    try{
      await savingsGoalsApi.useSavings(withdrawGoal.id,Number(withdrawAmount),todayIsoDate());
      invalidateGoalContributionQueries(queryClient);
      await queryClient.invalidateQueries();
      refresh();setWithdrawGoal(null);
      toast.success('Savings transferred to checking account');
    }catch(error){toast.error(error.message||'Could not transfer savings');}
    finally{withdrawLock.current=false;setWithdrawing(false);}
  };
  const [increaseGoal,setIncreaseGoal]=useState(null);
  const [newTarget,setNewTarget]=useState('');
  const [increasing,setIncreasing]=useState(false);
  const openIncrease=goal=>{setNewTarget('');setIncreaseGoal(goal);};
  const handleIncrease=async()=>{
    if(increasing || !increaseGoal || !Number.isFinite(Number(newTarget)) || Number(newTarget)<=Number(increaseGoal.funded_amount??increaseGoal.current_amount)) return;
    setIncreasing(true);
    try {
      await savingsGoalsApi.increaseTarget(increaseGoal.id,Number(newTarget));
      refresh();setIncreaseGoal(null);setDesktopTab('active');setDesktopSelected(null);
      toast.success('Goal reopened with increased target');
    } catch(error){toast.error(error.message||'Could not increase target');}
    finally{setIncreasing(false);}
  };
  const handleArchive = async (goal) => {
    try {
      await savingsGoalsApi.update(goal.id, {
        is_archived: !goal.is_archived,
        archived_at: goal.is_archived ? null : new Date().toISOString(),
      });
      refresh();
      toast.success(goal.is_archived ? 'Savings goal restored' : 'Savings goal archived');
    } catch (error) {
      console.error('Savings goal archive failed:', error);
      toast.error(error.message || 'Could not update savings goal');
    }
  };

  const handleDelete = async (goal) => {
    if (!goal?.id || deleteLock.current) return;
    deleteLock.current = true;
    setDeleting(true);
    try {
      await savingsGoalsApi.delete(goal.id);
      toast.success('Savings goal deleted');
    } catch (error) {
      console.error('Savings goal delete failed:', error);
      toast.error(error.message || 'Could not delete savings goal. Delete linked transactions first.');
    } finally {
      invalidateGoalContributionQueries(queryClient);
      refresh();
      setDeleteTarget(null);
      setDeleting(false);
      deleteLock.current = false;
    }
  };

  const fundingPercent = getGoalProgress;
  const dateText=value=>value?formatRegisterDate(parseRegisterDate(String(value).slice(0,10)),'d MMM yyyy'):'—';
  const goalMetrics=goal=>getGoalRemaining(goal)<=0?[['Target',formatCurrency(goal.target_amount)],['Contributed',formatCurrency(goal.funded_amount??goal.current_amount)],['Funds used',formatCurrency(goal.funds_used_amount||0)],['Remaining funds',formatCurrency(goal.current_amount)]]:[['Target',formatCurrency(goal.target_amount)],['Contributed',formatCurrency(goal.funded_amount??goal.current_amount)],['Remaining to fund',formatCurrency(getGoalRemaining(goal))]];
  const goalHistory=goal=>{
    const rows=allTransactions.filter(t=>t.funded_by_goal_id===goal.id||t.savings_goal_id===goal.id||t.goal_id===goal.id).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    return <div className="space-y-2">{[false,true].map(used=><details key={String(used)} className="border-t border-border/60 pt-2"><summary className="cursor-pointer text-sm font-medium">{used?'Funds used history':'Contribution history'}</summary><div className="divide-y divide-border/50">{rows.filter(t=>isGoalFundUseTransaction(t)===used).map(t=><div key={t.id} className="flex justify-between gap-2 py-2 text-sm"><div className="min-w-0"><p className="truncate">{t.payee_name||t.note||(used?'Payment':'Contribution')}</p><p className="text-xs text-muted-foreground">{t.date}</p></div><span className="shrink-0 tabular-nums">{formatCurrency(t.amount)}</span></div>)}{!rows.some(t=>isGoalFundUseTransaction(t)===used)&&<p className="py-2 text-xs text-muted-foreground">No recorded transactions.</p>}</div></details>)}</div>;
  };
  const goalInfo=goal=>{
    const complete=getGoalRemaining(goal)<=0;
    const fixed=goal.contribution_mode==='fixed';
    const accountName=id=>accounts.find(a=>a.id===id)?.name;
    return [
      ['Contribution',fixed?'Fixed':'Flexible'],
      ...(accountName(goal.from_account_id)?[['From account',accountName(goal.from_account_id)]]:[]),
      ...(accountName(goal.to_account_id)?[['To account',accountName(goal.to_account_id)]]:[]),
      ...(fixed&&goal.start_date?[['Started on',dateText(goal.start_date)]]:[]),
      ...(fixed&&goal.frequency?[['Frequency',goal.frequency.charAt(0).toUpperCase()+goal.frequency.slice(1)]]:[]),
      ...(goal.target_date?[['Target date',dateText(goal.target_date)]]:[]),
      ...(fixed&&!complete&&goal.next_due_date?[['Next due',dateText(goal.next_due_date)]]:[]),
      ['Contributions',String(goal.posted_occurrence_count||0)],
      ...(complete?[['Withdrawable (maximum)',formatCurrency(withdrawable(goal))]]:[]),
      ...(complete?[['Completed on',dateText(goal.completed_at||goalCompletionDates[goal.id])]]:[]),
      ...(goal.note?[['Note',goal.note]]:[])
    ];
  };
  const groups = groupedGoals;
  const labels = {active:'Active',completed:'Completed',archived:'Archived'};
  const rows = groups[desktopTab];
  const selected = rows.find(row=>row.id===desktopSelected);
  return (
    <div className="space-y-2 lg:space-y-3">
      {!embedded&&<div><MobileHeaderActions onAdd={()=>openNew()} addLabel="Add goal"/>
<div className="cero-tab-toolbar"><EditorTypeTabs options={Object.entries(labels).map(([value,label])=>({value,label}))} value={desktopTab} onChange={key=>{setDesktopTab(key);setDesktopSelected(null)}}/>{desktopTab==='active'&&<WorkspaceAddButton aria-label="Add goal" onClick={()=>openNew()}><Plus className="size-4"/><span>Add</span></WorkspaceAddButton>}</div>
<div className="grid grid-cols-1 workspace:grid-cols-[minmax(0,1fr)_minmax(240px,30%)] pt-1 workspace:pt-3"><div className="overflow-auto workspace:max-h-[65vh]"><div className="workspace:hidden divide-y divide-border/60">{rows.map(row=>{const expanded=desktopSelected===row.id;const remaining=getGoalRemaining(row);const complete=remaining<=0;const date=complete?(row.completed_at||goalCompletionDates[row.id]):row.target_date;return <WorkplaceMobileRow key={row.id} icon={row.icon_key||row.icon} color={row.color_key||row.color} name={row.name} complete={complete} subtitle={complete?<><CheckCircle2 className="size-3"/>{Number(row.current_amount)<=0?'Completed · Funds used':'Completed'}</>:`${fundingPercent(row)}% funded`} amount={formatCurrency(row.funded_amount??row.current_amount)} secondaryAmount={!complete?<>of {formatCurrency(row.target_amount)}</>:null} expanded={expanded} onToggle={()=>setDesktopSelected(current=>current===row.id?null:row.id)}>{!complete&&<div className="mt-1"><WorkplaceProgress label="Funding progress" percent={fundingPercent(row)}/></div>}{expanded&&<WorkplaceMobileDetails title="Goal details" onEdit={()=>{setEditingGoal(row);setDialogOpen(true)}} onMore={()=>setActionTarget(row)} metrics={goalMetrics(row)}><div className="space-y-2 border-t border-border/60 pt-2">{goalInfo(row).map(([label,value])=><WorkplaceDetailLine key={label} label={label}>{value}</WorkplaceDetailLine>)}</div>{goalHistory(row)}{complete&&!row.is_archived&&withdrawable(row)>0&&<Button variant="outline" size="sm" onClick={()=>openWithdrawal(row)}>Use savings</Button>}{complete&&!row.is_archived&&<Button variant="outline" size="sm" onClick={()=>openLink(row)}>Link transaction</Button>}{complete&&!row.is_archived&&<Button variant="outline" size="sm" onClick={()=>openIncrease(row)}>Increase target</Button>}{row.is_archived&&<Button variant="ghost" size="sm" className="text-destructive" onClick={()=>setDeleteTarget(row)}>Delete</Button>}</WorkplaceMobileDetails>}</WorkplaceMobileRow>})}</div><table className="cero-adaptive-register cero-goal-register w-full text-sm !hidden workspace:!table"><RegisterHeader className="sticky top-0 bg-card"><tr><th className="p-3 font-medium text-left">Goal</th><th className="p-3 font-medium text-right">Target</th><th className="p-3 font-medium text-right">Contributed</th><th className="p-3 font-medium text-right">To fund</th></tr></RegisterHeader><tbody>{rows.map(row=><Fragment key={row.id}><RegisterRow onClick={()=>setDesktopSelected(current=>current===row.id?null:row.id)} selected={desktopSelected===row.id} className="cursor-pointer"><td className="p-3"><button type="button" aria-expanded={desktopSelected===row.id} onClick={e=>{e.stopPropagation();setDesktopSelected(current=>current===row.id?null:row.id)}} className="flex items-center gap-2 text-left"><CategoryIcon icon={row.icon_key||row.icon} color={row.color_key||row.color} size="sm"/><span className="min-w-0">{row.name}<span className={cn("flex items-center gap-1 text-xs font-normal",getGoalRemaining(row)<=0?"text-emerald-500":"text-muted-foreground")}>{getGoalRemaining(row)<=0?<><CheckCircle2 className="size-3"/>Fully funded</>:`${fundingPercent(row)}% funded`}</span></span></button></td><td className="p-3 text-right tabular-nums">{formatCurrency(row.target_amount)}</td><td className="p-3 text-right tabular-nums">{formatCurrency(row.funded_amount??row.current_amount)}</td><td className="p-3 text-right tabular-nums"><span className="cero-amount-nowrap">{formatCurrency(getGoalRemaining(row))}<ChevronDown aria-hidden="true" className={cn("cero-register-chevron size-4 shrink-0 text-muted-foreground workspace:hidden",desktopSelected===row.id&&"rotate-180")}/></span></td></RegisterRow>{desktopSelected===row.id&&<tr className="cero-inline-detail-row cero-workplace-inline !hidden"><td colSpan={4}><div className="cero-detail-panel"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Goal details</h3><div className="flex items-center gap-2"><WorkspaceIconButton aria-label="Edit" onClick={()=>(setEditingGoal(row),setDialogOpen(true))}><Pencil className="size-4"/></WorkspaceIconButton><WorkspaceIconButton aria-label="More actions" onClick={()=>setActionTarget(row)}><MoreHorizontal className="size-4"/></WorkspaceIconButton></div></div><div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{desktopTab==="completed"?"Completed on":"Target date"}</span><span>{(desktopTab==="completed"?(row.completed_at||goalCompletionDates[row.id]):row.target_date)?formatRegisterDate(parseRegisterDate(String(desktopTab==="completed"?(row.completed_at||goalCompletionDates[row.id]):row.target_date).slice(0,10)),'d MMM yyyy'):'—'}</span></div></div></td></tr>}</Fragment>)}</tbody></table>{!rows.length&&<div className="flex flex-col items-center gap-2 py-8 text-center"><Target className="size-7 text-muted-foreground" aria-hidden="true"/><p className="text-sm font-medium">{desktopTab==="active"?"No active goals":desktopTab==="completed"?"No completed goals yet":"No archived goals"}</p>{desktopTab==='active'&&<><p className="text-xs text-muted-foreground">Create a goal to start saving.</p><button type="button" className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary" onClick={()=>openNew()}><Plus className="size-4"/>Add goal</button></>}</div>}</div><RegisterInspector className="cero-register-inspector hidden workspace:block border-t border-border px-3 py-3 space-y-4 workspace:border-t-0"><div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">{selected?.name||labels[desktopTab]}</h2>{selected&&<button type="button" className="text-xs text-primary workspace:hidden" onClick={()=>setDesktopSelected(null)}>Close details</button>}</div>{selected?<><div className="space-y-1"><div className="text-xs text-muted-foreground">{fundingPercent(selected)}% funded</div><progress aria-label="Goal funding" className="h-2 w-full accent-primary" max={100} value={fundingPercent(selected)}/></div><FinancialSummaryMetrics items={goalMetrics(selected)}/>{goalInfo(selected).map(([label,value])=><WorkplaceDetailLine key={label} label={label}>{value}</WorkplaceDetailLine>)}{goalHistory(selected)}<div className="flex flex-wrap gap-2 border-t border-border pt-4"><Button variant="outline" size="sm" onClick={()=>(setEditingGoal(selected),setDialogOpen(true))}><Pencil className="mr-1 size-4"/>Edit</Button><Button variant="ghost" size="sm" onClick={()=>setActionTarget(selected)}>More</Button>{getGoalRemaining(selected)<=0&&!selected.is_archived&&withdrawable(selected)>0&&<Button variant="outline" size="sm" onClick={()=>openWithdrawal(selected)}>Use savings</Button>}{getGoalRemaining(selected)<=0&&!selected.is_archived&&<Button variant="outline" size="sm" onClick={()=>openLink(selected)}>Link transaction</Button>}{getGoalRemaining(selected)<=0&&!selected.is_archived&&<Button variant="outline" size="sm" onClick={()=>openIncrease(selected)}>Increase target</Button>}{selected.is_archived&&<Button variant="ghost" size="sm" className="text-destructive" onClick={()=>setDeleteTarget(selected)}>Delete</Button>}</div></>:<p className="text-sm text-muted-foreground">Select an item to view its details.</p>}</RegisterInspector></div></div>}
      <AlertDialog open={Boolean(linkGoal)} onOpenChange={open=>{if(!open&&!linkLock.current)setLinkGoal(null);}}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Link existing transaction</AlertDialogTitle><AlertDialogDescription>Attribute an existing payment to {linkGoal?.name}. Account balances will not change.</AlertDialogDescription></AlertDialogHeader>
          <input aria-label="Search transactions" className="w-full rounded-md border bg-background p-2" placeholder="Search date, payee or amount" value={linkSearch} onChange={e=>setLinkSearch(e.target.value)}/>
          <div className="max-h-[45vh] overflow-y-auto divide-y divide-border">{linkCandidates.map(t=><div key={t.id} className="flex items-center justify-between gap-2 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{t.payee_name||t.note||t.type}</p><p className="text-xs text-muted-foreground">{t.date} · {formatCurrency(t.amount)}</p></div><Button variant="outline" size="sm" disabled={linkBusy} onClick={()=>changeFunding(t)}>{t.funded_by_goal_id===linkGoal.id?'Unlink':'Link'}</Button></div>)}{!linkCandidates.length&&<p className="py-3 text-sm text-muted-foreground">No eligible transactions found.</p>}</div>
          <AlertDialogFooter><AlertDialogCancel disabled={linkBusy}>Close</AlertDialogCancel></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={Boolean(withdrawGoal)} onOpenChange={open=>{if(!open&&!withdrawLock.current)setWithdrawGoal(null);}}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Use savings</AlertDialogTitle><AlertDialogDescription>Choose how to use funds from {withdrawGoal?.name}. Your goal remains completed.</AlertDialogDescription></AlertDialogHeader>
          <p className="text-sm">Maximum available: {formatCurrency(withdrawable(withdrawGoal))}</p>
          <div className="grid gap-2">
            <Button variant="outline" disabled={!withdrawable(withdrawGoal)} onClick={()=>launchGoalPayment(withdrawGoal,'expense')}>Pay an expense</Button>
            <Button variant="outline" disabled={!withdrawable(withdrawGoal)} onClick={()=>launchGoalPayment(withdrawGoal,'transfer')}>Transfer funds</Button>
            <Button variant="outline" disabled={!withdrawable(withdrawGoal)||!eligibleDebts.length} onClick={()=>openDebt(withdrawGoal)}>Pay scheduled debt</Button>
            <Button variant="outline" onClick={()=>{const goal=withdrawGoal;setWithdrawGoal(null);openLink(goal);}}>Link existing transaction</Button>
          </div>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={Boolean(debtGoal)} onOpenChange={open=>{if(!open&&!debtBusy)setDebtGoal(null);}}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Pay scheduled debt</AlertDialogTitle><AlertDialogDescription>Pay an installment using {debtGoal?.name} funds.</AlertDialogDescription></AlertDialogHeader>
          <label className="text-sm">Debt<select className="block w-full rounded-md border bg-background p-2 mt-1" value={debtRuleId} onChange={e=>chooseDebt(e.target.value)} disabled={debtBusy}><option value="">Choose debt</option>{eligibleDebts.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label className="text-sm">Amount<input className="block w-full rounded-md border bg-background p-2 mt-1" inputMode="decimal" value={debtAmount} onChange={e=>setDebtAmount(e.target.value)} disabled={debtBusy||!chosenDebt||(chosenDebt.payment_mode||'fixed')==='fixed'}/></label>
          <p className="text-sm text-muted-foreground">Available: {formatCurrency(withdrawable(debtGoal))}</p>
          <AlertDialogFooter><AlertDialogCancel disabled={debtBusy}>Cancel</AlertDialogCancel><AlertDialogAction disabled={debtBusy||!chosenDebt||!Number.isFinite(Number(debtAmount))||Number(debtAmount)<=0||Number(debtAmount)>Math.min(withdrawable(debtGoal),debtRemaining(chosenDebt))} onClick={e=>{e.preventDefault();payDebt();}}>Post payment</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={Boolean(increaseGoal)} onOpenChange={open=>{if(!open&&!increasing)setIncreaseGoal(null);}}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Increase savings target</AlertDialogTitle><AlertDialogDescription>Existing savings remain unchanged. The goal reopens with flexible contributions.</AlertDialogDescription></AlertDialogHeader>
          <label className="text-sm">New target<input className="block w-full rounded-md border bg-background p-2 mt-1" type="text" inputMode="decimal" value={newTarget} onChange={e=>setNewTarget(e.target.value)} disabled={increasing}/></label>
          <p className="text-sm text-muted-foreground">Already saved: {formatCurrency(increaseGoal?.current_amount||0)}</p>
          <AlertDialogFooter><AlertDialogCancel disabled={increasing}>Cancel</AlertDialogCancel><AlertDialogAction disabled={increasing||!Number.isFinite(Number(newTarget))||Number(newTarget)<=Number(increaseGoal?.funded_amount??increaseGoal?.current_amount??0)} onClick={e=>{e.preventDefault();handleIncrease();}}>{increasing?'Saving…':'Increase target'}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <GoalDialog
        allTransactions={allTransactions}
        formatCurrency={formatCurrency}
        completionDate={editingGoal ? goalCompletionDates[editingGoal.id] : null}
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingGoal(null);
        }}
        editingGoal={editingGoal}
        onSave={handleSave}
        saveError={goalSaveError}
        saving={saving}
        accounts={accounts}
        categories={categories.filter(c=>String(c.type).toLowerCase()==='savings'&&!c.is_group&&!c.is_archived)}
      />

      <GoalActionSheet
        goal={actionTarget}
        open={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        onEdit={(goal) => {
          setEditingGoal(goal);
          setDialogOpen(true);
        }}
        onArchive={handleArchive}
        onDelete={setDeleteTarget}
      />

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && !deleteLock.current && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete savings goal?</AlertDialogTitle>
            <AlertDialogDescription>
              Delete {deleteTarget?.name} and its future schedule. Delete all linked transactions manually first, or archive to preserve history.
              Existing savings that were never transferred will not be moved.
              This cannot be undone. If a reversal fails, the goal remains and completed reversals are retained.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={(event) => { event.preventDefault(); handleDelete(deleteTarget); }}>{deleting ? 'Deleting…' : 'Delete'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
