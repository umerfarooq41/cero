import CategoryIcon from '@/components/shared/CategoryIcon';
import { SectionHeading as SharedSectionHeading } from '@/components/shared/WorkspacePrimitives';
import { useMemo, useRef, useState } from 'react';
import { BarChart3, ChartPie, LineChart, Target, ChevronRight } from 'lucide-react';
import { motion, useInView } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  ReferenceDot,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import ReflectCard from './ReflectCard.jsx';
import { CurrencyAmount } from './ReflectSummaryCard.jsx';

const CHART_WRAP_CLASS =
  'w-full min-w-0 select-none [-webkit-tap-highlight-color:transparent] [&_.recharts-wrapper]:outline-none [&_.recharts-wrapper]:select-none [&_.recharts-surface]:outline-none [&_.recharts-surface]:select-none [&_.recharts-layer]:outline-none [&_.recharts-sector]:outline-none [&_.recharts-bar-rectangle]:outline-none [&_.recharts-rectangle]:outline-none [&_.recharts-active-bar]:outline-none [&_.recharts-tooltip-cursor]:hidden [&_.recharts-dot]:outline-none [&_.recharts-active-dot]:hidden [&_svg]:outline-none [&_svg_*]:outline-none [&_*]:focus:outline-none [&_*]:focus-visible:outline-none';

const getChartAnimation = (active) => ({
  isAnimationActive: active,
  animationDuration: active ? 750 : 0,
  animationEasing: 'ease-out',
});

const formatPercent = (value) => {
  if (!Number.isFinite(value)) return '0%';
  return `${Math.round(value)}%`;
};

const THEME_CHART_COLORS = [
  'hsl(var(--primary))',
  'hsl(var(--primary) / 0.86)',
  'hsl(var(--primary) / 0.72)',
  'hsl(var(--primary) / 0.58)',
  'hsl(var(--primary) / 0.42)',
  'hsl(var(--primary) / 0.28)',
];

const getThemeChartColor = (index = 0) =>
  THEME_CHART_COLORS[index % THEME_CHART_COLORS.length];

const SOLID_RECHARTS_TOOLTIP_STYLE = {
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

const tooltipProps = {
  cursor: false,
  allowEscapeViewBox: { x: false, y: false },
  wrapperStyle: {
    zIndex: 9999,
    pointerEvents: 'none',
  },
};

const donutTooltipProps = {
  cursor: false,
  allowEscapeViewBox: { x: false, y: false },
  wrapperStyle: {
    zIndex: 9999,
    pointerEvents: 'none',
  },
};

function TooltipCurrencyValue({ value, currency }) {
  return (
    <CurrencyAmount
      amount={Number(value || 0)}
      currency={currency}
      compact
      className="font-semibold text-popover-foreground"
    />
  );
}


function getDonutTooltipSurfaceStyle(item) {
  const toneColor = item?.color || 'hsl(var(--primary))';

  return {
    backgroundColor: `color-mix(in srgb, ${toneColor} 12%, hsl(var(--popover)) 88%)`,
    borderColor: `color-mix(in srgb, ${toneColor} 24%, hsl(var(--border)) 76%)`,
  };
}

function DonutTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null;

  const item = payload[0]?.payload;
  if (!item) return null;

  const value = Number(item.value || 0);
  const percent = Number(item.percent || 0);

  return (
    <div
      className="rounded-xl border px-3 py-2 shadow-lg"
      style={getDonutTooltipSurfaceStyle(item)}
    >
      <p className="max-w-[170px] truncate text-xs font-bold text-popover-foreground">
        {item.name}
      </p>

      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
        <CurrencyAmount
          amount={value}
          currency={currency}
          compact
          className="font-semibold text-popover-foreground"
        />
        <span className="font-medium tabular-nums">
          {formatPercent(percent)}
        </span>
      </div>
    </div>
  );
}

function RevealChartCard({ children }) {
  const ref = useRef(null);

  const isInView = useInView(ref, {
    once: true,
    amount: 0.25,
    margin: '0px 0px -90px 0px',
  });

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 22, scale: 0.985 }}
      animate={
        isInView
          ? { opacity: 1, y: 0, scale: 1 }
          : { opacity: 0, y: 22, scale: 0.985 }
      }
      transition={{
        duration: 0.5,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="min-w-0 lg:h-full"
    >
      {children(isInView)}
    </motion.div>
  );
}

function ChartShell({ className = '' }) {
  return (
    <div
      className={`${className} flex items-center justify-center rounded-2xl app-card-surface-soft`}
    >
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" />
    </div>
  );
}

function ChartHeading({ icon, title, subtitle }) {
  return <div className="mb-2 min-w-0 text-left"><SharedSectionHeading icon={icon} title={title}/>{subtitle && <p className="mt-1 text-xs leading-4 text-muted-foreground">{subtitle}</p>}</div>;
}

export default function ReflectCharts({
  isYear,
  desktop = false,
  tabbed = false,
  report = 'cash',
  cashFlow,
  spendingBreakdown,
  spendingTrend,
  efficiency,
  expenses = 0,
  plannedExpenses = 0,
  currency,
  tooltipStyle = SOLID_RECHARTS_TOOLTIP_STYLE,
}) {
  const safeCashFlow = Array.isArray(cashFlow) ? cashFlow : [];
  const safeSpendingBreakdown = Array.isArray(spendingBreakdown)
    ? spendingBreakdown
    : [];
  const safeSpendingTrend = Array.isArray(spendingTrend) ? spendingTrend : [];
  const [selectedDay, setSelectedDay] = useState(null);
  const [spendingMode,setSpendingMode]=useState('categories');
  const [expandedGroups,setExpandedGroups]=useState({});
  const [selectedCashFlowIndex, setSelectedCashFlowIndex] = useState(null);
  const [cashTooltipOpen, setCashTooltipOpen] = useState(false);
  const activeCashFlowIndex = selectedCashFlowIndex != null && selectedCashFlowIndex < safeCashFlow.length ? selectedCashFlowIndex : safeCashFlow.length - 1;
  const activeCashFlow = safeCashFlow[activeCashFlowIndex];
  const dailyChartRef = useRef(null);
  const selectDailyAt = (clientX) => {
    const rect = dailyChartRef.current?.getBoundingClientRect();
    if (!rect || safeSpendingTrend.length === 0) return;
    const plotLeft = rect.left + (desktop ? 38 : 70);
    const plotWidth = Math.max(1, rect.width - (desktop ? 46 : 78));
    const ratio = Math.max(0, Math.min(1, (clientX - plotLeft) / plotWidth));
    const index = Math.round(ratio * (safeSpendingTrend.length - 1));
    setSelectedDay(safeSpendingTrend[index].label);
  };

  const safeEfficiency = Number.isFinite(Number(efficiency))
    ? Number(efficiency)
    : 0;

  const safeExpenses = Number.isFinite(Number(expenses)) ? Number(expenses) : 0;
  const safePlannedExpenses = Number.isFinite(Number(plannedExpenses))
    ? Number(plannedExpenses)
    : 0;

  const activeDay = safeSpendingTrend.find(item => item.label === selectedDay);
  const totalTrackedIncome = useMemo(
    () =>
      safeCashFlow.reduce(
        (sum, item) => sum + Number(item.income || 0),
        0
      ),
    [safeCashFlow]
  );

  const totalTrackedExpenses = useMemo(
    () =>
      safeCashFlow.reduce(
        (sum, item) => sum + Number(item.expenses || 0),
        0
      ),
    [safeCashFlow]
  );

  const yearSpendingRatio =
    isYear && totalTrackedIncome > 0
      ? Math.min(
          100,
          Math.round((totalTrackedExpenses / totalTrackedIncome) * 100)
        )
      : 0;

 const roundedBudgetUsage = Math.round(safeEfficiency);
const ringScore = isYear ? yearSpendingRatio : roundedBudgetUsage;

  const ringColor = 'hsl(var(--primary))';

  const totalCategorySpend = useMemo(
    () =>
      safeSpendingBreakdown.reduce(
        (sum, item) => sum + Number(item.value || 0),
        0
      ),
    [safeSpendingBreakdown]
  );

  const groupedSpendingBreakdown = useMemo(() => {
    const sorted=[...safeSpendingBreakdown].filter(x=>Number(x.value)>0).sort((a,b)=>b.value-a.value);
    let rows;
    if(spendingMode==='groups'){
      const groups=new Map();
      for(const item of sorted){
        if(!item.groupId){groups.set('category:'+item.id,{...item,id:'category:'+item.id});continue;}
        const key='group:'+item.groupId;
        if(!groups.has(key))groups.set(key,{id:key,name:item.groupName,color:item.groupColor,icon:item.groupIcon,value:0,children:[]});
        const g=groups.get(key);g.value+=Number(item.value);g.children.push(item);
      }
      rows=[...groups.values()].sort((a,b)=>b.value-a.value);
    } else {
      rows=sorted.slice(0,5);
      if(sorted.length>5)rows.push({id:'other-categories',name:'Other categories',value:sorted.slice(5).reduce((sum,item)=>sum+Number(item.value),0)});
    }
    return rows.map((item,index)=>({...item,color:item.color||getThemeChartColor(index),percent:totalCategorySpend>0?Number(item.value)/totalCategorySpend*100:0}));
  },[safeSpendingBreakdown,totalCategorySpend,spendingMode]);

  return (
    <>
      <div className={(desktop || tabbed) && report !== "cash" ? "hidden" : "mb-3 grid gap-3"}>
        <RevealChartCard>
          {(isVisible) => (
            <ReflectCard className="px-0 py-3 !rounded-none !bg-transparent !shadow-none">
              <ChartHeading
                icon={BarChart3}
                tone="info"
                title={
                  desktop ? (isYear ? 'Monthly cash flow' : 'Cash flow - Recent 12 months') : isYear
                    ? 'Cash Flow - Year by Quarter'
                    : 'Cash Flow - Recent 3 Months'
                }
                subtitle={
                  desktop ? 'Income and expenses by month' : isYear
                    ? 'Income and expenses grouped by quarter'
                    : 'Selected month with the previous two months'
                }
              />

              {desktop && <div className="mb-3 flex gap-5 text-xs text-muted-foreground"><span className="flex items-center gap-2"><i className="size-3 rounded-sm bg-primary"/>Income</span><span className="flex items-center gap-2"><i className="size-3 rounded-sm bg-muted-foreground/75"/>Expenses</span></div>}
              {!desktop && activeCashFlow && <div className="mb-2 flex items-start gap-2">
                <span className="mt-1 h-10 w-1 shrink-0 rounded-full bg-primary" />
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">{activeCashFlow.month} · Cash flow</p>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    <span>Income <span className="font-semibold tabular-nums"><CurrencyAmount amount={activeCashFlow.income} currency={currency} compact /></span></span>
                    <span>Expenses <span className="font-semibold tabular-nums"><CurrencyAmount amount={activeCashFlow.expenses} currency={currency} compact /></span></span>
                  </div>
                </div>
              </div>}
              <div className={`relative ${CHART_WRAP_CLASS} h-52 min-h-[208px] sm:h-60 sm:min-h-[240px] md:h-[280px] lg:h-[300px]`}>
                {isVisible ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={safeCashFlow}
                      onClick={state => { if (Number.isInteger(state?.activeTooltipIndex)) setSelectedCashFlowIndex(state.activeTooltipIndex); }}
                      barGap={6}
                      barCategoryGap={desktop ? "24%" : "32%"}
                      maxBarSize={desktop ? 32 : undefined}
                      margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                    >
                      <CartesianGrid
                        vertical={false}
                        strokeDasharray="3 3"
                        stroke="hsl(var(--border))"
                        opacity={0.55}
                      />

                      <XAxis
                        dataKey="month"
                        axisLine={false}
                        tickLine={false}
                        tick={{
                          fontSize: desktop ? 13 : 11,
                          fill: 'hsl(var(--muted-foreground))',
                        }}
                      />

                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{
                          fontSize: desktop ? 13 : 11,
                          fill: 'hsl(var(--muted-foreground))',
                        }}
                        width={42}
                        tickFormatter={value => {
                          const amount = Number(value);
                          if (!Number.isFinite(amount)) return value;
                          if (Math.abs(amount) >= 1000) return `${Number((amount / 1000).toFixed(1))}k`;
                          return String(amount);
                        }}
                      />

                      <Tooltip
                        {...tooltipProps}
                        cursor={false}
                        content={() => null}
                      />

                      <Bar
                        dataKey="income"
                        fill="hsl(var(--primary))"
                        radius={desktop ? [3,3,0,0] : [8,8,0,0]}
                        activeBar={false}
                        style={{
                          outline: 'none',
                          WebkitTapHighlightColor: 'transparent',
                        }}
                        {...getChartAnimation(isVisible)}
                      >
                        {safeCashFlow.map((item, index) => (
                          <Cell key={item.month || index} fill="hsl(var(--primary))" fillOpacity={desktop ? (index === activeCashFlowIndex ? 1 : 0.82) : (index === activeCashFlowIndex ? 1 : 0.65)} />
                        ))}
                      </Bar>

                      <Bar
                        dataKey="expenses"
                        fill="hsl(var(--primary) / 0.45)"
                        radius={desktop ? [3,3,0,0] : [8,8,0,0]}
                        activeBar={false}
                        style={{
                          outline: 'none',
                          WebkitTapHighlightColor: 'transparent',
                        }}
                        {...getChartAnimation(isVisible)}
                      >
                        {safeCashFlow.map((item, index) => (
                          <Cell key={item.month || index} fill={desktop ? "hsl(var(--muted-foreground))" : "hsl(var(--primary))"} fillOpacity={desktop ? (index === activeCashFlowIndex ? 1 : 0.78) : (index === activeCashFlowIndex ? 0.45 : 0.22)} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartShell className="h-full" />
                )}
                {safeCashFlow.length > 0 && <div className="absolute inset-y-0 right-2 left-[42px] z-10 flex" aria-label="Select cash flow month" onMouseLeave={() => setCashTooltipOpen(false)}>
                  {safeCashFlow.map((item,index) => (
                    <button key={item.month || index} type="button" aria-label={`Show ${item.month} cash flow`}
                      aria-pressed={index === activeCashFlowIndex}
                      onClick={() => { setSelectedCashFlowIndex(index); if (desktop) setCashTooltipOpen(true); }}
                      onFocus={desktop ? () => { setSelectedCashFlowIndex(index); setCashTooltipOpen(true); } : undefined}
                      onBlur={desktop ? () => setCashTooltipOpen(false) : undefined}
                      onMouseEnter={desktop ? () => { setSelectedCashFlowIndex(index); setCashTooltipOpen(true); } : undefined}
                      className="h-full flex-1 cursor-pointer bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" />
                  ))}
                </div>}
                {desktop && cashTooltipOpen && activeCashFlow && <div role="status" className="pointer-events-none absolute top-2 z-20 min-w-[170px] rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg" style={{left: `clamp(42px, ${((activeCashFlowIndex + .5) / safeCashFlow.length) * 100}%, calc(100% - 190px))`}}><p className="mb-2 font-semibold">{activeCashFlow.month}</p><p className="flex justify-between gap-3">Income <CurrencyAmount amount={activeCashFlow.income} currency={currency} compact /></p><p className="mt-1 flex justify-between gap-3">Expenses <CurrencyAmount amount={activeCashFlow.expenses} currency={currency} compact /></p></div>}
              </div>
            </ReflectCard>
          )}
        </RevealChartCard>


      </div>

      <div className={(desktop || tabbed) && report !== "spending" ? "hidden" : "cero-reflect-spending-charts mb-4 grid gap-3 lg:gap-4"}>
        <RevealChartCard>
          {(isVisible) => (
            <ReflectCard className="px-0 py-3 !rounded-none !bg-transparent !shadow-none">
              <ChartHeading
                icon={ChartPie}
                tone="warning"
                title="Spending breakdown"
                subtitle="Share of total tracked expenses"
              />
              <div className="mb-3 flex gap-4 border-b border-border" role="group" aria-label="Spending breakdown view">{['categories','groups'].map(mode=><button type="button" key={mode} aria-pressed={spendingMode===mode} onClick={()=>setSpendingMode(mode)} className={'border-b-2 pb-2 text-sm capitalize '+(spendingMode===mode?'border-primary text-primary font-medium':'border-transparent text-muted-foreground')}>{mode}</button>)}</div>

              {groupedSpendingBreakdown.length > 0 ? (
                <div className="space-y-3">
                  {groupedSpendingBreakdown.map(category => (
                    <div key={category.id || category.name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 flex-1 items-center gap-1.5"><CategoryIcon icon={category.icon||(category.children?'folder':category.id==='other-categories'?'folder':'tag')} color={category.color} size="xs" bare/>{category.children?<button type="button" aria-expanded={!!expandedGroups[category.id]} onClick={()=>setExpandedGroups(old=>({...old,[category.id]:!old[category.id]}))} className="flex min-w-0 flex-1 items-center gap-1 text-left text-foreground hover:text-primary"><span className="min-w-0 truncate">{category.name}</span><ChevronRight className={'size-3 shrink-0 text-muted-foreground '+(expandedGroups[category.id]?'rotate-90':'')}/></button>:<span className="min-w-0 truncate text-foreground">{category.name}</span>}</div>
                        <span className="flex shrink-0 items-center gap-4 font-semibold tabular-nums"><span className="hidden min-w-12 text-right font-normal text-muted-foreground lg:inline">{formatPercent(category.percent)}</span><CurrencyAmount amount={category.value} currency={currency} compact /></span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, category.percent)}%`, backgroundColor: category.color }} />
                      </div>
                      {category.children&&expandedGroups[category.id]&&<div className="space-y-2 border-l border-border pl-3 pt-2">{category.children.map(child=><div key={child.id} className="flex justify-between gap-2 text-xs"><div className="flex min-w-0 flex-1 items-center gap-1.5"><CategoryIcon icon={child.icon||'tag'} color={child.color} size="xs" bare/><span className="min-w-0 truncate text-muted-foreground">{child.name}</span></div><CurrencyAmount amount={child.value} currency={currency} compact/></div>)}</div>}
                    </div>
                  ))}
                  <div className="flex justify-between gap-2 border-t border-border pt-2 text-sm font-semibold"><span>Total spending</span><CurrencyAmount amount={totalCategorySpend} currency={currency} compact/></div>
                </div>
              ) : (
                <div className="py-8 text-center">
                  <p className="text-sm font-medium">No expense data yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Add expenses to see category breakdown.
                  </p>
                </div>
              )}
            </ReflectCard>
          )}
        </RevealChartCard>

        <RevealChartCard>
          {(isVisible) => (
            <ReflectCard className="px-0 py-3 !rounded-none !bg-transparent !shadow-none">
              <ChartHeading
                icon={LineChart}
                tone="info"
                title={
                  isYear
                    ? 'Monthly Spending This Year'
                    : 'Daily Spending This Month'
                }
                subtitle={
                  isYear
                    ? 'Expense movement across the selected year'
                    : 'Daily expense movement in the selected month'
                }
              />

              {safeSpendingTrend.length > 0 ? (
                <>
                {<div className="mb-3 flex min-h-9 items-center gap-2" style={{visibility: activeDay ? "visible" : "hidden"}}>
                  <span className="h-9 w-1 shrink-0 rounded-full bg-primary" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground">{isYear ? activeDay?.label : `Day ${Number(activeDay?.label || 0)}`} · Spent</p>
                    <p className="text-lg font-semibold tabular-nums"><CurrencyAmount amount={activeDay?.amount || 0} currency={currency} compact /></p>
                  </div>
                </div>}
                <div ref={dailyChartRef} className={`relative ${CHART_WRAP_CLASS} h-56 min-h-[224px] sm:h-60 sm:min-h-[240px] md:h-[280px] lg:h-[340px]`}
                  onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); selectDailyAt(event.clientX); }}
                  onPointerMove={event => { if (desktop || event.buttons || event.pressure > 0) selectDailyAt(event.clientX); }}
                  onPointerLeave={() => setSelectedDay(null)} onPointerUp={() => setSelectedDay(null)} onPointerCancel={() => setSelectedDay(null)} onLostPointerCapture={() => setSelectedDay(null)}
                >
                  {isVisible ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={safeSpendingTrend}
                        onMouseMove={state => { if (state?.activePayload?.[0]?.payload?.label) setSelectedDay(state.activePayload[0].payload.label); }}
                        onTouchMove={state => { if (state?.activePayload?.[0]?.payload?.label) setSelectedDay(state.activePayload[0].payload.label); }}
                        margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                      >
                        <CartesianGrid
                          vertical={false}
                          strokeDasharray="3 3"
                          stroke="hsl(var(--border))"
                          opacity={0.55}
                        />

                        <XAxis
                          dataKey="label"
                          minTickGap={desktop ? 18 : 12}
                          axisLine={false}
                          tickLine={false}
                          tick={{
                            fontSize: desktop ? 13 : 11,
                            fill: 'hsl(var(--muted-foreground))',
                          }}
                        />

                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{
                            fontSize: desktop ? 13 : 11,
                            fill: 'hsl(var(--muted-foreground))',
                          }}
                          width={38}
                        />

                        <Tooltip
                          {...tooltipProps}
                          cursor={false}
                          content={() => null}
                        />
                        {activeDay && (
                          <>
                            <ReferenceDot
                              x={activeDay.label}
                              y={Number(activeDay.amount || 0)}
                              r={5.5}
                              fill="hsl(var(--primary))"
                              stroke="hsl(var(--card))"
                              strokeWidth={2}
                              ifOverflow="visible"
                            />
                          </>
                        )}

                        <Area
                          type="monotone"
                          dataKey="amount"
                          stroke="hsl(var(--primary))"
                          fill="hsl(var(--primary))"
                          fillOpacity={0.14}
                          strokeWidth={2.5}
                          activeDot={false}
                          dot={false}
                          style={{
                            outline: 'none',
                            WebkitTapHighlightColor: 'transparent',
                          }}
                          {...getChartAnimation(isVisible)}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartShell className="h-full" />
                  )}
                  <div className="absolute inset-0 z-10 touch-pan-y lg:cursor-crosshair" onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); selectDailyAt(event.clientX); }} onPointerMove={event => { if (desktop || event.buttons || event.pressure > 0) selectDailyAt(event.clientX); }} />
                </div>
                </>
              ) : (
                <div className="py-8 text-center">
                  <p className="text-sm font-medium">No spending data yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Expense transactions will appear here.
                  </p>
                </div>
              )}
            </ReflectCard>
          )}
        </RevealChartCard>
      </div>
    </>
  );
}