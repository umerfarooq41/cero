import { Area, AreaChart, Line, ComposedChart, ResponsiveContainer, XAxis, YAxis, Tooltip, ReferenceDot } from 'recharts';
import useChartScrub from '@/hooks/useChartScrub';
import AllocationStatus from '@/components/shared/AllocationStatus';
import CurrencyAmount from '@/components/shared/CurrencyAmount';
import useBalancePrivacy from '@/hooks/useBalancePrivacy';
import { useCurrency } from '@/hooks/useCurrency';

import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { format, isToday, isYesterday, parseISO } from 'date-fns';
import { Gauge, LayoutDashboard, ChevronRight, Receipt, Target, Info } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useMemo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { calculateDiscretionaryPace } from '@/lib/dashboardPace';
import UpcomingBillsPreview from '@/components/dashboard/UpcomingBillsPreview';
import TransactionRow from '@/components/transactions/TransactionRow';
import { getGoalProgress, getGoalRemaining, getGoalOccurrenceStatus, formatGoalDate, todayIsoDate } from '@/lib/goals';
import useRecurringItems from '@/components/transactions/useRecurringItems';
import useGoalItems from '@/components/transactions/useGoalItems';
import { buildAuthoritativeScheduledAllocations, getAllocationSourceType, normalizeSourceType, getPlanCategoryType, normalizePlanType, buildPlanTotals } from '@/lib/planData';

const num = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const cardStyle = 'cero-overview-section !rounded-none !border-0 !bg-transparent !shadow-none !backdrop-blur-none';
function getDateLabel(value) {
  const raw = String(value || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return '';
  const date = parseISO(raw);
  if (Number.isNaN(date.getTime())) return '';
  if (isToday(date)) return 'Today';
  if (isYesterday(date)) return 'Yesterday';
  return format(date, date.getFullYear() === new Date().getFullYear() ? 'MMM d' : 'MMM d, yyyy');
}
function Money({ value, formatCurrency, className = '' }) {
  // Cero's formatter returns a React element (SAR uses an SVG mask), not a string.
  // Rendering that element directly preserves the selected currency and prevents .match crashes.
  return <span className={className + ' inline-flex items-center tabular-nums'}>{formatCurrency(num(value))}</span>;
}
function Entrance({ children, index }) {
  const reduced = useReducedMotion();
  return <motion.div data-dashboard-entry initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 190, damping: 24, delay: index * 0.06 }}>{children}</motion.div>;
}
import { SectionHeading } from '@/components/shared/WorkspacePrimitives';

function Section({ title, icon: Icon, action, children }) {
  return <Card className={cardStyle}><CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 px-0 pb-2 pt-3"><SectionHeading title={title} icon={Icon} as="h3"/>{action}</CardHeader><CardContent className="px-0 pb-3 pt-1">{children}</CardContent></Card>;
}
function Action({ to, children, boxed = false }) {
  return <Button asChild variant="ghost" size="sm" className={boxed ? "h-9 min-h-9 gap-1 rounded-md border border-border bg-transparent px-2.5 text-xs font-medium" : "min-h-9 gap-1 pl-2 pr-0 text-xs"}><Link to={to}>{children}</Link></Button>;
}
function getExpenseAllocations(allocations, categories) {
  const categoriesById = new Map(categories.map(c => [c.id, c]));
  return allocations.filter(a =>
    ['category', 'recurring'].includes(normalizeSourceType(getAllocationSourceType(a))) &&
    (a.budget_type ? normalizePlanType(a.budget_type) : getPlanCategoryType(categoriesById.get(a.category_id), categories)) === 'expense'
  );
}
function AllowancePopover({ children }) {
  const trigger = useRef(null);
  const panel = useRef(null);
  const [position, setPosition] = useState(null);
  const reduced = useReducedMotion();
  const open = position !== null;
  useEffect(() => {
    if (!open) return;
    const close = () => setPosition(null);
    const outside = event => {
      if (!trigger.current?.contains(event.target) && !panel.current?.contains(event.target)) close();
    };
    const escape = event => {
      if (event.key === 'Escape') { close(); trigger.current?.focus(); }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);
  function toggle() {
    if (open) { setPosition(null); return; }
    const rect = trigger.current.getBoundingClientRect();
    const width = Math.min(360, window.innerWidth - 32);
    const below = window.innerHeight - rect.bottom - 22;
    const above = rect.top - 22;
    const useAbove = below < 330 && above > below;
    setPosition({ width, left: Math.max(16, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 16)), ...(useAbove ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }), maxHeight: Math.max(80, useAbove ? above : below) });
  }
  return <>
    <button ref={trigger} type="button" aria-label="How today's allowance is calculated" aria-expanded={open} aria-controls={open ? 'cero-allowance-popover' : undefined} onClick={toggle} className="inline-flex size-9 shrink-0 items-center justify-center rounded-full lg:size-8 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary aria-expanded:text-primary"><Info size={16} aria-hidden="true"/></button>
    {open && createPortal(<motion.div ref={panel} id="cero-allowance-popover" role="region" aria-label="Allowance calculation" style={{position:'fixed', ...position, transformOrigin: position.bottom ? 'bottom right' : 'top right'}} initial={reduced ? false : {opacity:0, scale:.97}} animate={{opacity:1, scale:1}} transition={{duration:reduced ? 0 : .18}} className="z-[100] overflow-y-auto overscroll-contain rounded-xl border border-border bg-popover p-4 text-left text-popover-foreground shadow-xl">{children}</motion.div>, document.body)}
  </>;
}
function SafeCard({ allocations, categories, transactions, recurringTransactions, savingsGoals, allTransactions, currentMonth, formatCurrency }) {
  const reduced = useReducedMotion();
  const todayKey = new Date().toDateString();
  const pace = useMemo(()=>{
    const authoritativeAllocations = buildAuthoritativeScheduledAllocations({ allocations, recurringTransactions, savingsGoals, currentMonth, allTransactions });
    return calculateDiscretionaryPace({
      allocations: getExpenseAllocations(authoritativeAllocations, categories),
      plannedExpenseBudget: buildPlanTotals({ allocations, categories, recurringTransactions, savingsGoals, allTransactions, transactions, currentMonth }).expense,
      transactions, currentMonth, now: new Date(),
    });
  },[allocations,categories,transactions,recurringTransactions,savingsGoals,allTransactions,currentMonth,todayKey]);
  const {index:paceIndex,selected:paceSelected,props:paceScrub}=useChartScrub(pace?.paceSeries.length??1,pace?.day??0,pace?.day??0);
  const activePace=pace?.paceSeries[paceIndex];
  if (!pace) return <Card className={cardStyle + ' border-primary/20'}><CardContent className="cero-hero space-y-2 px-0 py-3">
    <div className="flex w-full flex-row items-center justify-between gap-2 text-left"><SectionHeading title="Spending allowance" icon={Gauge}/><Badge variant="secondary" className="text-[10px]">Plan needed</Badge></div>
    <p className="text-sm text-muted-foreground">Add a monthly expense-category allocation to calculate expense pace.</p>
  </CardContent></Card>;
  const statusColor = pace.status === 'overBudget' ? 'text-destructive' : pace.status === 'over' ? 'text-amber-600 dark:text-amber-300' : 'text-emerald-600 dark:text-emerald-400';
  const chip = pace.status === 'overBudget' ? 'Over budget' : pace.status === 'track' ? 'On track' : pace.status === 'over' ? 'Over pace' : 'Under pace';
  return <Card className={cardStyle}><CardContent className="cero-hero relative space-y-2 px-0 py-3">
    <div className="relative">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-left"><div className="flex min-w-0 items-center gap-1"><SectionHeading title="Spending allowance" icon={Gauge}/><AllowancePopover>
        <h3 className="mb-3 text-sm font-semibold">Allowance calculation</h3>
        <dl className="space-y-2 text-xs">
          <div className="flex items-baseline justify-between gap-3"><dt className="text-muted-foreground">Monthly expense budget</dt><dd className="shrink-0 text-right"><Money value={pace.budget} formatCurrency={formatCurrency}/></dd></div>
          <div className="flex items-baseline justify-between gap-3"><dt className="text-muted-foreground">Spent before today</dt><dd className="shrink-0 text-right"><Money value={-(pace.spent-pace.spentToday)} formatCurrency={formatCurrency}/></dd></div>
          <div className="flex items-baseline justify-between gap-3 border-t border-border/60 pt-2 font-medium"><dt>Expense budget left before today</dt><dd className="shrink-0 text-right"><Money value={Math.max(0,pace.budget-pace.spent+pace.spentToday)} formatCurrency={formatCurrency}/></dd></div>
          <div className="flex items-baseline justify-between gap-3"><dt className="text-muted-foreground">Unpaid recurring bills</dt><dd><Money value={-pace.outstandingBills} formatCurrency={formatCurrency}/></dd></div>
          <div className="flex items-baseline justify-between gap-3"><dt className="text-muted-foreground">Reserved bills paid today</dt><dd><Money value={-pace.reservedPaidToday} formatCurrency={formatCurrency}/></dd></div>
          <div className="flex items-baseline justify-between gap-3"><dt className="text-muted-foreground">Flexible budget before today</dt><dd><Money value={pace.flexibleBeforeToday} formatCurrency={formatCurrency}/></dd></div>
          <div className="flex items-baseline justify-between gap-3"><dt className="text-muted-foreground">Remaining days</dt><dd className="shrink-0 text-right tabular-nums">{pace.daysRemaining ? '÷ '+pace.daysRemaining : '—'}</dd></div>
          <div className="flex items-baseline justify-between gap-3 border-t border-border/60 pt-2 font-medium"><dt>Daily allowance</dt><dd className="shrink-0 text-right"><Money value={pace.allowance} formatCurrency={formatCurrency}/></dd></div>
          <div className="flex items-baseline justify-between gap-3"><dt className="text-muted-foreground">Flexible spent today</dt><dd className="shrink-0 text-right"><Money value={-pace.flexibleSpentToday} formatCurrency={formatCurrency}/></dd></div>
          <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-2 font-semibold"><dt className="text-sm">Available today</dt><dd className="shrink-0 text-right"><Money value={pace.leftToday} formatCurrency={formatCurrency} className="cero-secondary-amount text-primary"/></dd></div>
        </dl>
        {(pace.spent-pace.spentToday > pace.budget || pace.flexibleSpentToday > pace.allowance) && <p className="mt-2 text-xs text-muted-foreground">Remaining allowance cannot fall below zero.</p>}
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">The chart includes all expenses, including recurring and unplanned expenses. Daily allowance reserves unpaid recurring bills. Debt and savings are excluded from the expense budget. Remaining days include today.</p>
    </AllowancePopover></div><span className={'shrink-0 text-sm font-medium '+statusColor}>{chip}</span></div>
      <div className="py-4 text-center"><p className="text-sm text-muted-foreground">{paceSelected===null?"Available today":activePace.day===0?"Month start":activePace.day+" "+format(new Date(currentMonth+"-01T12:00:00"),"MMM yyyy")+" · Cumulative spent"}</p><Money value={paceSelected===null?pace.leftToday:activePace.actual} formatCurrency={formatCurrency} className="cero-primary-amount mt-2"/><p className="mt-1 text-xs text-muted-foreground">{paceSelected===null?<>Of <Money value={pace.allowance} formatCurrency={formatCurrency}/> daily allowance</>:<>Planned pace: <Money value={activePace.ideal} formatCurrency={formatCurrency}/></>}</p></div>
      <div className="cero-chart-scrub h-[150px] lg:h-[230px] w-full min-w-0 touch-pan-y" {...paceScrub} aria-label="Cumulative expense spending versus planned pace" aria-valuetext={String(activePace.day)}>
        <ResponsiveContainer width="100%" height="100%"><ComposedChart key={currentMonth} accessibilityLayer={false} data={pace.paceSeries} margin={{top:8,right:8,left:8,bottom:2}}>
          <XAxis dataKey="day" type="number" domain={[0,pace.daysInMonth]} ticks={[1,15,pace.daysInMonth]} tickFormatter={d=>d+' '+format(new Date(currentMonth+'-01T12:00:00'),'MMM')} axisLine={false} tickLine={false} tick={{fontSize:11,fill:'hsl(var(--muted-foreground))'}}/>
          <YAxis hide domain={[0,'auto']}/>
          <Area type="linear" activeDot={false} dot={false} dataKey="actual" stroke="hsl(var(--primary))" strokeWidth={2.5} fill="hsl(var(--primary) / 0.09)" connectNulls={false} isAnimationActive={!reduced} animationDuration={650} animationEasing="ease-out"/>
          <Line type="linear" activeDot={false} dataKey="ideal" stroke="hsl(var(--muted-foreground))" strokeDasharray="4 5" dot={false} strokeWidth={1.2} isAnimationActive={!reduced} animationDuration={650} animationEasing="ease-out"/>
          <ReferenceDot x={activePace.day} y={activePace.actual} r={4} fill="hsl(var(--background))" stroke="hsl(var(--primary))" strokeWidth={2}/>
        </ComposedChart></ResponsiveContainer>
      </div>
      <div className="grid grid-cols-2 gap-3 pt-1 text-center">
        {[['Spent today',pace.spentToday],[pace.remaining < 0 ? 'Over budget' : 'Left this month',Math.abs(pace.remaining)]].map(([label,value]) => <div key={label} className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><Money value={value} formatCurrency={formatCurrency} className="cero-secondary-amount"/></div>)}
      </div>
      <p className="pt-2 text-center text-xs text-muted-foreground">{pace.daysRemaining} {pace.daysRemaining === 1 ? 'day' : 'days'} left this month</p>
    </div>

  </CardContent></Card>;
}
function MonthlyAllocationDetails({ budget, transactions = [], formatCurrency }) {
  const income = num(budget.realizedIncome ?? budget.totalIncome);
  const expenses = num(budget.totalExpenses);
  const recurringPaid = transactions
    .filter(t => t.type === 'expense' && (t.recurring_transaction_id || t.source_type === 'recurring'))
    .reduce((sum, t) => sum + num(t.amount), 0);
  const variablePaid = expenses - recurringPaid;
  const debt = num(budget.totalTrackedDebt);
  const savings = num(budget.totalTrackedSavings);
  const planned = num(budget.totalPlannedExpenses) + num(budget.totalPlannedSavings) + num(budget.assignablePlannedDebt ?? budget.totalPlannedDebt);
  const tracked = expenses + savings + debt;
  const remaining = income - tracked;
  const rows = [
    ['Variable expenses', variablePaid, 'bg-primary'],
    ['Recurring bills', recurringPaid, 'bg-violet-500'],
    ['Debt paid', debt, 'bg-blue-500'],
    ['Savings funded', savings, 'bg-teal-500'],
  ];
  const percentage = planned > 0 ? Math.round(tracked / planned * 1000) / 10 : null;
  return <div className="space-y-4 text-left">
    <div className="min-w-0 space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div><p className="mb-1 text-xs text-muted-foreground">Received income</p><Money value={income} formatCurrency={formatCurrency} className="cero-secondary-amount"/></div>
        <div className="text-right"><p className="mb-1 text-xs text-muted-foreground">{remaining<0?'Income shortfall':'Income remaining'}</p><Money value={remaining} formatCurrency={formatCurrency} className={'cero-secondary-amount '+(remaining<0?'text-destructive':'text-emerald-600 dark:text-emerald-400')}/></div>
      </div>
      <dl className="space-y-0">
        {rows.map(([label,value,color])=><div key={label} className="flex min-h-9 items-center justify-between gap-3 py-1"><dt className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground"><span className={color+' size-1.5 shrink-0 rounded-full'}/>{label}</dt><dd className="shrink-0"><Money value={value} formatCurrency={formatCurrency} className="text-sm font-medium"/></dd></div>)}
      </dl>
    </div>
    <details className="group border-t border-border/60 pt-2">
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 text-xs text-muted-foreground [&::-webkit-details-marker]:hidden"><span>{percentage===null?'Plan utilization':percentage+'% of plan tracked'}</span><ChevronRight size={14} className="group-open:rotate-90"/></summary>
      <p className="pb-2 text-xs text-muted-foreground"><Money value={tracked} formatCurrency={formatCurrency}/> of <Money value={planned} formatCurrency={formatCurrency}/> tracked</p>
    </details>
  </div>;
}
function Recent({ transactions, categories, accounts, recurringTransactions, goals, formatCurrency }) {
  const navigate = useNavigate();
  const categoriesById = new Map(categories.map(item => [item.id, item]));
  const accountsById = new Map(accounts.map(item => [item.id, item]));
  const recurringById = new Map(recurringTransactions.map(item => [item.id, item]));
  const goalsById = new Map(goals.map(item => [item.id, item]));
  const rows = [...transactions]
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .slice(0, 5);
  return <Section title="Recent transactions" icon={Receipt} action={<div className="min-w-0"><Action to="/transactions">View all <ChevronRight size={14}/></Action></div>}>
    {rows.length ? <div className="divide-y divide-border/40">{rows.map(transaction =>
      <TransactionRow
        key={transaction.id}
        transaction={transaction}
        category={categoriesById.get(transaction.category_id)}
        account={accountsById.get(transaction.account_id)}
        toAccount={accountsById.get(transaction.to_account_id)}
        recurringRule={recurringById.get(transaction.recurring_transaction_id)}
        goal={goalsById.get(transaction.savings_goal_id || transaction.goal_id)}
        formatCurrency={formatCurrency}
        dateLabel={getDateLabel(transaction.date)}
        compactSourceBadges
        flush
        onClick={() => navigate(`/transactions/${transaction.id}/edit`)}
      />
    )}</div> : <p className="py-5 text-center text-sm text-muted-foreground">No transactions this month.</p>}
  </Section>;
}
function ScheduledGoalsPreview({ goals, accounts, formatCurrency }) {
  return <Section title="Savings goals" icon={Target} action={<div className="min-w-0"><Action to="/transactions?tab=scheduled">View all <ChevronRight size={14}/></Action></div>}>
    <div className="divide-y divide-border/50">{goals.slice(0, 3).map(goal => {
      const fixed = goal.contribution_mode === 'fixed';
      const remaining = getGoalRemaining(goal);
      const progress = getGoalProgress(goal);
      const monthlyTarget = Math.max(0, Number(goal.month_planned_amount || 0));
      const savedThisMonth = Math.max(0, Number(goal.month_contributed_amount || 0));
      const hasMonthlyTarget = !fixed && monthlyTarget > 0;
      const monthlyLeft = Math.max(0, Math.round((monthlyTarget - savedThisMonth) * 100) / 100);
      const monthlyReached = hasMonthlyTarget && monthlyLeft <= 0;
      const monthlyAhead = monthlyReached && savedThisMonth > monthlyTarget + 0.005;
      const amount = Math.min(remaining, Math.max(0, Number(fixed ? goal.fixed_contribution_amount : hasMonthlyTarget ? monthlyLeft : goal.next_suggested_contribution) || 0));
      const from = accounts.find(a => a.id === goal.from_account_id);
      const to = accounts.find(a => a.id === goal.to_account_id);
      const date = fixed ? goal.next_due_date : goal.target_date;
      const status = fixed ? (goal.occurrence_status || getGoalOccurrenceStatus(goal)) : null;
      const count = Math.max(0, Number(goal.duration_count || 0));
      const posted = Math.max(0, Number(goal.posted_occurrence_count || 0));
      const schedule = fixed ? (count ? `Fixed · ${Math.min(posted + 1, count)} of ${count}` : 'Fixed') : 'Flexible';
      return <Link key={goal.id} to="/transactions?tab=scheduled" className="flex min-w-0 items-center gap-2 py-2.5 first:pt-0 last:pb-0">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600"><Target className="h-3.5 w-3.5"/></span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5"><p className="truncate text-xs font-semibold text-foreground sm:text-sm">{goal.name}</p>{status?.label && <Badge variant="outline" className="shrink-0 rounded-full border-primary/20 bg-primary/10 px-1.5 py-0 text-[9px] font-bold leading-4 text-primary">{status.label}</Badge>}</div>
          <p className="mt-0.5 truncate text-[11px] leading-4 text-muted-foreground">{schedule}{date ? ` · ${fixed ? 'Due' : 'Target'} ${formatGoalDate(date)}` : ''}</p>
          <p className="truncate text-[11px] leading-4 text-muted-foreground/85">{from?.name || 'Account'} → {to?.name || 'Savings'} · {progress}% funded</p>
          {!fixed && (monthlyReached ? <p className="flex items-center gap-1 text-[11px] leading-4 text-emerald-600 dark:text-emerald-400"><span aria-hidden="true">✓</span>{monthlyAhead ? 'Ahead of monthly target' : 'Monthly target reached'}</p> : savedThisMonth > 0 ? <p className="truncate text-[11px] leading-4 text-muted-foreground">Saved this month <Money value={savedThisMonth} formatCurrency={formatCurrency}/></p> : null)}
        </div>
        <div className="shrink-0 text-right text-[11px] font-semibold tabular-nums text-primary sm:text-sm">{monthlyReached ? <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">Done for month</span> : <div><Money value={amount} formatCurrency={formatCurrency}/>{!fixed && hasMonthlyTarget && <p className="text-[10px] font-normal text-muted-foreground">Suggested left</p>}</div>}</div>
      </Link>;
    })}</div>
  </Section>;
}
export default function DashboardOverview({ currentMonth, allocations = [], budget = {}, transactions = [], allTransactions = [], categories = [], accounts = [], recurringTransactions = [], goals = [], savingsGoals = [], formatCurrency }) {
  const [hideBalances] = useBalancePrivacy();
  const currency = useCurrency();
  const { activeRecurring } = useRecurringItems({recurringTransactions,accounts,allocations,monthTransactions:transactions,allTransactions});
  const { activeGoals } = useGoalItems({ savingsGoals, allocations, currentMonth, monthTransactions: transactions, allTransactions, accounts, categories });
  const today = todayIsoDate();
  const upcomingGoals = activeGoals
    .filter(goal => {
      if (goal.contribution_mode !== 'fixed') return true;
      const date = String(goal.next_due_date || '').slice(0, 10);
      if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)) return false;
      const [year, month, day] = date.split('-').map(Number);
      const [todayYear, todayMonth, todayDay] = today.split('-').map(Number);
      const days = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(todayYear, todayMonth - 1, todayDay)) / 86400000);
      return days <= 10;
    })
    .sort((a, b) => String((a.contribution_mode === 'fixed' ? a.next_due_date : a.target_date) || '').localeCompare(String((b.contribution_mode === 'fixed' ? b.next_due_date : b.target_date) || '')));
  return <div className="cero-dashboard-overview mx-auto max-w-3xl md:max-w-none">
    <AllocationStatus amount={num(budget.leftToAllocate)} formatCurrency={formatCurrency} to="/plan" className={"cero-overview-allocation mx-auto mb-2 max-w-3xl "+(num(budget.leftToAllocate)<-0.005?"cero-overallocated-warning":"")} style={{order:-2}}/>
    <div className="cero-safe-hero mx-auto w-full max-w-3xl border-b border-border text-center"><Entrance index={0}><SafeCard allocations={allocations} categories={categories} transactions={transactions} recurringTransactions={recurringTransactions} savingsGoals={savingsGoals} allTransactions={allTransactions} currentMonth={currentMonth} formatCurrency={formatCurrency}/></Entrance></div>
    <div className="cero-dashboard-activity contents md:grid md:grid-cols-2 md:gap-4 md:pt-4 lg:grid-cols-2 lg:gap-8">
      <div className="contents">
        <div className="contents md:order-2"><Entrance index={3}><UpcomingBillsPreview recurringTransactions={activeRecurring} scheduledGoals={activeGoals} accounts={accounts} categories={categories} transactions={allTransactions} allocations={allocations} currentMonth={currentMonth} formatCurrency={formatCurrency} limit={3} className="cero-overview-section cero-upcoming-section !rounded-none !border-0 !bg-transparent !shadow-none !backdrop-blur-none !px-0"/></Entrance></div>
        <div className="contents md:order-1"><Entrance index={4}><Recent transactions={transactions} categories={categories} accounts={accounts} recurringTransactions={recurringTransactions} goals={goals} formatCurrency={formatCurrency}/></Entrance></div>
        <div className="cero-overview-accounts hidden lg:block"><Section title="Accounts summary" icon={LayoutDashboard} action={<Action to="/accounts">View all <ChevronRight size={14}/></Action>}>
          {accounts.length ? <dl className="divide-y divide-border/40">{[
            ['Total assets', accounts.filter(a=>a.category==='asset').reduce((sum,a)=>sum+num(a.balance),0)],
            ['Outstanding liabilities', accounts.filter(a=>a.category==='liability').reduce((sum,a)=>sum+Math.abs(num(a.balance)),0)],
          ].map(([label,value])=><div key={label} className="flex items-center justify-between gap-3 py-3 text-sm"><dt>{label}</dt><dd>{hideBalances ? <CurrencyAmount currency={currency} masked /> : <Money value={value} formatCurrency={formatCurrency}/>}</dd></div>)}</dl>:<p className="text-sm text-muted-foreground">No accounts yet.</p>}
        </Section></div>
      </div>
    </div>
  </div>;
}
