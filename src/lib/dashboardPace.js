// Shared, pure discretionary-spending calculation for the dashboard.
const number = v => Number.isFinite(Number(v)) ? Number(v) : 0;
const money = v => Math.round((v + Number.EPSILON) * 100) / 100;
const pad = v => String(v).padStart(2, '0');
export const toLocalIsoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function calculateDiscretionaryPace({ allocations = [], transactions = [], plannedExpenseBudget, now = new Date(), currentMonth }) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(currentMonth))) return null;
  const [year, month] = currentMonth.split('-').map(Number);
  const plannedByCategory = new Map();
  for (const a of allocations) {
    if (!a.category_id || number(a.planned_amount) <= 0) continue;
    plannedByCategory.set(a.category_id, (plannedByCategory.get(a.category_id) || 0) + number(a.planned_amount));
  }
  const budget = money(plannedExpenseBudget ?? allocations.reduce((sum, a) => sum + Math.max(0, number(a.planned_amount)), 0));
  const recurringPlans = new Map();
  for (const a of allocations) if (a.source_type === 'recurring' && a.source_id) recurringPlans.set(a.source_id, (recurringPlans.get(a.source_id) || 0) + Math.max(0, number(a.planned_amount)));
  const recurringPaid = new Map();
  let reservedPaidToday = 0;
  if (budget <= 0 && !transactions.some(t => t.type === 'expense' && String(t.date || '').slice(0, 7) === currentMonth && String(t.date || '').slice(0, 10) <= toLocalIsoDate(now))) return null;
  const today = toLocalIsoDate(now);
  const spentByCategory = new Map();
  let spent = 0, spentToday = 0;
  const spentByDay = new Map();
  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    const date = String(t.date || '').slice(0, 10);
    // Never count missing, future or out-of-month dates as actual spending.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.slice(0, 7) !== currentMonth || date > today) continue;
    const amount = Math.max(0, number(t.amount));
    if (!amount) continue;
    spent += amount;
    const dayNumber=Number(date.slice(8,10));
    spentByDay.set(dayNumber,(spentByDay.get(dayNumber)||0)+amount);
    spentByCategory.set(t.category_id, (spentByCategory.get(t.category_id) || 0) + amount);
    if (date === today) spentToday += amount;
    const rule = t.recurring_transaction_id;
    if (recurringPlans.has(rule)) {
      const previous = recurringPaid.get(rule) || 0;
      recurringPaid.set(rule, previous + amount);
    }
  }
  spent = money(spent);
  spentToday = money(spentToday);
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthStart = new Date(year, month - 1, 1);
  const inMonth = now.getFullYear() === year && now.getMonth() + 1 === month;
  const futureMonth = now < monthStart;
  const day = inMonth ? now.getDate() : futureMonth ? 0 : daysInMonth;
  const daysRemaining = inMonth ? daysInMonth - day + 1 : futureMonth ? daysInMonth : 0;
  const outstandingBills = money([...recurringPlans].reduce((sum, [id, planned]) => sum + Math.max(0, planned - (recurringPaid.get(id) || 0)), 0));
  for (const [id, planned] of recurringPlans) {
    const paidToday = transactions.filter(t => t.type === 'expense' && t.recurring_transaction_id === id && String(t.date || '').slice(0, 10) === today && today.slice(0, 7) === currentMonth).reduce((sum, t) => sum + Math.max(0, number(t.amount)), 0);
    const paidBefore = Math.max(0, (recurringPaid.get(id) || 0) - paidToday);
    reservedPaidToday += Math.min(paidToday, Math.max(0, planned - paidBefore));
  }
  const flexibleSpentToday = money(spentToday - reservedPaidToday);
  const beforeToday = money(spent - spentToday);
  const flexibleBeforeToday = money(budget - beforeToday - outstandingBills - reservedPaidToday);
  const allowance = daysRemaining ? Math.max(0, flexibleBeforeToday) / daysRemaining : 0;
  const leftToday = inMonth ? Math.max(0, allowance - flexibleSpentToday) : 0;
  const averageDaily = spent / Math.max(1, day);
  const projected = averageDaily * daysInMonth;
  const difference = projected - budget;
  const tolerance = Math.max(1, budget * 0.025);
  const overBudget = spent > budget + 0.005;
  const categories = [...plannedByCategory].map(([categoryId, planned]) => {
    const categorySpent = money(spentByCategory.get(categoryId) || 0);
    return { categoryId, planned: money(planned), spent: categorySpent,
      remaining: money(planned - categorySpent), percentUsed: categorySpent / planned * 100,
      shareOfSpend: spent ? categorySpent / spent * 100 : 0 };
  }).sort((a, b) => b.spent - a.spent || String(a.categoryId).localeCompare(String(b.categoryId)));
  const top = categories[0];
  let cumulative=0;
  const paceSeries=Array.from({length:daysInMonth+1},(_,d)=>{ cumulative+=spentByDay.get(d)||0; return {day:d,ideal:money(budget*d/daysInMonth),actual:d<=day?money(cumulative):null}; });
  return { budget, spent, spentToday, remaining: money(budget - spent), outstandingBills, flexibleSpentToday, flexibleBeforeToday, reservedPaidToday,
    allowance, leftToday, averageDaily, projected, difference, daysRemaining, daysInMonth, day,
    overBudget, status: overBudget ? 'overBudget' : difference > tolerance ? 'over' : difference < -tolerance ? 'under' : 'track',
    spentPct: budget > 0 ? Math.min(100, spent / budget * 100) : spent > 0 ? 100 : 0,
    timePct: Math.min(100, day / daysInMonth * 100),
    paceSeries, categories, topDriver: top?.spent > 0 ? { categoryId: top.categoryId, spent: top.spent, share: top.shareOfSpend } : null };
}
