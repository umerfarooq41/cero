import { WorkspaceTab, SectionHeading } from '@/components/shared/WorkspacePrimitives';
import { useMemo, useState } from 'react';
import NetWorthTrend from '@/components/reflect/NetWorthTrend';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { format, subMonths } from 'date-fns';
import { Link } from 'react-router-dom';
import { filterTransactionsByBudgetMonth } from '@/lib/budgetLogic';
import {
  AlertTriangle,
  BarChart3,
  Lightbulb,
  CreditCard,
  PiggyBank,
  Brain,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';

import ReflectPeriodSelector from '@/components/reflect/ReflectPeriodSelector.jsx';
import ReflectSummaryCards, {
  CurrencyAmount,
  InlineMoney,
} from '@/components/reflect/ReflectSummaryCard.jsx';
import ReflectCharts from '@/components/reflect/ReflectCharts.jsx';
import ReflectDeepAnalysis from '@/components/reflect/ReflectDeepAnalysis.jsx';

import {
  useAccounts,
  useAllTransactions,
  useAllocations,
  useBudgetSummary,
  useCategories,
  useRecurringTransactions,
  useSavingsGoals,
  useTransactionsForMonths,
  useUserSettings,
  useYearBudgetSummary,
} from '@/hooks/useBudgetData';
import { useCurrency } from '@/hooks/useCurrency';
import { buildPlanTotals } from '@/lib/planData';
import { getGoalFundingTotals } from '@/lib/goals';
import useReflectAnalysis from '@/hooks/useReflectAnalysis.js';

const tooltipStyle = {
  background: 'var(--app-recharts-tooltip-bg)',
  backgroundColor: 'hsl(var(--popover) / 0.98)',
  border: '1px solid var(--app-recharts-tooltip-border)',
  borderRadius: '14px',
  boxShadow: 'var(--app-recharts-tooltip-shadow)',
  color: 'hsl(var(--popover-foreground))',
  fontSize: '12px',
  opacity: 1,
  backdropFilter: 'none',
};

const safeNumber = (value) => Number(value || 0);

const clampPercent = (value) =>
  Math.max(0, Math.min(Number.isFinite(Number(value)) ? Number(value) : 0, 100));

const formatPercent = (value) => `${Math.round(safeNumber(value))}%`;

function MoneyMetric({ amount, currency, signed = false }) {
  const value = safeNumber(amount);
  const sign = signed && value > 0 ? '+' : signed && value < 0 ? '-' : '';

  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
      {sign && <span>{sign}</span>}
      <CurrencyAmount amount={Math.abs(value)} currency={currency} compact />
    </span>
  );
}

function MoneyText({ amount, currency, signed = false }) {
  return (
    <InlineMoney>
      <MoneyMetric amount={amount} currency={currency} signed={signed} />
    </InlineMoney>
  );
}

function getPeriodProgress(selectedYear, selectedMonth, isYear) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const yearNumber = Number(selectedYear || currentYear);

  if (isYear) {
    if (yearNumber < currentYear) return 100;
    if (yearNumber > currentYear) return 0;

    return clampPercent((currentMonth / 12) * 100);
  }

  const monthNumber = Number(selectedMonth || currentMonth);
  const selectedPeriodIndex = yearNumber * 12 + monthNumber;
  const currentPeriodIndex = currentYear * 12 + currentMonth;
  const daysInMonth = new Date(yearNumber, monthNumber, 0).getDate();

  if (selectedPeriodIndex < currentPeriodIndex) return 100;
  if (selectedPeriodIndex > currentPeriodIndex) return 0;

  return clampPercent((now.getDate() / daysInMonth) * 100);
}

function getToneFromSavingsRate(rate) {
  if (rate >= 20) return 'good';
  if (rate >= 5) return 'warning';
  return rate < 0 ? 'bad' : 'warning';
}

function getBudgetTone(usedPercent, progressPercent, hasPlan) {
  if (!hasPlan) return 'info';
  if (usedPercent <= progressPercent + 5) return 'good';
  if (usedPercent <= progressPercent + 15) return 'warning';
  return 'bad';
}

function buildReflectInsights({
  isYear,
  selectedYear,
  selectedMonth,
  currency,
  income,
  expenses,
  trackedSavings,
  trackedDebt,
  plannedExpenses,
  totalPlannedOutflow,
  totalTrackedOutflow,
  netCashFlow,
  savingsRate,
  topCategory,
}) {
  const periodName = isYear ? 'year' : 'month';
  const periodLabel = isYear ? 'Yearly' : 'Monthly';
  const progressPercent = getPeriodProgress(selectedYear, selectedMonth, isYear);
  const hasIncome = income > 0;
  const cashFlowPositive = netCashFlow >= 0;

  const topCategoryPercent =
    topCategory && expenses > 0
      ? Math.round((safeNumber(topCategory.value) / expenses) * 100)
      : 0;

  const monthlyBudgetUsedPercent =
    plannedExpenses > 0 ? clampPercent((expenses / plannedExpenses) * 100) : 0;

  const yearlyPlanUsedPercent =
    totalPlannedOutflow > 0
      ? clampPercent((totalTrackedOutflow / totalPlannedOutflow) * 100)
      : 0;

  const monthlyBudgetRemaining = plannedExpenses - expenses;
  const yearlyPlanRemaining = totalPlannedOutflow - totalTrackedOutflow;

  const budgetTone = isYear
    ? getBudgetTone(yearlyPlanUsedPercent, progressPercent, totalPlannedOutflow > 0)
    : getBudgetTone(monthlyBudgetUsedPercent, progressPercent, plannedExpenses > 0);

  return [
    {
      icon: cashFlowPositive ? TrendingUp : TrendingDown,
      title: `${periodLabel} Operating Cash Flow`,
      metric: <MoneyMetric amount={netCashFlow} currency={currency} signed />,
      text: cashFlowPositive ? (
        <>
          Income exceeded expenses by{' '}
          <MoneyText amount={netCashFlow} currency={currency} /> this {periodName}.
        </>
      ) : (
        <>
          Expenses exceeded income by{' '}
          <MoneyText amount={Math.abs(netCashFlow)} currency={currency} /> this{' '}
          {periodName}.
        </>
      ),
      tone: cashFlowPositive ? 'good' : 'bad',
    },
    isYear
      ? {
          icon: Wallet,
          title: 'Yearly Plan Pace',
          metric:
            totalPlannedOutflow > 0
              ? `${Math.round(yearlyPlanUsedPercent)}% used`
              : 'No plan',
          text:
            totalPlannedOutflow > 0 ? (
              <>
                Recorded outflows: 
                <MoneyText amount={totalTrackedOutflow} currency={currency} /> of{' '}
                <MoneyText amount={totalPlannedOutflow} currency={currency} />.
              </>
            ) : (
              'Add yearly or monthly plans first, then Reflect can compare actual usage against your full-year target.'
            ),
          tone: budgetTone,
        }
      : {
          icon: monthlyBudgetRemaining >= 0 ? Wallet : AlertTriangle,
          title: 'Monthly Expense Plan',
          metric:
            plannedExpenses > 0 ? (
              monthlyBudgetRemaining >= 0 ? (
                <MoneyMetric amount={monthlyBudgetRemaining} currency={currency} />
              ) : (
                'Over'
              )
            ) : (
              'No plan'
            ),
          text:
            plannedExpenses > 0 ? (
              monthlyBudgetRemaining >= 0 ? (
                <>
                  Remaining expense budget: 
                  <MoneyText amount={monthlyBudgetRemaining} currency={currency} />{' '}
                  of{' '}
                  <MoneyText amount={plannedExpenses} currency={currency} />.
                </>
              ) : (
                <>
                  Over the monthly expense budget by{' '}
                  <MoneyText
                    amount={Math.abs(monthlyBudgetRemaining)}
                    currency={currency}
                  />
                  .
                </>
              )
            ) : (
              'Add an expense plan for this month to measure budget pace and remaining spending room.'
            ),
          tone: monthlyBudgetRemaining < 0 ? 'bad' : budgetTone,
        },
    {
      icon: topCategory ? CreditCard : Brain,
      title: topCategory ? 'Largest Spending Category' : 'No Spending Yet',
      metric: topCategory ? (
        <MoneyMetric amount={topCategory.value} currency={currency} />
      ) : (
        '0'
      ),
      text: topCategory ? (
        <>
          {topCategory.name} accounts for {topCategoryPercent}% of this {periodName}'s expenses.
        </>
      ) : (
        `No expense category has been recorded for this ${periodName} yet; category insights will appear after transactions are added.`
      ),
      tone:
        topCategoryPercent >= 50
          ? 'warning'
          : topCategoryPercent >= 35
            ? 'info'
            : topCategory
              ? 'default'
              : 'good',
    },
    {
      icon: PiggyBank,
      title: `${periodLabel} Savings & Debt Rate`,
      metric: hasIncome ? formatPercent(savingsRate) : 'No income',
      text: hasIncome ? (
        <>
          Savings and debt payments total {formatPercent(savingsRate)} of income: 
          <MoneyText amount={trackedSavings} currency={currency} /> saved, 
          <MoneyText amount={trackedDebt} currency={currency} /> paid toward debt.
        </>
      ) : (
        `Add income transactions to calculate the ${periodName} savings and debt allocation rate.`
      ),
      tone: hasIncome ? getToneFromSavingsRate(savingsRate) : 'info',
    },
    {
      icon: isYear ? BarChart3 : AlertTriangle,
      title: isYear ? 'Year Progress Check' : 'Budget Usage Check',
      metric: isYear
        ? `${Math.round(progressPercent)}% passed`
        : plannedExpenses > 0
          ? `${Math.round(monthlyBudgetUsedPercent)}% used`
          : 'No plan',
      text: isYear ? (
        totalPlannedOutflow > 0 ? (
          <>
            Year {Math.round(progressPercent)}% complete; plan usage 
            {Math.round(yearlyPlanUsedPercent)}%; remaining 
            <MoneyText amount={yearlyPlanRemaining} currency={currency} />.
          </>
        ) : (
          'Year progress is visible now; add plan data to compare yearly time passed against planned usage.'
        )
      ) : plannedExpenses > 0 ? (
        <>
          Expenses have used {Math.round(monthlyBudgetUsedPercent)}% of this month's budget.
        </>
      ) : (
        'Monthly budget usage starts after adding an expense plan for the selected month.'
      ),
      tone: isYear ? budgetTone : plannedExpenses > 0 ? budgetTone : 'info',
    },
  ];
}

export default function DashboardReflect() {
  const today = new Date();

  const [selectedYear, setSelectedYear] = useState(format(today, 'yyyy'));
  const [selectedMonth, setSelectedMonth] = useState(format(today, 'MM'));
  const [periodMode, setPeriodMode] = useState('month');

  const desktop = useResponsiveLayout() !== 'mobile';
  const [report, setReport] = useState('summary');
  const currency = useCurrency();

  const { data: categories = [] } = useCategories();
  const { data: allTransactions = [], isSuccess: historyReady } = useAllTransactions();
  const { data: accounts = [], isSuccess: accountsReady } = useAccounts();
  const { data: historyAccounts = [], isSuccess: historyAccountsReady } = useAccounts(true);
  const { data: settings = {} } = useUserSettings();
  const { data: savingsGoals = [] } = useSavingsGoals();
  const { data: recurringTransactions = [] } = useRecurringTransactions();

  const isYearView = periodMode === 'year';
  const analysisMonth = isYearView ? 'all' : selectedMonth;

  const currentMonthKey = isYearView
    ? null
    : `${selectedYear}-${selectedMonth}`;

  const monthBudget = useBudgetSummary(currentMonthKey);
  const yearBudget = useYearBudgetSummary(selectedYear);
  const { data: monthAllocations = [] } = useAllocations(currentMonthKey);

  const analysisMonths = useMemo(() => {
    if (isYearView) {
      return Array.from(
        { length: 12 },
        (_, index) => `${selectedYear}-${String(index + 1).padStart(2, '0')}`
      );
    }

    const selectedDate = new Date(
      Number(selectedYear),
      Number(selectedMonth) - 1,
      1
    );

    const count = desktop ? 12 : 3;
    return Array.from({ length: count }, (_, index) => {
      const date = new Date(
        selectedDate.getFullYear(),
        selectedDate.getMonth() - (count - 1 - index),
        1
      );
      return format(date, 'yyyy-MM');
    });
  }, [isYearView, selectedMonth, selectedYear, desktop]);

  const { data: analysisTransactions = [] } =
    useTransactionsForMonths(analysisMonths);

  const reflectGoals = useMemo(() => {
    if (!historyReady) return savingsGoals;
    const { fundedByGoal } = getGoalFundingTotals(allTransactions);
    return savingsGoals.map(goal => ({
      ...goal,
      funded_amount: Math.max(0, Number(goal.starting_amount || 0) + Number(fundedByGoal[goal.id] || 0)),
    }));
  }, [savingsGoals, allTransactions, historyReady]);

  const monthTransactions = monthBudget.transactions || [];

  const monthPlanTotals = useMemo(
    () =>
      currentMonthKey
        ? buildPlanTotals({
            allocations: monthAllocations,
            categories,
            savingsGoals,
            recurringTransactions,
            allTransactions,
            transactions: monthTransactions,
            currentMonth: currentMonthKey,
          })
        : null,
    [
      allTransactions,
      categories,
      currentMonthKey,
      monthAllocations,
      monthTransactions,
      recurringTransactions,
      savingsGoals,
    ]
  );

  const reflectBudget = useMemo(() => {
    if (isYearView || !monthPlanTotals) return yearBudget;

    return {
      ...monthBudget,
      transactions: monthTransactions,
      totalPlannedIncome: monthPlanTotals.income,
      totalPlannedExpenses: monthPlanTotals.expense,
      totalPlannedSavings: monthPlanTotals.savings,
      totalPlannedDebt: monthPlanTotals.debt,
      assignablePlannedDebt: monthPlanTotals.assignableDebt,
      leftToAllocate: monthPlanTotals.leftToAllocate,
    };
  }, [isYearView, monthBudget, monthPlanTotals, monthTransactions, yearBudget]);

  const analysis = useReflectAnalysis({
    selectedYear,
    desktopTimeline: desktop,
    selectedMonth: analysisMonth,
    allTransactions: analysisTransactions,
    periodTransactions: isYearView ? undefined : monthTransactions,
    accounts,
    categories,
    recurringTransactions,
    budget: reflectBudget,
    categoryAllocations: monthAllocations,
    settings,
  });

  const {
    isYear,
    periodTransactions,
    income,
    expenses,
    trackedSavings,
    trackedDebt,
    plannedIncome,
    plannedExpenses,
    plannedSavings,
    plannedDebt,
    totalPlannedOutflow,
    totalTrackedOutflow,
    leftToAllocate,
    netCashFlow,
    netWorth,
    totalAssets,
    totalLiabilities,
    savingsRate,
    spendingBreakdown,
    cashFlow,
    spendingTrend,
    topCategory,
  } = analysis;

  const previousMonth = format(subMonths(new Date(Number(selectedYear), Number(selectedMonth)-1, 1),1),'yyyy-MM');
  const previousRows = filterTransactionsByBudgetMonth(allTransactions, previousMonth, settings);
  const previousIncome = previousRows.filter(t=>t.type==='income').reduce((sum,t)=>sum+safeNumber(t.amount),0);
  const previousExpenses = previousRows.filter(t=>t.type==='expense').reduce((sum,t)=>sum+safeNumber(t.amount),0);
  const topExpenses = periodTransactions.filter(t=>t.type==='expense').sort((a,b)=>safeNumber(b.amount)-safeNumber(a.amount)).slice(0,5);
  const insights = useMemo(
    () =>
      buildReflectInsights({
        isYear,
        selectedYear,
        selectedMonth: analysisMonth,
        currency,
        income,
        expenses,
        trackedSavings,
        trackedDebt,
        plannedExpenses,
        totalPlannedOutflow,
        totalTrackedOutflow,
        netCashFlow,
        savingsRate,
        topCategory,
      }),
    [
      isYear,
      selectedYear,
      analysisMonth,
      currency,
      income,
      expenses,
      trackedSavings,
      trackedDebt,
      plannedExpenses,
      totalPlannedOutflow,
      totalTrackedOutflow,
      netCashFlow,
      savingsRate,
      topCategory,
    ]
  );

  return (
    <>
      <div className="cero-reflect-toolbar"><div className="cero-reflect-period-wrap animate-child">
        <ReflectPeriodSelector
          year={selectedYear}
          month={analysisMonth}
          periodMode={periodMode}
          onPeriodModeChange={setPeriodMode}
          onYearChange={setSelectedYear}
          onMonthChange={setSelectedMonth}
        />
      </div>

      <nav aria-label="Reflect reports" className="cero-workplace-tabs mb-1 lg:mb-4 flex gap-3 overflow-x-auto whitespace-nowrap border-b border-border lg:sticky lg:top-0 lg:z-20 lg:gap-5 lg:bg-background">{[['summary','Summary'],['spending','Spending'],['goals','Goals']].map(([key,label]) => <WorkspaceTab key={key} active={report === key} onClick={() => setReport(key)}>{label}</WorkspaceTab>)}</nav></div>
      <div className="cero-reflect-report-content" data-report={report}>
      <div className={!['summary','spending'].includes(report) ? 'hidden' : 'animate-child cero-reflect-budget-wrap'}>
        <ReflectSummaryCards
          section={report === 'spending' ? 'budget' : 'summary'}
          desktop={desktop}
          isYear={isYear}
          selectedYear={selectedYear}
          selectedMonth={analysisMonth}
          income={income}
          expenses={expenses}
          trackedSavings={trackedSavings}
          trackedDebt={trackedDebt}
          plannedIncome={plannedIncome}
          plannedExpenses={plannedExpenses}
          plannedSavings={plannedSavings}
          plannedDebt={plannedDebt}
          totalPlannedOutflow={totalPlannedOutflow}
          totalTrackedOutflow={totalTrackedOutflow}
          netCashFlow={netCashFlow}
          netWorth={netWorth}
          totalAssets={totalAssets}
          totalLiabilities={totalLiabilities}
          savingsRate={savingsRate}
          currency={currency}
        />
      </div>

      <div className={!['summary','spending'].includes(report) ? 'hidden' : 'animate-child cero-reflect-charts-wrap'}>
        <ReflectCharts
          desktop={desktop}
          tabbed
          report={report === 'summary' ? 'cash' : report}
          isYear={isYear}
          cashFlow={cashFlow}
          spendingBreakdown={spendingBreakdown}
          spendingTrend={spendingTrend}
          efficiency={
            plannedExpenses > 0 ? clampPercent((expenses / plannedExpenses) * 100) : 0
          }
          expenses={expenses}
          plannedExpenses={plannedExpenses}
          leftToAllocate={leftToAllocate}
          currency={currency}
          tooltipStyle={tooltipStyle}
        />
      </div>

      {report === "summary" && <div className="cero-reflect-net-worth"><NetWorthTrend accounts={historyAccounts} transactions={allTransactions} ready={historyReady&&accountsReady&&historyAccountsReady} currency={currency} netWorth={netWorth} totalAssets={totalAssets} totalLiabilities={totalLiabilities}/><dl className="hidden lg:block space-y-2 pt-4 text-sm">{[["Total assets",totalAssets],["Total liabilities",totalLiabilities]].map(([label,value])=><div key={label} className="flex justify-between"><dt>{label}</dt><dd><CurrencyAmount amount={value} currency={currency}/></dd></div>)}</dl></div>}
      {report==='summary' && !isYear && <section className="hidden lg:block space-y-3"><SectionHeading title="Change vs previous month"/>{historyReady && previousRows.length ? <dl className="space-y-2 text-sm">{[['Income',income-previousIncome],['Expenses',expenses-previousExpenses],['Operating cash flow',netCashFlow-(previousIncome-previousExpenses)]].map(([label,value])=><div key={label} className="flex justify-between"><dt>{label}</dt><dd><MoneyMetric amount={value} currency={currency} signed/></dd></div>)}</dl>:<p className="text-sm text-muted-foreground">No previous month records available.</p>}</section>}
      {report==='spending' && <section className="hidden lg:block cero-top-expenses space-y-3"><SectionHeading title="Top expenses"/>{topExpenses.length ? topExpenses.map(t=><Link key={t.id} to={`/transactions/${t.id}/edit`} className="flex justify-between gap-3 border-b border-border/40 py-2 text-sm"><span>{t.payee || t.description || categories.find(c=>c.id===t.category_id)?.name || 'Expense'}<span className="block text-xs text-muted-foreground">{t.date}</span></span><CurrencyAmount amount={t.amount} currency={currency}/></Link>):<p className="text-sm text-muted-foreground">No expenses recorded.</p>}</section>}
      <div className={report !== 'goals' ? 'hidden' : 'animate-child'}>
        <ReflectDeepAnalysis
          isYear={isYear}
          selectedYear={selectedYear}
          selectedMonth={isYear ? selectedMonth : analysisMonth}
          goals={reflectGoals}
          allocations={isYear ? [] : monthAllocations}
          goalTransactions={periodTransactions}
          currency={currency}
        />
      </div>

      <div className={report !== 'spending' ? 'hidden' : 'animate-child cero-reflect-insights-wrap'}>
        <section className="overflow-hidden px-0 py-3" aria-label="Financial insights">
          <div className="mb-2"><SectionHeading title="Insights" icon={Lightbulb}/></div>
          {insights.map((insight, index) => {
            const Icon = insight.icon;
            const metricTone = insight.tone === 'good'
              ? 'text-[hsl(var(--success))] bg-[hsl(var(--success)/0.08)]'
              : insight.tone === 'bad'
                ? 'text-destructive bg-destructive/10'
                : insight.tone === 'warning'
                  ? 'text-amber-600 bg-amber-500/10'
                  : 'text-primary bg-primary/10';
            return (
              <div key={`${isYear ? 'year' : 'month'}-${insight.title}`}
                className={`py-2 ${index > 0 ? 'border-t border-border/60' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {Icon && <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />}
                    <h4 className="text-xs font-semibold leading-5 text-foreground">{insight.title}</h4>
                  </div>
                  {insight.metric && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${metricTone}`}>{insight.metric}</span>}
                </div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{insight.text}</p>
              </div>
            );
          })}
        </section>
      </div>
      </div>
    </>
  );
}