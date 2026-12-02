import AmountKeypad from '@/components/shared/AmountKeypad';
import { Link } from 'react-router-dom';
import AllocationStatus from '@/components/shared/AllocationStatus';
import FinancialSummaryMetrics from '@/components/shared/FinancialSummaryMetrics';
import { WorkspaceAddButton, WorkspaceTab, RegisterHeader, RegisterRow, RegisterInspector } from '@/components/shared/WorkspacePrimitives';
import MobileHeaderActions from '@/components/layout/MobileHeaderActions';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { format, subMonths } from 'date-fns';
import { ChevronDown, Copy, Save, LockKeyhole, Plus, Pencil, X, CheckCircle2, Repeat, Target, ChevronRight } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import ManageCategoriesPanel from './ManageCategoriesPanel';
import ManageGoalsPanel from './ManageGoalsPanel';
import ManageRecurringPanel from './ManageRecurringPanel';
import CategoryIcon from '@/components/shared/CategoryIcon';
import MonthSelector from '@/components/shared/MonthSelector';
import LeftToAllocateBanner from '@/components/plan/LeftToAllocateBanner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { budgetPlansApi } from '@/lib/budgetData';
import { supabase } from '@/lib/supabase';
import { sumRecurringPostedByRule } from '@/components/transactions/scheduledUtils';
import {
  useAllocations,
  useCategories,
  useRecurringTransactions,
  useSavingsGoals,
  useAllTransactions,
} from '@/hooks/useBudgetData';
import { useCurrencyFormatter } from '@/hooks/useCurrency';
import {
  attachGoalFundingProgress,
  getGoalPlannedAmountForMonth,
  isGoalPlannedForMonth,
} from '@/lib/goals';
import {
  buildPlanTotals,
  getTrackedForCategory,
  getTrackedForSource,
  calculateLeftToAllocateFromTotals,
  getAssignablePlannedDebt,
  getFundedDebtPaymentTotal,
} from '@/lib/planData';
import { cn } from '@/lib/utils';

import PlanAmountRow from './PlanAmountRow';
import { normalizeType, getCategoryType, getRuleCategoryId, isLeafCategory, isRuleActive, getRecurringPlanDescription, getGoalPlanDescription, getAllocationRowKey, getRecurringAmountForMonth, getGoalAmountForMonth, isProtectedPlanRow } from './monthlyPlanHelpers';

const EMPTY_ROWS = [];

const sectionConfig = {
  income: {
    title: 'Income',
    text: 'text-green-700 dark:text-green-400',
    badge:
      'bg-green-500/10 text-green-700 ring-green-500/15 dark:text-green-400',
  },
  expense: {
    title: 'Expenses',
    text: 'text-red-700 dark:text-red-400',
    badge: 'bg-red-500/10 text-red-700 ring-red-500/15 dark:text-red-400',
  },
  savings: {
    title: 'Savings',
    text: 'text-blue-700 dark:text-blue-400',
    badge: 'bg-blue-500/10 text-blue-700 ring-blue-500/15 dark:text-blue-400',
  },
  debt: {
    title: 'Debt',
    text: 'text-purple-700 dark:text-purple-400',
    badge:
      'bg-purple-500/10 text-purple-700 ring-purple-500/15 dark:text-purple-400',
  },
};

export default function MonthlyPlanPanel({ currentMonth, onMonthChange, unified = false, draftRef, sharedSaving, onSavingChange, transactions = EMPTY_ROWS, goalContributions = EMPTY_ROWS }) {
  const queryClient = useQueryClient();
  const formatCurrency = useCurrencyFormatter();

  const categoriesQuery = useCategories();
  const allocationsQuery = useAllocations(currentMonth);
  const recurringQuery = useRecurringTransactions();
  const goalsQuery = useSavingsGoals();
  const transactionsQuery = useAllTransactions();
  const categories = categoriesQuery.data || EMPTY_ROWS;
  const allocations = allocationsQuery.data || EMPTY_ROWS;
  const recurringTransactions = recurringQuery.data || EMPTY_ROWS;
  const savingsGoals = goalsQuery.data || EMPTY_ROWS;
  const allTransactions = transactionsQuery.data || EMPTY_ROWS;
  const debtPaidByRule=useMemo(()=>sumRecurringPostedByRule(allTransactions),[allTransactions]);

  const prevMonth = format(
    subMonths(new Date(`${currentMonth}-01T00:00:00`), 1),
    'yyyy-MM'
  );
  const prevAllocationsQuery = useAllocations(prevMonth);
  const prevAllocations = prevAllocationsQuery.data || EMPTY_ROWS;
  const isPlanLoading =
    categoriesQuery.isLoading ||
    allocationsQuery.isLoading ||
    recurringQuery.isLoading ||
    goalsQuery.isLoading ||
    transactionsQuery.isLoading ||
    prevAllocationsQuery.isLoading;

  const currentMonthTransactions = useMemo(() => {
    return allTransactions.filter((transaction) =>
      String(transaction?.date || '').startsWith(currentMonth)
    );
  }, [allTransactions, currentMonth]);

  const [values, setValues] = useState({});
  const localDraft = useRef({});
  const draft = draftRef || localDraft;
  const [activeType, setActiveType] = useState('expense');
  const [selectedKey, setSelectedKey] = useState(null);
  const [labelEdit, setLabelEdit] = useState(null);
  const [flexibleDraft,setFlexibleDraft]=useState(null);
  const [labelSaving, setLabelSaving] = useState(false);
  const [labelError,setLabelError]=useState('');
  useEffect(()=>{setLabelEdit(null);setLabelError('');setFlexibleDraft(null);},[selectedKey,currentMonth]);
  const saveAllocationLabel = async (categoryId, label) => {
    if(labelSaving) return;
    if(!categoryId){setLabelError('No category selected.');return;}
    if(!navigator.onLine){setLabelError('Connect to the internet to save this name.');return;}
    setLabelError('');
    setLabelSaving(true);
    try {
      const {data,error}=await supabase.rpc('cero_set_allocation_label',{p_category_id:categoryId,p_label:label.trim()||null});
      if(error) throw error;
      const expected=label.trim()||null;
      const {data:verified,error:readError}=await supabase.from('categories').select('allocation_label').eq('id',categoryId).single();
      if(readError)throw readError;
      if((verified?.allocation_label??null)!==expected)throw new Error('The saved name could not be verified. Please retry.');
      queryClient.setQueriesData({queryKey:['categories']},old=>Array.isArray(old)?old.map(c=>c.id===categoryId?{...c,allocation_label:verified.allocation_label}:c):old);
      setLabelEdit(null);
      await queryClient.invalidateQueries({queryKey:['categories']});
      toast.success('Allocation label saved');
    } catch(error) {
      const message=['PGRST202','PGRST204','42703','42883'].includes(error.code)?'Allocation labels require migration 20261129_010_allocation_labels.sql in Supabase.':error.message||'Could not save allocation label';
      setLabelError(message);toast.error(message);
    } finally {setLabelSaving(false);}
  };
  const [foldedGroups, setFoldedGroups] = useState(()=>{try{return JSON.parse(localStorage.getItem('cero.plan.foldedGroups')||'{}')||{};}catch{return {};}});
  useEffect(()=>{try{localStorage.setItem('cero.plan.foldedGroups',JSON.stringify(foldedGroups));}catch{/* Storage may be unavailable in private browsing. */}},[foldedGroups]);
  const [keypad, setKeypad] = useState(null);
  const editingKey = keypad?.key;
  useEffect(() => {
    if (!editingKey) return;
    const frame = requestAnimationFrame(() => {
      const row = document.querySelector('[data-plan-editing="true"]');
      if (row) row.scrollIntoView({block:'nearest',behavior:'instant'});
    });
    const escape = event => { if (event.key === 'Escape') setKeypad(null); };
    window.addEventListener('keydown',escape);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('keydown',escape); };
  }, [editingKey]);
  const [hideZero, setHideZero] = useState(false);
  const [editorRequest, setEditorRequest] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [localSaving, setLocalSaving] = useState(false);
  const saving = sharedSaving ?? localSaving;
  const setSaving = onSavingChange || setLocalSaving;
  const [collapsedSections, setCollapsedSections] = useState({});

  const leafCategoryIds = useMemo(() => {
    return new Set(
      categories
        .filter((category) => isLeafCategory(category, categories))
        .map((category) => category.id)
    );
  }, [categories]);

  const goalsWithFunding = useMemo(
    () => attachGoalFundingProgress(savingsGoals, allTransactions),
    [allTransactions, savingsGoals]
  );

  const allocationByRowKey = useMemo(() => {
    const result = {};

    allocations.forEach((allocation) => {
      const key = getAllocationRowKey(allocation);
      if (key) result[key] = allocation;
    });

    return result;
  }, [allocations]);

  const prevAllocationByRowKey = useMemo(() => {
    const result = {};

    prevAllocations.forEach((allocation) => {
      const key = getAllocationRowKey(allocation);
      if (key) result[key] = allocation;
    });

    return result;
  }, [prevAllocations]);

  const rowsByType = useMemo(() => {
    const result = {
      income: [],
      expense: [],
      savings: [],
      debt: [],
    };

    const standaloneRecurring = [];

    recurringTransactions
      .filter((rule) => {
        if (isRuleActive(rule)) return true;
        return Number(getRecurringAmountForMonth(rule, currentMonth, allTransactions) || 0) > 0;
      })
      .forEach((rule) => {
        const ruleCategoryId = getRuleCategoryId(rule);
        const category = categories.find((item) => item.id === ruleCategoryId);
        const ruleType =
          getCategoryType(category, categories) || normalizeType(rule.type);
        const scheduledAmount = getRecurringAmountForMonth(rule, currentMonth, allTransactions);
        const isGenerated = scheduledAmount !== null;
        const amount = isGenerated ? Number(scheduledAmount || 0) : Number(rule.amount || 0);

        standaloneRecurring.push({
          key: `recurring:${rule.id}`,
          id: rule.id,
          name: rule.name,
          type: ruleType,
          icon: rule.icon || 'receipt',
          color: rule.color || '#f59e0b',
          sourceType: 'recurring',
          sourceId: rule.id,
          categoryId: ruleCategoryId || null,
          suggestedAmount: amount,
          isGenerated,
          description: getRecurringPlanDescription(rule),
          completedDebt: normalizeType(rule.type)==='debt' && (!!rule.completed_at || (Number(rule.total_amount||0)>0 && Number(debtPaidByRule[rule.id]||0)>=Number(rule.total_amount)-0.005)),
        });
      });

    const parentsByType = {
      income: categories.filter(
        (category) =>
          getCategoryType(category, categories) === 'income' &&
          !category.parent_id
      ),
      expense: categories.filter(
        (category) =>
          getCategoryType(category, categories) === 'expense' &&
          !category.parent_id
      ),
      savings: categories.filter(
        (category) =>
          getCategoryType(category, categories) === 'savings' &&
          !category.parent_id
      ),
      debt: categories.filter(
        (category) =>
          getCategoryType(category, categories) === 'debt' &&
          !category.parent_id
      ),
    };

    Object.entries(parentsByType).forEach(([type, parents]) => {
      parents.forEach((parent) => {
        const subs = categories.filter(
          (category) => category.parent_id === parent.id
        );

        if (parent.is_group || subs.length > 0) {
          const childRows = subs.map((sub) => {
            return {
              key: `category:${sub.id}`,
              id: sub.id,
              categoryId: sub.id,
              name: sub.name,
              type,
              icon: sub.icon || parent.icon,
              color: sub.color || parent.color,
              isSubcategory: true,
              parentColor: parent.color,
              sourceType: 'category',
              isGenerated: false,
              suggestedAmount: 0,
              description: '',
            };
          });

          result[type].push({
            key: `section:${parent.id}`,
            id: parent.id,
            name: parent.name,
            type,
            icon: parent.icon,
            color: parent.color,
            isSectionHeader: true,
            children: childRows,
            isGroup: Boolean(parent.is_group),
          });

          result[type].push(...childRows);
          return;
        }

        result[type].push({
          key: `category:${parent.id}`,
          id: parent.id,
          categoryId: parent.id,
          name: parent.name,
          type,
          icon: parent.icon,
          color: parent.color,
          sourceType: 'category',
          isGenerated: false,
          suggestedAmount: 0,
          description: '',
        });
      });
    });

    standaloneRecurring.forEach((row) => {
      result[row.type]?.push(row);
    });

    goalsWithFunding
      .filter((goal) => !goal.is_archived && isGoalPlannedForMonth(goal, currentMonth))
      .forEach((goal) => {
        const fixedScheduled = getGoalAmountForMonth(goal, currentMonth);
        const isGenerated = fixedScheduled !== null;
        const monthlyRequired = isGenerated
          ? fixedScheduled
          : getGoalPlannedAmountForMonth(goal, currentMonth);

        if (monthlyRequired === null || Number(monthlyRequired || 0) <= 0) {
          return;
        }

        result.savings.push({
          key: `goal:${goal.id}`,
          id: goal.id,
          name: goal.name,
          type: 'savings',
          icon: goal.icon_key || 'target',
          color: goal.color_key || '#276FE4',
          sourceType: 'goal',
          sourceId: goal.id,
          categoryId: goal.category_id || null,
          suggestedAmount: Number(monthlyRequired || 0),
          isGenerated,
          description: getGoalPlanDescription(goal),
        });
      });

    return result;
  }, [allTransactions, categories, currentMonth, goalsWithFunding, leafCategoryIds, recurringTransactions, debtPaidByRule]);

  const allRows = useMemo(() => {
    return Object.values(rowsByType)
      .flat()
      .filter((row) => !row.isSectionHeader);
  }, [rowsByType]);

  useEffect(() => {
    const initial = {};

    allRows.forEach((row) => {
      const allocation = allocationByRowKey[row.key];

      initial[row.key] = isProtectedPlanRow(row) || row.isGenerated
        ? Number(row.suggestedAmount || 0)
        : allocation
          ? Number(allocation.planned_amount || 0)
          : Number(row.suggestedAmount || 0);
    });

    setValues(unified ? { ...initial, ...draft.current } : initial);
  }, [allocationByRowKey, allRows, unified, draft]);

  const sumType = (type) => {
    return rowsByType[type]
      .filter((row) => !row.isSectionHeader)
      .reduce((sum, row) => sum + Number(values[row.key] || 0), 0);
  };

  const totals = useMemo(() => {
    const totalIncome = sumType('income');
    const totalExpenses = sumType('expense');
    const totalSavings = sumType('savings');
    const totalDebt = sumType('debt');
    const fundedDebtPayments = getFundedDebtPaymentTotal(currentMonthTransactions);
    const assignableDebt = getAssignablePlannedDebt(totalDebt, fundedDebtPayments);

    return {
      totalIncome,
      totalExpenses,
      totalSavings,
      totalDebt,
      fundedDebtPayments,
      assignableDebt,
      leftToAllocate: calculateLeftToAllocateFromTotals({
        totalIncome,
        totalExpenses,
        totalSavings,
        totalDebt,
        fundedDebtPayments,
      }),
    };
  }, [currentMonthTransactions, rowsByType, values]);

  const getHint = (row) => {
    if (row.isGenerated) return 0;
    return Number(prevAllocationByRowKey[row.key]?.planned_amount || 0);
  };

  const setValue = (rowKey, amount) => {
    if (unified) { draft.current[rowKey] = Number(amount || 0); setDirty(true); }
    setValues((current) => ({
      ...current,
      [rowKey]: Number(amount || 0),
    }));
  };

  const copyFromPreviousMonth = () => {
    const nextValues = { ...values };

    allRows.forEach((row) => {
      if (isProtectedPlanRow(row) || row.isGenerated) return;
      const previousValue = prevAllocationByRowKey[row.key]?.planned_amount;

      if (previousValue !== undefined && previousValue !== null) {
        nextValues[row.key] = Number(previousValue || 0);
      }
    });

    if (unified) { allRows.filter(row => !isProtectedPlanRow(row) && !row.isGenerated).forEach(row => { draft.current[row.key] = nextValues[row.key]; }); setDirty(true); }
    setValues(nextValues);
    toast.success('Copied from previous month');
  };

  const handleSave = async () => {
    if (saving || isPlanLoading || !navigator.onLine) return;
    setSaving(true);

    try {
      await Promise.all(
        allRows
          // Recurring rules and goals are managed in their own tabs.
          // Only manual category allocations may be saved here.
          .filter((row) => !isProtectedPlanRow(row) && !row.isGenerated)
          .map((row) => {
            const sourceType = row.sourceType || 'category';
            const sourceId = row.sourceId || row.categoryId || row.id;

            // Always use the natural-key upsert. A cached allocation ID can be
            // stale after copying/changing months; relying on it for UPDATE can
            // leave the copied plan unsaved. The database conflict key keeps
            // this operation idempotent for an existing month/category row.
            return budgetPlansApi.upsert({
              category_id: row.categoryId || null,
              month: currentMonth,
              planned_amount: Number(values[row.key] || 0),
              source_type: sourceType,
              source_id: sourceId,
              budget_type: row.type,
              label: row.name,
              icon: row.icon,
              color: row.color,
            });
          })
      );

      if (unified) { draft.current = {}; setDirty(false); }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['allocations'] }),
        queryClient.invalidateQueries({ queryKey: ['all-allocations'] }),
        queryClient.invalidateQueries({ queryKey: ['budget-summary'] }),
      ]);
      toast.success('Monthly plan saved');
    } catch (error) {
      console.error('Monthly plan save failed:', error);
      toast.error(error.message || 'Could not save monthly plan');
    } finally {
      setSaving(false);
    }
  };

  // Group only the unified Plan presentation. Persist and calculate each original
  // allocation/source independently; the category is a view, not a new allocation.
  const groupedRules = new Map();
  const groupedKeys = new Set();
  if (unified) {
    const rows = rowsByType[activeType];
    const categoryKeys = new Set(rows.filter(row=>row.sourceType==='category').map(row=>row.categoryId));
    rows.filter(row=>['recurring','goal'].includes(row.sourceType) && row.categoryId && categoryKeys.has(row.categoryId)).forEach(row=>{
      const list=groupedRules.get(row.categoryId)||[];
      list.push(row);
      groupedRules.set(row.categoryId,list);
      groupedKeys.add(row.key);
    });
  }
  const rulesFor = row => row?.sourceType==='category' ? groupedRules.get(row.categoryId)||EMPTY_ROWS : EMPTY_ROWS;
  const fixedFor = row => rulesFor(row).reduce((sum,rule)=>sum+Number(values[rule.key]||0),0);
  const rawTrackedFor = row => row.isSectionHeader ? row.children.reduce((sum, child) => sum + rawTrackedFor(child), 0) : row.sourceType === 'category' ? getTrackedForCategory({transactions, categoryId:row.categoryId}) : getTrackedForSource({transactions,goalContributions,sourceType:row.sourceType,sourceId:row.sourceId,categoryId:row.categoryId,currentMonth,recurringRule:recurringTransactions.find(rule=>rule.id===row.sourceId)});
  const trackedFor = row => row.isSectionHeader
    ? row.children.reduce((sum,child)=>sum+trackedFor(child),0)
    : rawTrackedFor(row)+rulesFor(row).reduce((sum,rule)=>sum+rawTrackedFor(rule),0);
  const editable = row => row && !row.isSectionHeader && !isProtectedPlanRow(row) && !row.isGenerated;
  const selected = rowsByType[activeType].find(row=>row.key===selectedKey);
  const plannedFor = row => row.isSectionHeader ? row.children.reduce((sum,child)=>sum+plannedFor(child),0) : Number(values[row.key]||0)+fixedFor(row);
  const visibleRows = rowsByType[activeType].filter(row=>!row.isSectionHeader&&!groupedKeys.has(row.key));
  const hasActivity = row => row.isSectionHeader ? row.children.some(child=>plannedFor(child)!==0 || trackedFor(child)!==0) : plannedFor(row)!==0 || trackedFor(row)!==0;
  const hiddenChildren = new Set(rowsByType[activeType].filter(row=>row.isSectionHeader && foldedGroups[row.key]).flatMap(row=>row.children.map(child=>child.key)));
  const displayedRows = rowsByType[activeType].filter(row=>!groupedKeys.has(row.key) && !hiddenChildren.has(row.key) && (!hideZero || row.isGroup || hasActivity(row)));
  const draftAllocations = allocations.map(a=>editable(allRows.find(row=>row.key===getAllocationRowKey(a))) ? {...a,planned_amount:Number(values[getAllocationRowKey(a)]||0)} : a);
  allRows.filter(row=>editable(row)&&!allocationByRowKey[row.key]).forEach(row=>draftAllocations.push({category_id:row.categoryId,source_type:'category',source_id:row.id,budget_type:row.type,planned_amount:Number(values[row.key]||0)}));
  const unifiedTotals = unified ? buildPlanTotals({allocations:draftAllocations,categories,savingsGoals,recurringTransactions,allTransactions,transactions,currentMonth}) : null;
  const requestEditor = (kind,row=null) => setEditorRequest({kind,type:activeType,row,nonce:Date.now()});
  const changeUnifiedMonth = month => { if (!saving && (draftRef || !dirty || window.confirm('Discard unsaved allocation changes?'))) onMonthChange?.(month); };
  if (unified) {
    const canWrite = navigator.onLine && !saving && !isPlanLoading;
    const summaryPlanned = selected ? plannedFor(selected) : sumType(activeType);
    const summaryTracked = selected ? trackedFor(selected) : visibleRows.reduce((sum,row)=>sum+trackedFor(row),0);
    const selectedRules=rulesFor(selected);
    const defaultAllocationLabel=activeType==='income'?'Additional income':activeType==='debt'?'Additional debt':activeType==='savings'?'Additional savings':'Flexible allocation';
    const allocationLabel=categories.find(c=>c.id===selected?.categoryId)?.allocation_label||defaultAllocationLabel;
    const editingLabel=labelEdit?.id===selected?.categoryId;
    const editSelected = () => requestEditor(selected.sourceType==='goal'?'goal':selected.sourceType==='recurring'?'recurring':'category',selected);
    const balanceItems=[['Planned',summaryPlanned],[activeType==='income'&&selected?'Received':'Tracked',summaryTracked],['Remaining',summaryPlanned-summaryTracked]];
    const togglePlanRow = row => {setKeypad(null);if(row.isSectionHeader){setFoldedGroups(previous=>({...previous,[row.key]:!previous[row.key]}));setSelectedKey(null);}else setSelectedKey(previous=>previous===row.key?null:row.key);};
    const details = <div className="cero-compact-plan-details">
      <div className={cn("items-center gap-2",selected?"hidden workspace:flex":"hidden workspace:flex")}>
        <h2 className="flex-1 truncate text-sm font-semibold">{selected?.name||'Monthly summary'}</h2>
        {selected&&<><Button variant="ghost" size="icon" disabled={!canWrite} className="size-7" aria-label="Edit selected item" onClick={editSelected}><Pencil className="size-3.5"/></Button><Button variant="ghost" size="icon" className="hidden workspace:inline-flex size-7" aria-label="Clear selection" onClick={()=>setSelectedKey(null)}><X className="size-4"/></Button></>}
      </div>
      <section className={cn("relative space-y-2",!selected&&"hidden workspace:block")}>
        {selected&&<div className="flex items-center justify-between workspace:hidden"><h3 className="text-sm font-medium">Allocation details</h3><button type="button" aria-label="Edit selected item" disabled={!canWrite} onClick={editSelected} className="grid size-8 place-items-center rounded text-muted-foreground hover:text-primary"><Pencil className="size-4"/></button></div>}
        {selected?<FinancialSummaryMetrics items={balanceItems.map(([label,value])=>[label,formatCurrency(value),label==='Remaining'&&activeType==='expense'?(value<0?'text-destructive':value>0?'text-emerald-600 dark:text-emerald-400':undefined):undefined])}/>:<div className="space-y-2">{balanceItems.map(([label,value])=><div key={label} className="flex justify-between gap-2 text-sm"><span className="text-xs text-muted-foreground">{label}</span><span className="tabular-nums text-sm font-medium">{formatCurrency(value)}</span></div>)}</div>}
        {selected?<div className="cero-plan-tracked-progress h-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Tracked share" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,Math.max(0,summaryPlanned>0?Math.round(summaryTracked/summaryPlanned*100):summaryTracked>0?100:0))}><div className="h-full rounded-full bg-primary" style={{width:Math.min(100,Math.max(0,summaryPlanned>0?summaryTracked/summaryPlanned*100:summaryTracked>0?100:0))+'%'}}/></div>: [['Budget funding',unifiedTotals.budgetFunding],['Left to allocate',unifiedTotals.leftToAllocate]].map(([label,value])=><div key={label} className="flex justify-between gap-2 text-sm"><span className="text-muted-foreground">{label}</span><span className="tabular-nums">{formatCurrency(value)}</span></div>)}
      </section>
      {selectedRules.length>0&&<section className="space-y-2 border-t border-border/60 pt-2">
        <h3 className="text-xs font-medium text-muted-foreground">{activeType==='income'?'Recurring income':activeType==='debt'?'Recurring debt':activeType==='savings'?'Savings goals':'Recurring'}</h3>
        {selectedRules.map(rule=>{const planned=Number(values[rule.key]||0),tracked=rawTrackedFor(rule),complete=planned>0&&Math.abs(tracked-planned)<0.005;return <div key={rule.key} className="flex items-center gap-2 text-sm">{rule.sourceType==='goal'?<Target className="size-3.5 shrink-0 text-muted-foreground"/>:<Repeat className="size-3.5 shrink-0 text-muted-foreground"/>}<button type="button" disabled={!canWrite} onClick={()=>requestEditor(rule.sourceType==='goal'?'goal':'recurring',rule)} className="min-w-0 flex-1 break-words text-left hover:text-primary">{rule.name}</button>{complete&&<CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" aria-label={activeType==='income'?'Received':'Paid'}/>}<span className="shrink-0 tabular-nums text-right">{!complete&&tracked!==0&&<span className="text-muted-foreground">{formatCurrency(tracked)} / </span>}{formatCurrency(planned)}</span></div>})}
        {selectedRules.length>1&&<div className="flex justify-between gap-2 text-xs font-medium"><span>Total fixed</span><span className="tabular-nums">{formatCurrency(fixedFor(selected))}</span></div>}
        <div className="flex items-center gap-2 border-t border-border/60 pt-2"><div className="min-w-0 flex-1"><div className="flex items-center gap-1"><span className="min-w-0 break-words text-sm font-medium">{allocationLabel}</span><button type="button" className="shrink-0 p-1 text-muted-foreground hover:text-primary" aria-label="Rename allocation label" disabled={!canWrite||labelSaving} onClick={()=>setLabelEdit({id:selected.categoryId,text:categories.find(c=>c.id===selected.categoryId)?.allocation_label||''})}><Pencil className="size-3"/></button></div><p className="text-xs text-muted-foreground">{formatCurrency(rawTrackedFor(selected))} {activeType==='income'?'received':'tracked'}</p></div><button type="button" aria-label={allocationLabel+' amount'} disabled={!canWrite} className={cn("cero-mobile-plan-amount shrink-0 min-h-10 px-2 text-right tabular-nums",keypad?.key===selected.key&&"text-primary font-semibold")} onClick={()=>{setFlexibleDraft(null);setKeypad({key:selected.key,text:String(values[selected.key]??0),fresh:true,flexible:true,label:allocationLabel});}}>{formatCurrency(Number(values[selected.key]??0))}</button><Input aria-label={allocationLabel+' amount'} className="hidden workspace:block cero-flexible-amount shrink-0 w-24 h-8 text-right tabular-nums" type="number" min="0" step="0.01" inputMode="decimal" disabled={!canWrite} value={flexibleDraft?.key===selected.key?flexibleDraft.text:Number(values[selected.key]??0).toFixed(2)} onFocus={e=>{setFlexibleDraft({key:selected.key,text:String(values[selected.key]??0)});e.target.select();}} onChange={e=>{const text=e.target.value;setFlexibleDraft({key:selected.key,text});setValue(selected.key,Math.max(0,Number(text)||0));}} onBlur={()=>setFlexibleDraft(null)}/></div>
        {editingLabel&&<div className="space-y-2" onClick={e=>e.stopPropagation()}><Input aria-label="Allocation label" placeholder={defaultAllocationLabel} maxLength={60} value={labelEdit.text} disabled={labelSaving} onChange={e=>setLabelEdit({...labelEdit,text:e.target.value})} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();saveAllocationLabel(selected.categoryId,labelEdit.text);}}}/>{labelError&&<p role="alert" className="text-xs text-destructive">{labelError}</p>}<div className="flex flex-wrap justify-end gap-1"><Button type="button" variant="ghost" size="sm" disabled={labelSaving} onClick={()=>saveAllocationLabel(selected.categoryId,'')}>Reset name</Button><Button type="button" variant="ghost" size="sm" disabled={labelSaving} onClick={()=>setLabelEdit(null)}>Cancel</Button><Button type="button" size="sm" onClick={()=>saveAllocationLabel(selected.categoryId,labelEdit.text)} disabled={labelSaving||!canWrite}>{labelSaving?'Saving…':'Save name'}</Button></div></div>}
      </section>}
      {selected&&<section className="border-t border-border/60 pt-1">{editable(selected)?<details key={selected.key} className="cero-quick-allocation"><summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1.5 text-sm font-medium text-foreground">Quick allocation<ChevronDown className="size-3.5"/></summary><div className="space-y-1 pt-1">{[['Planned last month',getHint(selected)],['Cover tracked amount',Math.max(0,summaryTracked-fixedFor(selected))],[selectedRules.length?'Reset flexible allocation':'Reset allocation',0]].map(([label,value])=><button key={label} disabled={!canWrite} className="cero-allocation-action flex w-full items-center justify-between gap-2 py-1.5 text-left text-sm text-primary" onClick={()=>setValue(selected.key,value)}><span>{label}</span><span className="tabular-nums">{formatCurrency(value)}</span></button>)}</div></details>:<p className="text-sm text-muted-foreground">{selected.description||'Select an individual category to edit its allocation.'}</p>}{selected.isSectionHeader&&<Button variant="outline" disabled={!canWrite} onClick={()=>requestEditor('subcategory',selected)}>Add category</Button>}</section>}
    </div>;
    return <div className="cero-unified-plan cero-two-column-plan space-y-2 workspace:space-y-4"><MobileHeaderActions leadingAction={<button type="button" className={cn("cero-header-icon cero-plan-header-save",dirty?"is-dirty":"")} aria-label={saving?"Saving plan":dirty?"Save changes":"All changes saved"} title={dirty?"Save changes":"All changes saved"} disabled={!canWrite||!dirty||saving} onClick={handleSave}><Save size={21}/></button>} disabled={!canWrite} addLabel={'Add '+sectionConfig[activeType].title} onAdd={()=>requestEditor('category')} items={[{label:"Copy previous month",disabled:!canWrite,onClick:copyFromPreviousMonth},{label:"Manage groups",onClick:()=>requestEditor("groups")},{label:hideZero?"Show zero categories":"Hide zero categories",onClick:()=>{setHideZero(v=>!v);setSelectedKey(null)}},{label:"Archived categories",onClick:()=>requestEditor("archived")}]}/>
      <div className="cero-plan-toolbar workspace:sticky top-0 z-20 flex flex-wrap items-center gap-2 bg-background py-2">
        <div className="cero-plan-period-stack min-w-0"><MonthSelector currentMonth={currentMonth} onChange={changeUnifiedMonth} disabled={saving} subtitle={null} bare className="max-w-[240px]"/></div><div className="cero-plan-toolbar-spacer flex-1"/>
        <AllocationStatus amount={unifiedTotals.leftToAllocate} formatCurrency={formatCurrency} className="cero-plan-allocation-summary workspace:w-auto"/>
        <Button className="hidden workspace:inline-flex" variant="outline" disabled={!canWrite} onClick={copyFromPreviousMonth}><Copy className="mr-2 size-4"/>Copy previous month</Button>
        {dirty||saving?<Button className="hidden workspace:inline-flex" disabled={!canWrite||saving} onClick={handleSave}><Save className="mr-2 size-4"/>{saving?'Saving…':'Save plan'}</Button>:<span role="status" className="hidden workspace:inline-flex items-center gap-1 text-xs text-muted-foreground"><CheckCircle2 className="size-3"/>All changes saved</span>}
      </div>
      <div className="cero-tab-toolbar"><nav aria-label="Budget types" className="cero-workplace-tabs cero-plan-tabs flex items-center gap-2 overflow-x-auto whitespace-nowrap border-b border-border workspace:gap-5">
        {Object.entries(sectionConfig).map(([type,config])=><WorkspaceTab key={type} active={activeType===type} onClick={()=>{setActiveType(type);setSelectedKey(null);setKeypad(null);}}>{config.title}</WorkspaceTab>)}
        </nav><Button variant="ghost" size="sm" className="cero-desktop-only-action shrink-0" aria-pressed={hideZero} onClick={()=>{setHideZero(v=>!v);setSelectedKey(null)}}>{hideZero?"Show zero":"Hide zero"}</Button><WorkspaceAddButton disabled={!canWrite} onClick={()=>requestEditor(activeType==='savings'?'goal':activeType==='debt'?'recurring':'category')} aria-label={'Add '+sectionConfig[activeType].title}><Plus className="size-4"/><span>Add</span></WorkspaceAddButton><Button variant="ghost" size="sm" className="shrink-0 cero-desktop-only-action" aria-label="Archived categories" onClick={()=>requestEditor('archived')}> <span className="md:hidden" aria-hidden="true">⋯</span><span className="hidden md:inline">Archived categories</span></Button>
      </div>
      {activeType==='savings'&&<Link to="/settings/goals" state={{from:'plan'}} onClick={event=>{if(dirty&&!window.confirm('Discard unsaved allocation changes?'))event.preventDefault();}} className="flex items-center gap-2 py-3 text-sm font-medium text-primary"><Target size={17}/><span className="flex-1">Manage savings goals</span><ChevronRight size={16}/></Link>}
      {isPlanLoading ? <Skeleton className="h-80 w-full"/> : <div className="grid min-w-0 grid-cols-1 workspace:grid-cols-[minmax(0,1fr)_minmax(260px,30%)]">
        <div className="overflow-auto workspace:max-h-[65vh]">
          <table className="cero-plan-table w-full table-fixed text-sm md:min-w-[480px]"><colgroup><col className="cero-plan-category-col"/><col className="cero-plan-value-col"/><col className="cero-plan-tracked-col"/><col className="cero-plan-value-col"/></colgroup>
          <RegisterHeader className="sticky top-0 z-10 bg-card"><tr>{['Category','Planned','Tracked','Remaining'].map((label,i)=><th key={label} className={cn("px-3 py-3 font-medium",i?'text-right':'!text-left',label==='Tracked'&&'cero-plan-tracked-col')}>{label}</th>)}</tr></RegisterHeader>
          <tbody>{displayedRows.map(row=>{const planned=plannedFor(row),tracked=trackedFor(row);return <Fragment key={row.key}><RegisterRow data-plan-editing={keypad?.key===row.key?"true":undefined} selected={selectedKey===row.key||keypad?.key===row.key} className={cn("cero-plan-data-row",row.isSectionHeader&&"cero-plan-group-row bg-muted/15 font-semibold",!row.isSectionHeader&&selectedKey===row.key&&"cero-plan-row-expanded")} onClick={()=>togglePlanRow(row)} onContextMenu={row.isSectionHeader?event=>{event.preventDefault();if(canWrite){setSelectedKey(null);requestEditor("category",row);}}:undefined}>
            <th scope="row" className="px-3 py-2 text-left font-medium"><div className="flex items-center gap-1"><button type="button" aria-expanded={row.isSectionHeader?!foldedGroups[row.key]:selectedKey===row.key} onClick={event=>{event.stopPropagation();togglePlanRow(row);}} className={cn("flex min-w-0 w-full items-center gap-1.5 text-left",row.isSubcategory&&"pl-2",row.isSectionHeader&&"font-semibold")}>{row.isSectionHeader?<ChevronDown className={cn("size-4 shrink-0 text-muted-foreground",foldedGroups[row.key]&&"-rotate-90")}/>:<CategoryIcon icon={row.icon} color={row.color} size="xs"/>}<span className="min-w-0 break-words">{row.name}{row.completedDebt&&<span className="block text-xs font-normal text-emerald-500">Completed</span>}</span>{rulesFor(row).length>0&&<ChevronDown className={cn("size-3 shrink-0 text-muted-foreground transition-transform",selectedKey!==row.key&&"-rotate-90")} aria-hidden="true"/>}</button>{row.isSectionHeader&&<button type="button" className="sr-only focus:not-sr-only focus:shrink-0" aria-label={"Edit group "+row.name} disabled={!canWrite} onClick={event=>{event.stopPropagation();setSelectedKey(null);requestEditor("category",row);}}><Pencil className="size-3.5"/></button>}</div></th>
            <td className="px-2 py-2 text-right">{rulesFor(row).length>0?<button type="button" className="w-full text-right tabular-nums hover:text-primary" onClick={event=>{event.stopPropagation();setKeypad(null);setSelectedKey(row.key);}} aria-label={row.name+" allocation details"}>{formatCurrency(planned)}</button>:editable(row)?<><button type="button" disabled={!canWrite} aria-label={row.name+" planned amount"} onClick={event=>{event.stopPropagation();setSelectedKey(null);setKeypad({key:row.key,text:String(planned),fresh:true});}} className={cn("cero-mobile-plan-amount w-full min-h-10 text-right tabular-nums",keypad?.key===row.key&&"text-primary font-semibold")}>{formatCurrency(planned)}</button><Input aria-label={row.name+' allocation'} type="number" min="0" step="0.01" disabled={!canWrite} value={values[row.key]??0} onClick={event=>event.stopPropagation()} onFocus={event=>{if(window.matchMedia("(pointer: fine) and (min-width: 1024px)").matches) event.target.select();}} autoComplete="off" inputMode="decimal" onChange={e=>setValue(row.key,Math.max(0,Number(e.target.value)||0))} className="cero-plan-cell cero-desktop-plan-amount h-10 workspace:h-8 px-2 text-right tabular-nums"/></>:<span className="inline-flex items-center justify-end gap-1 tabular-nums" title={row.isSectionHeader?undefined:"Controlled by the linked rule or goal"}>{!row.isSectionHeader&&(row.completedDebt?<CheckCircle2 aria-label="Completed debt" className="size-3 text-emerald-500"/>:<LockKeyhole aria-label="Linked allocation" className="size-3"/>)}{formatCurrency(planned)}</span>}</td>
            <td className="cero-plan-tracked-col px-2 py-2 text-right whitespace-nowrap tabular-nums"><span className="cero-amount-nowrap">{formatCurrency(tracked)}</span></td>
            <td className={cn("px-2 py-2 text-right whitespace-nowrap tabular-nums",planned<tracked&&activeType==='expense'?"text-destructive":planned>tracked&&activeType==='expense'?"text-emerald-600 dark:text-emerald-400":"")}><span className={cn("cero-amount-nowrap rounded-md px-1.5 py-1",activeType==="expense"&&(planned<tracked?"bg-destructive/10":planned>tracked?"bg-emerald-500/10":"bg-muted text-muted-foreground"))}>{(planned<tracked?'−':'')}{formatCurrency(Math.abs(planned-tracked))}</span></td>
          </RegisterRow>{!row.isSectionHeader&&selectedKey===row.key&&<tr className="cero-inline-detail-row workspace:hidden"><td colSpan={3}><div className="cero-detail-panel cero-plan-expanded-details">{details}</div></td></tr>}</Fragment>})}</tbody>
          <tfoot className="sticky bottom-0 bg-card font-semibold"><tr><th className="px-3 py-3 text-left">Total</th><td className="px-2 text-right">{formatCurrency(sumType(activeType))}</td><td className="cero-plan-tracked-col px-2 text-right tabular-nums">{formatCurrency(visibleRows.reduce((sum,row)=>sum+trackedFor(row),0))}</td><td className="px-2 text-right">{formatCurrency(sumType(activeType)-visibleRows.reduce((sum,row)=>sum+trackedFor(row),0))}</td></tr></tfoot></table>
        </div>
        <RegisterInspector className="hidden workspace:block cero-detail-panel">{details}</RegisterInspector>
      </div>}
      {keypad&&createPortal(<section className="cero-plan-keypad fixed inset-x-0 bottom-0 z-[70] rounded-t-xl border-t border-border bg-background p-3 shadow-lg" aria-label="Allocation keypad"><div className="mb-2 flex items-center justify-between gap-2"><span className="text-sm font-medium">{keypad.label||allRows.find(row=>row.key===keypad.key)?.name}</span><span className="cero-secondary-amount text-primary">{keypad.text}</span></div><div className="mb-2 grid grid-cols-2 gap-2"><Button variant="outline" size="sm" disabled={!canWrite} onClick={()=>{const row=allRows.find(row=>row.key===keypad.key);if(row){const amount=getHint(row);setValue(row.key,amount);setKeypad({...keypad,text:String(amount),fresh:true});}}}>Last month</Button><Button variant="outline" size="sm" onClick={()=>{setSelectedKey(keypad.key);setKeypad(null);}}>Details</Button></div>{canWrite&&<AmountKeypad onKey={key=>{const old=keypad.text;const next=key==="back"?(old.slice(0,-1)||"0"):key==="."?(keypad.fresh?"0.":old.includes(".")?old:old+"."):keypad.fresh||old==="0"?key:old+key;if(/^\d{0,9}(\.\d{0,2})?$/.test(next)){setKeypad({...keypad,text:next,fresh:false});setValue(keypad.key,Number(next)||0);}}} onClear={()=>{setValue(keypad.key,0);setKeypad({...keypad,text:"0",fresh:true});}} onDone={()=>setKeypad(null)}/>} </section>,document.body)}
      <style>{` .cero-compact-plan-details{display:flex;flex-direction:column;gap:10px;min-width:0}.cero-compact-plan-details .cero-flexible-amount{width:96px!important;height:32px!important;min-height:32px!important;border-radius:6px!important;padding:4px 8px!important}.cero-quick-allocation summary::-webkit-details-marker{display:none}.cero-quick-allocation[open] summary svg{transform:rotate(180deg)}@media(max-width:1023px){.cero-two-column-plan .cero-plan-expanded-details{padding:10px 12px!important}.cero-compact-plan-details{gap:8px}} `}</style>
      <style>{` .cero-plan-table .cero-plan-category-col{width:40%}.cero-plan-table .cero-plan-value-col,.cero-plan-table col.cero-plan-tracked-col{width:20%}@media(max-width:1023px){.cero-two-column-plan .cero-plan-table :is(th,td,col).cero-plan-tracked-col{display:none!important}.cero-plan-table .cero-plan-category-col{width:50%}.cero-plan-table .cero-plan-value-col{width:25%}} .cero-two-column-plan .cero-mobile-plan-amount,.cero-two-column-plan .cero-plan-keypad{display:none} @media(max-width:1023px){.cero-two-column-plan .cero-mobile-plan-amount,.cero-two-column-plan .cero-plan-keypad{display:block}.cero-two-column-plan .cero-desktop-plan-amount{display:none}.cero-two-column-plan:has(.cero-plan-keypad){padding-bottom:310px}.cero-two-column-plan .cero-plan-table{min-width:0;display:table}.cero-two-column-plan .cero-plan-table colgroup{display:table-column-group}.cero-two-column-plan .cero-plan-table thead{display:table-header-group;position:static}.cero-two-column-plan .cero-plan-table tbody{display:table-row-group}.cero-two-column-plan .cero-plan-table tfoot{display:table-footer-group}.cero-two-column-plan .cero-plan-table tr{display:table-row}.cero-two-column-plan .cero-plan-table th,.cero-two-column-plan .cero-plan-table td{display:table-cell!important;vertical-align:middle;padding:8px 4px!important}.cero-two-column-plan .cero-plan-table th[scope=row]{text-align:left!important}.cero-two-column-plan .cero-plan-table thead th:first-child{display:table-cell}.cero-two-column-plan .cero-plan-table td::before{display:none!important;content:none!important}.cero-two-column-plan .cero-plan-table td{font-size:12px;text-align:right}.cero-two-column-plan .cero-plan-table th[scope=row] button{min-height:36px}.cero-two-column-plan .cero-plan-table .cero-inline-detail-row td{text-align:left!important}} `}</style>
      <style>{`@media(max-width:1023px){.cero-two-column-plan .cero-plan-table tbody tr.cero-inline-detail-row{display:table-row!important;width:auto!important;background:transparent!important}.cero-two-column-plan .cero-plan-table tbody tr.cero-inline-detail-row>td[colspan="3"]{display:table-cell!important;width:auto!important;padding:4px 0 8px!important;white-space:normal!important}.cero-two-column-plan .cero-plan-expanded-details{width:100%;max-width:none;padding:10px 12px!important;gap:6px!important}.cero-plan-expanded-details .cero-detail-section{border-top:1px solid hsl(var(--border))!important;padding-top:8px!important}.cero-plan-expanded-details .cero-allocation-action{min-height:32px!important}.cero-two-column-plan .cero-plan-table thead th:first-child{text-align:left!important}.cero-two-column-plan .cero-plan-table thead th{white-space:nowrap}.cero-plan-keypad{padding:10px 14px max(10px,env(safe-area-inset-bottom));max-height:52dvh;overflow:auto;animation:ceroPlanKeypadIn .18s ease-out}.cero-plan-keypad .cero-plan-key{min-height:36px;height:clamp(36px,5.3dvh,46px)}.cero-plan-keypad button{border-radius:8px}.cero-plan-keypad>div:first-child{margin-bottom:6px}.cero-plan-keypad>div:nth-child(2){margin-bottom:6px}.cero-plan-keypad>div:nth-child(2) button{min-height:32px;height:32px}.cero-plan-keypad>div:last-child button{height:40px;min-height:40px}body:has(.cero-plan-keypad) .app-bottom-nav{visibility:hidden!important;pointer-events:none!important}body:has(.cero-plan-keypad) .cero-two-column-plan{padding-bottom:330px}body:has(.cero-plan-keypad) [data-plan-editing="true"]{scroll-margin-bottom:320px}}@media(min-width:1024px){.cero-plan-keypad{display:none!important}}@keyframes ceroPlanKeypadIn{from{transform:translateY(20px);opacity:0}to{transform:translateY(0);opacity:1}}@media(prefers-reduced-motion:reduce){.cero-plan-keypad{animation:none}}`}</style>
      {['archived','groups'].includes(editorRequest?.kind)&&<div className="flex justify-end"><Button variant="ghost" onClick={()=>setEditorRequest(null)}>Close category management</Button></div>}{editorRequest&&<div key={editorRequest.nonce} className="contents">{editorRequest.kind==='goal'?<ManageGoalsPanel embedded request={editorRequest}/>:editorRequest.kind==='recurring'?<ManageRecurringPanel embedded request={editorRequest}/>:<ManageCategoriesPanel embedded request={editorRequest}/>}</div>}
    </div>;
  }
  const toggleSection = (type) => {
    setCollapsedSections((current) => ({
      ...current,
      [type]: !current[type],
    }));
  };

  const renderSection = (type) => {
    const config = sectionConfig[type];
    const items = rowsByType[type] || [];

    if (!items.length) return null;

    const isCollapsed = collapsedSections[type];
    const total = sumType(type);
    const count = items.filter((item) => !item.isSectionHeader).length;

    if (isPlanLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="mx-auto h-12 w-56 rounded-xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  return (
      <section className="overflow-hidden rounded-2xl app-card-surface lg:!rounded-none lg:!border-0 lg:!bg-transparent lg:!shadow-none lg:!backdrop-blur-none">
        <button
          type="button"
          onClick={() => toggleSection(type)}
          className={cn("flex min-h-14 w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors", !isCollapsed && "border-b border-border/40")}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <ChevronDown
              className={cn(
                'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                isCollapsed && '-rotate-90'
              )}
            />

            <h3 className={cn('text-sm font-semibold', config.text)}>
              {config.title}
            </h3>

            <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {count}
            </span>
          </div>

          <div
            className={cn(
              'shrink-0 text-right text-sm font-medium tabular-nums',
              config.text
            )}
          >
            {formatCurrency(total)}
          </div>
        </button>

        {!isCollapsed && (
          <div className="divide-y divide-border/50">
            <div className="hidden grid-cols-[2rem_minmax(0,1fr)_minmax(7rem,0.5fr)_minmax(8rem,0.5fr)] gap-3 bg-muted/30 px-3 py-2 text-xs text-muted-foreground lg:grid"><span className="col-span-2">Category</span><span className="text-right">Last month</span><span className="text-right">Allocation</span></div>
            {items.map((row) => {
              if (row.isSectionHeader) {
                const sectionTotal = row.children.reduce(
                  (sum, child) => sum + Number(values[child.key] || 0),
                  0
                );

                return (
                  <div
                    key={row.key}
                    className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/35 dark:hover:bg-muted/20"
                  >
                    <CategoryIcon icon={row.icon} color={row.color} size="sm" />

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-foreground">
                        {row.name}
                      </div>
                    </div>

                    <div className="shrink-0 text-center text-sm font-medium tabular-nums text-foreground">
                      {formatCurrency(sectionTotal || 0)}
                    </div>
                  </div>
                );
              }

              return (
                <PlanAmountRow
                  key={row.key}
                  row={row}
                  value={values[row.key]}
                  lastMonthHint={getHint(row)}
                  onChange={(value) => setValue(row.key, value)}
                  formatCurrency={formatCurrency}
                />
              );
            })}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex min-w-0 items-center justify-between gap-2 lg:sticky lg:top-0 lg:z-20 lg:bg-background lg:py-3">
        <MonthSelector
          currentMonth={currentMonth}
          onChange={onMonthChange || (() => {})}
          subtitle={null}
          bare
          className="min-w-0 flex-1 [&_button]:shrink-0"
        />
        <div className="flex shrink-0 items-center gap-1">
          <Button type="button" variant="ghost" size="icon" onClick={copyFromPreviousMonth}
            aria-label="Copy previous month's planned amounts" title="Copy previous month"
            className="h-9 w-9 rounded-xl lg:w-auto lg:gap-2 lg:rounded-md lg:border lg:border-border lg:px-3">
            <Copy className="h-[18px] w-[18px]" /><span className="hidden lg:inline">Copy previous month</span>
          </Button>
          <Button type="button" variant="ghost" size="icon" onClick={handleSave}
            disabled={saving} aria-label={saving ? 'Saving plan' : 'Save plan'} title="Save plan"
            className="h-9 w-9 rounded-xl lg:w-auto lg:gap-2 lg:rounded-md lg:bg-primary lg:px-4 lg:text-primary-foreground lg:hover:bg-primary/90">
            <Save className="h-[18px] w-[18px]" /><span className="hidden lg:inline">{saving ? "Saving…" : "Save plan"}</span>
          </Button>
        </div>
      </div>

      <LeftToAllocateBanner
        sticky={false}
        leftToAllocate={totals.leftToAllocate}
        totalIncome={totals.totalIncome}
        isEditMode={true}
        formatCurrency={formatCurrency}
      />

      <div className="space-y-3">
        {renderSection('income')}
        {renderSection('expense')}
        {renderSection('savings')}
        {renderSection('debt')}
      </div>
    </div>
  );
}