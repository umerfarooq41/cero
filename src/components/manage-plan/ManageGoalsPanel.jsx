import { WorkspaceAddButton, WorkspaceIconButton, WorkspaceTab, RegisterHeader, RegisterRow, RegisterInspector, RegisterEmpty } from '@/components/shared/WorkspacePrimitives';
import { format as formatRegisterDate, parseISO as parseRegisterDate } from 'date-fns';
import MobileHeaderActions from '@/components/layout/MobileHeaderActions';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Pencil, Plus, ChevronDown, MoreHorizontal, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import CategoryIcon from '@/components/shared/CategoryIcon';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Select } from '@/components/ui/select';
import { savingsGoalsApi } from '@/lib/budgetData';
import { getGoalRemaining, sortGoalsByPriority } from '@/lib/goals';
import { useCurrencyFormatter } from '@/hooks/useCurrency';
import { useAccounts, useAllTransactions } from '@/hooks/useBudgetData';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/utils';
import { sumPostedGoalTransactionsByGoal, getGoalCompletionDates } from './goalPanelHelpers';

import GoalDialog from './GoalDialog';
import { GoalActionSheet, GoalSection } from './GoalSections';

export default function ManageGoalsPanel({embedded=false,request=null}) {
  const [desktopTab,setDesktopTab] = useState('active');
  const [desktopSelected,setDesktopSelected] = useState(null);
  const queryClient = useQueryClient();
  const formatCurrency = useCurrencyFormatter();
  const { session } = useAuth();
  const userId = session?.user?.id;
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
    () => savingsGoals.map((goal) => {
      const postedTotal = Number(postedGoalTotals[goal.id] || 0);
      const startingAmount = Math.max(
        0,
        Number(goal.starting_amount ?? (Number(goal.current_amount || 0) - postedTotal))
      );

      return {
        ...goal,
        starting_amount: startingAmount,
        posted_occurrence_count: allTransactions.filter((tx) => tx.savings_goal_id === goal.id && Number(tx.amount) > 0).length,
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
      } else {
        const goalPayload = {
          ...payload,
          current_amount: Number(payload.starting_amount || 0),
        };

        await savingsGoalsApi.create(goalPayload);
        toast.success('Savings goal created');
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
    try {
      await savingsGoalsApi.delete(goal.id);
      refresh();
      setDeleteTarget(null);
      toast.success('Savings goal deleted');
    } catch (error) {
      console.error('Savings goal delete failed:', error);
      toast.error(error.message || 'Could not delete savings goal');
    }
  };

  const fundingPercent = goal => Number(goal.target_amount) > 0 ? Math.min(100, Math.max(0, Math.floor(Number(goal.current_amount || 0) / Number(goal.target_amount) * 100))) : 0;
  const groups = groupedGoals;
  const labels = {active:'Active',completed:'Completed',archived:'Archived'};
  const rows = groups[desktopTab];
  const selected = rows.find(row=>row.id===desktopSelected);
  return (
    <div className="space-y-3 lg:space-y-5">
      {!embedded&&<div><MobileHeaderActions onAdd={desktopTab==='active'?()=>openNew():undefined} addLabel="Add goal"/>
<div className="cero-tab-toolbar"><nav className="cero-workplace-tabs flex items-center gap-2 overflow-x-auto whitespace-nowrap border-b border-border workspace:gap-5" aria-label="Goal status">{Object.entries(labels).map(([key,label])=><WorkspaceTab key={key} active={desktopTab===key} onClick={()=>{setDesktopTab(key);setDesktopSelected(null)}}>{label}</WorkspaceTab>)}</nav>{desktopTab==='active'&&<WorkspaceAddButton aria-label="Add goal" onClick={()=>openNew()}><Plus className="size-4"/><span>Add</span></WorkspaceAddButton>}</div>
<div className="grid grid-cols-1 workspace:grid-cols-[minmax(0,1fr)_minmax(240px,30%)] pt-1 workspace:pt-3"><div className="overflow-auto workspace:max-h-[65vh]"><div className="workspace:hidden divide-y divide-border/60">{rows.map(row=>{const expanded=desktopSelected===row.id;const remaining=getGoalRemaining(row);const complete=remaining<=0;const date=complete?(row.completed_at||goalCompletionDates[row.id]):row.target_date;return <div key={row.id} className="py-2"><button type="button" aria-expanded={expanded} onClick={()=>setDesktopSelected(current=>current===row.id?null:row.id)} className="flex w-full min-w-0 items-center gap-2 py-1 text-left"><CategoryIcon icon={row.icon_key||row.icon} color={row.color_key||row.color} size="sm"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{row.name}</span><span className={cn("flex items-center gap-1 text-xs",complete?"text-emerald-500":"text-muted-foreground")}>{complete?<><CheckCircle2 className="size-3"/>Fully funded</>:`${fundingPercent(row)}% funded`}</span></span><span className="shrink-0 text-right tabular-nums"><span className="block text-sm font-medium">{formatCurrency(row.current_amount)}</span>{!complete&&<span className="block text-xs text-muted-foreground">of {formatCurrency(row.target_amount)}</span>}</span><ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform",expanded&&"rotate-180")} /></button>{!complete&&<div className="mt-1 h-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Goal funding" aria-valuemin={0} aria-valuemax={100} aria-valuenow={fundingPercent(row)}><div className="h-full rounded-full bg-primary" style={{width:fundingPercent(row)+"%"}}/></div>}{expanded&&<div className="cero-detail-panel mt-2 space-y-2 rounded-lg p-3"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground">Goal details</span><div className="flex items-center gap-1"><WorkspaceIconButton aria-label="Edit goal" onClick={()=>{setEditingGoal(row);setDialogOpen(true)}}><Pencil className="size-4"/></WorkspaceIconButton><WorkspaceIconButton aria-label="More actions" onClick={()=>setActionTarget(row)}><MoreHorizontal className="size-4"/></WorkspaceIconButton></div></div><div className="grid grid-cols-3 gap-2">{[["Target",row.target_amount],["Saved",row.current_amount],["Remaining",remaining]].map(([label,value])=><div key={label} className="min-w-0 space-y-1"><div className="text-xs text-muted-foreground">{label}</div><div className="break-words text-sm tabular-nums">{formatCurrency(value)}</div></div>)}</div><div className="flex justify-between gap-2 border-t border-border/60 pt-2 text-xs"><span className="text-muted-foreground">{complete?"Completed on":"Target date"}</span><span>{date?formatRegisterDate(parseRegisterDate(String(date).slice(0,10)),"d MMM yyyy"):"—"}</span></div></div>}</div>})}</div><table className="cero-adaptive-register cero-goal-register w-full text-sm !hidden workspace:!table"><RegisterHeader className="sticky top-0 bg-card"><tr><th className="p-3 font-medium text-left">Goal</th><th className="p-3 font-medium text-right">Target</th><th className="p-3 font-medium text-right">Saved</th><th className="p-3 font-medium text-right">Remaining</th></tr></RegisterHeader><tbody>{rows.map(row=><Fragment key={row.id}><RegisterRow onClick={()=>setDesktopSelected(current=>current===row.id?null:row.id)} selected={desktopSelected===row.id} className="cursor-pointer"><td className="p-3"><button type="button" aria-expanded={desktopSelected===row.id} onClick={e=>{e.stopPropagation();setDesktopSelected(current=>current===row.id?null:row.id)}} className="flex items-center gap-2 text-left"><CategoryIcon icon={row.icon_key||row.icon} color={row.color_key||row.color} size="sm"/><span className="min-w-0">{row.name}<span className={cn("flex items-center gap-1 text-xs font-normal",getGoalRemaining(row)<=0?"text-emerald-500":"text-muted-foreground")}>{getGoalRemaining(row)<=0?<><CheckCircle2 className="size-3"/>Fully funded</>:`${fundingPercent(row)}% funded`}</span></span></button></td><td className="p-3 text-right tabular-nums">{formatCurrency(row.target_amount)}</td><td className="p-3 text-right tabular-nums">{formatCurrency(row.current_amount)}</td><td className="p-3 text-right tabular-nums"><span className="cero-amount-nowrap">{formatCurrency(getGoalRemaining(row))}<ChevronDown aria-hidden="true" className={cn("cero-register-chevron size-4 shrink-0 text-muted-foreground workspace:hidden",desktopSelected===row.id&&"rotate-180")}/></span></td></RegisterRow>{desktopSelected===row.id&&<tr className="cero-inline-detail-row cero-workplace-inline !hidden"><td colSpan={4}><div className="cero-detail-panel"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Goal details</h3><div className="flex items-center gap-2"><WorkspaceIconButton aria-label="Edit" onClick={()=>(setEditingGoal(row),setDialogOpen(true))}><Pencil className="size-4"/></WorkspaceIconButton><WorkspaceIconButton aria-label="More actions" onClick={()=>setActionTarget(row)}><MoreHorizontal className="size-4"/></WorkspaceIconButton></div></div><div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{desktopTab==="completed"?"Completed on":"Target date"}</span><span>{(desktopTab==="completed"?(row.completed_at||goalCompletionDates[row.id]):row.target_date)?formatRegisterDate(parseRegisterDate(String(desktopTab==="completed"?(row.completed_at||goalCompletionDates[row.id]):row.target_date).slice(0,10)),'d MMM yyyy'):'—'}</span></div></div></td></tr>}</Fragment>)}</tbody></table>{!rows.length&&<RegisterEmpty>{desktopTab==="active"?"No active goals":desktopTab==="completed"?"No completed goals yet":"No archived goals"}</RegisterEmpty>}</div><RegisterInspector className="cero-register-inspector hidden workspace:block border-t border-border px-3 py-3 space-y-4 workspace:border-t-0"><div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">{selected?.name||labels[desktopTab]}</h2>{selected&&<button type="button" className="text-xs text-primary workspace:hidden" onClick={()=>setDesktopSelected(null)}>Close details</button>}</div>{selected?<><div className="space-y-1"><div className="text-xs text-muted-foreground">{fundingPercent(selected)}% funded</div><progress aria-label="Goal funding" className="h-2 w-full accent-primary" max={100} value={fundingPercent(selected)}/></div>{[['Target',formatCurrency(selected.target_amount)],['Saved',formatCurrency(selected.current_amount)],['Remaining',formatCurrency(getGoalRemaining(selected))],[desktopTab==="completed"?"Completed on":"Target date",(desktopTab==="completed"?(selected.completed_at||goalCompletionDates[selected.id]):selected.target_date)?formatRegisterDate(parseRegisterDate(String(desktopTab==="completed"?(selected.completed_at||goalCompletionDates[selected.id]):selected.target_date).slice(0,10)),'d MMM yyyy'):'—']].map(([label,value])=><div key={label} className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{label}</span><span>{value||'—'}</span></div>)}<div className="flex gap-2 border-t border-border pt-4"><Button variant="outline" size="sm" onClick={()=>(setEditingGoal(selected),setDialogOpen(true))}><Pencil className="mr-1 size-4"/>Edit</Button><Button variant="ghost" size="sm" onClick={()=>setActionTarget(selected)}>More</Button></div></>:<p className="text-sm text-muted-foreground">Select an item to view its details.</p>}</RegisterInspector></div></div>}
      <GoalDialog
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

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete savings goal?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && (Number(deleteTarget.current_amount || 0) > Number(deleteTarget.starting_amount || 0) + 0.005 || allTransactions.some((tx) => tx.savings_goal_id === deleteTarget.id))
                ? 'This goal has contributions and cannot be deleted. Archive it to preserve its history.'
                : 'Delete this empty savings goal? This cannot be undone.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            {deleteTarget && (Number(deleteTarget.current_amount || 0) > Number(deleteTarget.starting_amount || 0) + 0.005 || allTransactions.some((tx) => tx.savings_goal_id === deleteTarget.id))
              ? <AlertDialogAction onClick={() => { handleArchive(deleteTarget); setDeleteTarget(null); }}>Archive Goal</AlertDialogAction>
              : <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => handleDelete(deleteTarget)}>Delete Goal</AlertDialogAction>}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
