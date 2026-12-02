import { categoryFilterOptions } from '@/lib/categoryGroups';
import { WorkspaceTab } from '@/components/shared/WorkspacePrimitives';
import MonthSelector from '@/components/shared/MonthSelector';
import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { invalidateScheduledQueries } from '@/lib/queryInvalidation';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { format, startOfMonth, endOfMonth, startOfYear, endOfYear, subMonths, subYears } from 'date-fns';
import {
  ArrowLeftRight,
  CalendarDays,
  Repeat,
  Search,
  SlidersHorizontal,
  ListChecks,
  Trash2,
  Pencil,
  Target,
  WalletCards,
  X,
} from 'lucide-react';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import EmptyState from '@/components/shared/EmptyState';
import TransactionRow from '@/components/transactions/TransactionRow';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useAccounts,
  useCategories,
  useRecurringTransactions,
  useSavingsGoals,
  useTransactions,
  useAllTransactions,
} from '@/hooks/useBudgetData';
import { useCurrency } from '@/hooks/useCurrency';
import {
  getCurrencyCode as getSharedCurrencyCode,
  getCurrencySymbol as getSharedCurrencySymbol,
  formatCurrencyNumberText,
} from '@/lib/currencies';
import { cn } from '@/lib/utils';


const ADD_TRANSACTION_ROUTE = '/add-transaction';

const getCurrencyCode = (currency) => getSharedCurrencyCode(currency);
const getCurrencySymbol = (currency) => getSharedCurrencySymbol(currency);

const sourceFilters = [
  { value: 'all', label: 'All sources', shortLabel: 'All sources', icon: WalletCards },
  { value: 'regular', label: 'Regular transactions', shortLabel: 'Regular', icon: ArrowLeftRight },
  { value: 'recurring', label: 'Recurring posts', shortLabel: 'Recurring', icon: Repeat },
  { value: 'goal', label: 'Goal contributions', shortLabel: 'Goals', icon: Target },
];

const sortOptions = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'highest', label: 'Highest amount' },
  { value: 'lowest', label: 'Lowest amount' },
];

function formatNumber(value = 0) {
  const number = Number(value || 0);

  return formatCurrencyNumberText(number);
}

function CurrencyAmount({ amount, currency, compact = false, className = '' }) {
  const code = getCurrencyCode(currency);
  const symbol = getCurrencySymbol(currency);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 align-middle whitespace-nowrap leading-none text-current tabular-nums',
        className
      )}
    >
      {code === 'SAR' ? (
        <span
          className={cn(
            'inline-block shrink-0 bg-current align-middle',
            compact ? 'h-[0.8em] w-[0.8em]' : 'h-[0.9em] w-[0.9em]'
          )}
          style={{
            WebkitMask: 'url(/sar.svg) center / contain no-repeat',
            mask: 'url(/sar.svg) center / contain no-repeat',
          }}
        />
      ) : (
        <span className="text-current">{symbol}</span>
      )}

      <span className="tabular-nums">{formatNumber(amount)}</span>
    </span>
  );
}

function isRecurringTransaction(transaction) {
  return Boolean(
    transaction?.source_type === 'recurring' ||
      transaction?.recurring_transaction_id ||
      transaction?.recurring_posted_for_date
  );
}

function isGoalContribution(transaction) {
  return Boolean(
    transaction?.source_type === 'goal' ||
      transaction?.source_type === 'savings_goal' ||
      transaction?.savings_goal_id ||
      transaction?.goal_contribution_id
  );
}

function FilterPill({ active, children, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex min-h-10 min-w-0 items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-medium transition-colors sm:gap-1.5 sm:px-2 sm:text-xs',
        active
          ? 'bg-primary/10 text-primary'
          : 'bg-muted/35 text-muted-foreground hover:bg-muted/60 hover:text-foreground'
      )}
    >
      {Icon && <Icon className="size-4 shrink-0" strokeWidth={2} />}
      <span className="whitespace-nowrap">{children}</span>
    </button>
  );
}

function ActiveFilterChip({ label, onClear }) {
  return (
    <button
      type="button"
      onClick={onClear}
      className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary transition hover:bg-primary/15"
    >
      {label}
      <X className="h-3 w-3" />
    </button>
  );
}

function AdvancedFilterSheet({
  open,
  onOpenChange,
  accounts,
  categories,
  sourceFilter,
  setSourceFilter,
  accountFilter,
  setAccountFilter,
  categoryFilter,
  setCategoryFilter,
  selectedDate,
  setSelectedDate,
  dateMode,
  setDateMode,
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
  sortBy,
  setSortBy,
  onClearAdvanced,
  activeCount,
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          className={cn(
            'h-10 shrink-0 !rounded-md px-3',
            activeCount > 0 && 'bg-primary/10 text-primary hover:bg-primary/15'
          )}
          aria-label="Open transaction options"
        >
          <SlidersHorizontal className="h-4 w-4" />
          {activeCount > 0 && (
            <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
              {activeCount}
            </span>
          )}
        </Button>
      </SheetTrigger>

      <SheetContent
        side="bottom"
        className="flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[1.75rem] border-0 bg-background px-4 pb-[env(safe-area-inset-bottom)] pt-4 shadow-xl sm:mx-auto sm:max-w-xl"
      >
        <SheetHeader className="shrink-0 pb-3 text-left">
          <SheetTitle className="text-lg font-semibold">Transaction options</SheetTitle>
          <SheetDescription className="sr-only">Filter transaction history by source, account, category, date, and sort order.</SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pb-3">
          <section>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Source</label>
            <div className="grid grid-cols-4 gap-1.5">
              {sourceFilters.map((option) => (
                <FilterPill key={option.value} active={sourceFilter === option.value}
                  icon={option.icon} onClick={() => setSourceFilter(option.value)}>
                  {option.value === 'all' ? 'All' : option.shortLabel}
                </FilterPill>
              ))}
            </div>
          </section>

          <section className="grid grid-cols-2 gap-2">
            <div className="min-w-0">
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Account</label>
              <Select value={accountFilter} onValueChange={setAccountFilter}>
                <SelectTrigger className="h-10 w-full rounded-xl bg-muted/35 px-2.5 text-xs">
                  <SelectValue placeholder="All accounts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All accounts</SelectItem>
                  {accounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.name}{account.is_archived ? ' (Archived)' : ''}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0">
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Category</label>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="h-10 w-full rounded-xl bg-muted/35 px-2.5 text-xs">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {categoryFilterOptions(categories).map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </section>

          <section>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Date</label>
            <div className="mb-2 flex flex-wrap gap-2">{[['This month',startOfMonth(new Date()),endOfMonth(new Date())],['Last month',startOfMonth(subMonths(new Date(),1)),endOfMonth(subMonths(new Date(),1))],['Last 3 months',startOfMonth(subMonths(new Date(),2)),endOfMonth(new Date())],['This year',startOfYear(new Date()),endOfYear(new Date())]].map(([label,from,to])=><button key={label} type="button" className="min-h-9 rounded-md border border-border px-2 text-xs" onClick={()=>{setDateMode('range');setDateFrom(format(from,'yyyy-MM-dd'));setDateTo(format(to,'yyyy-MM-dd'));}}>{label}</button>)}</div>
            <div className="grid grid-cols-4 gap-1.5">
              {[['month', 'Month'], ['any', 'Any date'], ['exact', 'Exact'], ['range', 'Range']].map(([value, label]) => (
                <button key={value} type="button" onClick={() => setDateMode(value)}
                  className={cn('h-9 rounded-xl text-xs font-medium', dateMode === value ? 'bg-primary/10 text-primary' : 'bg-muted/35 text-muted-foreground')}>
                  {label}
                </button>
              ))}
            </div>
            {dateMode === 'exact' && <Input aria-label="Exact date" type="date" value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)} className="mt-2 h-10 rounded-xl bg-muted/35 text-xs"/>}
            {dateMode === 'range' && <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="min-w-0"><label className="mb-1 block text-[11px] text-muted-foreground">From</label>
                <Input aria-label="From date" type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} className="h-10 min-w-0 rounded-xl bg-muted/35 px-2 text-xs"/></div>
              <div className="min-w-0"><label className="mb-1 block text-[11px] text-muted-foreground">To</label>
                <Input aria-label="To date" type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} className="h-10 min-w-0 rounded-xl bg-muted/35 px-2 text-xs"/></div>
            </div>}
          </section>
          <section>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Sort by</label>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="h-10 w-full rounded-xl bg-muted/35 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{sortOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </section>
        </div>

        <SheetFooter className="shrink-0 flex-row gap-2 border-t border-border/40 py-3 sm:gap-2">
          <Button type="button" variant="ghost" className="h-10 flex-1 rounded-xl text-muted-foreground"
            onClick={onClearAdvanced}>Clear</Button>
          <Button type="button" className="h-10 flex-[2] rounded-xl"
            onClick={() => onOpenChange(false)}>Show results</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export default function TransactionHistory({ currentMonth, onMonthChange }) {
  const navigate = useNavigate();
  const location=useLocation();
  const openEdit=id=>{if(!id)return;setSwipedId(null);navigate(`/transactions/${encodeURIComponent(id)}/edit`,{state:{returnToOrigin:true}});};
  const queryClient = useQueryClient();
  const deletionLock = useRef(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState('');
  const currency = useCurrency();
  const [params] = useSearchParams();

  const [selectedDate, setSelectedDate] = useState('');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selection, setSelection] = useState({ scope: '', ids: [] });
  const [dateMode, setDateMode] = useState(() => params.get('account') ? 'any' : 'month');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState(()=>params.get('account')||'all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const {
    data: transactions = [],
    isPending: transactionsPending,
    isError: transactionsError,
    refetch: refetchTransactions,
  } = useTransactions(currentMonth);
  const { data: allTransactions = [], isPending: allTransactionsPending, isError: allTransactionsError, refetch: refetchAllTransactions } = useAllTransactions();
  const { data: categories = [] } = useCategories();
  const { data: accounts = [] } = useAccounts(true);
  const { data: recurringTransactions = [] } = useRecurringTransactions();
  const { data: savingsGoals = [] } = useSavingsGoals();

  const recurringById = useMemo(
    () => new Map(recurringTransactions.map((rule) => [rule.id, rule])),
    [recurringTransactions]
  );
  const goalsById = useMemo(
    () => new Map(savingsGoals.map((goal) => [goal.id, goal])),
    [savingsGoals]
  );

  const formatCurrency = (amount) => (
    <CurrencyAmount amount={amount} currency={currency} compact />
  );

  const sourceByValue = useMemo(
    () => Object.fromEntries(sourceFilters.map((option) => [option.value, option])),
    []
  );

  const activeAdvancedCount = [
    sourceFilter !== 'all',
    accountFilter !== 'all',
    categoryFilter !== 'all',
    dateMode === 'any' || (dateMode === "exact" && Boolean(selectedDate)) || (dateMode === "range" && Boolean(dateFrom || dateTo)),
    sortBy !== 'newest',
  ].filter(Boolean).length;

  const activeFilterChips = [
    dateMode==='any'?{key:'any',label:'All dates',onClear:()=>setDateMode('month')}:null,
    sourceFilter !== 'all'
      ? {
          key: 'source',
          label: sourceByValue[sourceFilter]?.shortLabel || 'Source',
          onClear: () => setSourceFilter('all'),
        }
      : null,
    accountFilter !== 'all'
      ? {
          key: 'account',
          label: accounts.find((account) => account.id === accountFilter)?.name || 'Account',
          onClear: () => setAccountFilter('all'),
        }
      : null,
    categoryFilter !== 'all'
      ? {
          key: 'category',
          label:
            categories.find((category) => category.id === categoryFilter)?.name ||
            'Category',
          onClear: () => setCategoryFilter('all'),
        }
      : null,
    dateMode === "exact" && selectedDate
      ? {
          key: 'date',
          label: format(new Date(`${selectedDate}T12:00:00`), 'MMM d'),
          onClear: () => { setSelectedDate(''); setDateMode('month'); },
        }
      : null,
    dateMode === 'range' && (dateFrom || dateTo) ? { key: 'range', label: `${dateFrom || 'Start'} – ${dateTo || 'End'}`, onClear: () => { setDateFrom(''); setDateTo(''); setDateMode('month'); } } : null,
    sortBy !== 'newest'
      ? {
          key: 'sort',
          label: sortOptions.find((option) => option.value === sortBy)?.label || 'Sort',
          onClear: () => setSortBy('newest'),
        }
      : null,
  ].filter(Boolean);

  const accountsById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts]
  );
  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories]
  );
  const searchValue = search.trim().toLowerCase();
  const globalScope = dateMode !== 'month';
  const scopeLabel = dateMode === 'any' ? 'All history' : dateMode === 'exact' ? (selectedDate || 'Any date') : dateMode === 'range' ? `${dateFrom || 'Start'} – ${dateTo || 'End'}` : format(new Date(`${currentMonth}-01T12:00:00`), 'MMMM yyyy');

  const { filtered, grouped, sortedDates, sortedTransactions } = useMemo(() => {
  const visibleTransactions = globalScope ? allTransactions : transactions;
  const filtered = visibleTransactions.filter((transaction) => {
    const category = categoriesById.get(transaction.category_id);
    const fromAccount = accountsById.get(transaction.account_id);
    const toAccount = accountsById.get(transaction.to_account_id);

    const recurring = isRecurringTransaction(transaction);
    const goal = isGoalContribution(transaction);

    const sourceLabels = [
      recurring ? 'recurring bill income post' : '',
      goal ? 'goal contribution savings transfer' : '',
      !recurring && !goal ? 'regular manual' : '',
    ];

    const matchSearch =
      !searchValue ||
      category?.name?.toLowerCase().includes(searchValue) ||
      transaction.note?.toLowerCase().includes(searchValue) ||
      transaction.payee_name?.toLowerCase().includes(searchValue) ||
      fromAccount?.name?.toLowerCase().includes(searchValue) ||
      toAccount?.name?.toLowerCase().includes(searchValue) ||
      transaction.account_name_snapshot?.toLowerCase().includes(searchValue) ||
      transaction.to_account_name_snapshot?.toLowerCase().includes(searchValue) ||
      transaction.type?.toLowerCase().includes(searchValue) ||
      sourceLabels.some((label) => label.includes(searchValue));

    const matchType = filterType === 'all' || transaction.type === filterType;
    const matchDate = dateMode === "range" ? (!dateFrom || transaction.date >= dateFrom) && (!dateTo || transaction.date <= dateTo) : dateMode !== "exact" || !selectedDate || transaction.date === selectedDate;
    const matchAccount =
      accountFilter === 'all' ||
      transaction.account_id === accountFilter ||
      transaction.to_account_id === accountFilter;
    const matchCategory =
      categoryFilter === 'all' || transaction.category_id === categoryFilter || (categoriesById.get(categoryFilter)?.is_group && categoriesById.get(transaction.category_id)?.parent_id===categoryFilter);
    const matchSource =
      sourceFilter === 'all' ||
      (sourceFilter === 'regular' && !recurring && !goal) ||
      (sourceFilter === 'recurring' && recurring) ||
      (sourceFilter === 'goal' && goal);

    return (
      matchSearch &&
      matchType &&
      matchDate &&
      matchAccount &&
      matchCategory &&
      matchSource
    );
  });

  const sortedTransactions = [...filtered].sort((a, b) => {
    if (sortBy === 'oldest') {
      return String(a.date || '').localeCompare(String(b.date || ''));
    }

    if (sortBy === 'highest') {
      return Number(b.amount || 0) - Number(a.amount || 0);
    }

    if (sortBy === 'lowest') {
      return Number(a.amount || 0) - Number(b.amount || 0);
    }

    return String(b.date || '').localeCompare(String(a.date || ''));
  });

  const grouped = sortedTransactions.reduce((groups, transaction) => {
    const transactionDate = transaction.date || 'No Date';

    if (!groups[transactionDate]) groups[transactionDate] = [];

    groups[transactionDate].push(transaction);

    return groups;
  }, {});

  const sortedDates = Object.keys(grouped).sort((a, b) => {
    if (sortBy === 'oldest') return a.localeCompare(b);
    return b.localeCompare(a);
  });
    return { filtered, grouped, sortedDates, sortedTransactions };
  }, [
    transactions, allTransactions, globalScope, dateMode, dateFrom, dateTo, accountsById, categoriesById, searchValue,
    filterType, selectedDate, accountFilter, categoryFilter, sourceFilter, sortBy,
  ]);

  const hasTransactions = sortedDates.length > 0;
  const selectionScope = JSON.stringify([currentMonth, dateMode, dateFrom, dateTo, selectedDate, searchValue, filterType, accountFilter, categoryFilter, sourceFilter]);
  if (selection.scope !== selectionScope) setSelection({ scope: selectionScope, ids: [] });
  const selectedIds = selection.scope === selectionScope ? selection.ids : [];
  const setSelectedIds = update => setSelection(previous => ({ scope: selectionScope, ids: typeof update === 'function' ? update(previous.scope === selectionScope ? previous.ids : []) : update }));
  const selectedRows = sortedTransactions.filter(row => selectedIds.includes(row.id));
  const [swipedId, setSwipedId] = useState(null);
  const [deleteRequest, setDeleteRequest] = useState(null);
  const touchStart = useRef(null);
  const suppressTapUntil=useRef(0);
  const toggleSelection = id => setSelectedIds(ids => {
    const visibleIds = new Set(sortedTransactions.map(row => row.id));
    const visibleSelection = ids.filter(value => visibleIds.has(value));
    return visibleSelection.includes(id) ? visibleSelection.filter(value => value !== id) : [...visibleSelection, id];
  });
  const exitSelection = () => { setSelectionMode(false); setSelectedIds([]); };

  const deletableRows = selectedRows.filter(row => !isRecurringTransaction(row) && !isGoalContribution(row) && !row.goal_id && (!row.source_type || row.source_type === 'manual' || row.source_type === 'regular') && !/^(Account balance adjustment|Debt principal removed:)/i.test(row.note || ''));
  const deleteSelected = async () => {
    const rows = deleteRequest?.rows || [];
    if (!rows.length) return;
    if (deletionLock.current || !rows.length) return;
    if (navigator.onLine === false) { setBulkMessage('Connect to the internet before deleting transactions.'); return; }
    deletionLock.current = true;
    setBulkBusy(true);
    setBulkMessage('');
    const deleted = [];
    try {
      for (const row of rows) {
        const { error } = await supabase.rpc('cero_delete_transaction', { p_transaction_id: row.id });
        if (error) throw error;
        deleted.push(row.id);
      }
      setBulkMessage(`${deleted.length} transactions deleted.`);
    } catch (error) {
      setBulkMessage(`${deleted.length} deleted. ${error.message || 'Deletion failed'}`);
    } finally {
      invalidateScheduledQueries(queryClient);
      setSelectedIds([]);
      setBulkBusy(false);
      setDeleteRequest(null);
      setSwipedId(null);
      deletionLock.current = false;
    }
  };

  const clearAdvancedFilters = () => {
    setSourceFilter('all');
    setAccountFilter('all');
    setCategoryFilter('all');
    setSelectedDate('');
    setDateMode('month');
    setDateFrom('');
    setDateTo('');
    setSortBy('newest');
  };

  const handleMonthChange = (nextMonth) => {
    onMonthChange(nextMonth);
    setSelectedDate('');
  };

  return (
    <div>
      <div className="cero-history-period-row mb-2 flex min-w-0 items-center justify-center"><MonthSelector currentMonth={currentMonth} onChange={nextMonth=>{onMonthChange(nextMonth);setSelectedDate('');setDateMode('month');}} subtitle={null} bare className="max-w-[240px]"/></div>{globalScope&&<p className="mb-1 text-xs text-muted-foreground">{scopeLabel}</p>}
      <div className="cero-history-search mb-2 flex items-center gap-2 animate-child">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            placeholder="Find transactions..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-9 rounded-md pl-9 pr-9"
          />

          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <details className="relative hidden lg:block"><summary className="cursor-pointer list-none rounded-md border border-border px-3 py-2 text-sm">View options</summary><div className="absolute right-0 z-40 mt-2 w-[min(560px,75vw)] space-y-3 rounded-lg border border-border bg-card p-4 shadow-xl"><h3 className="font-semibold">View options</h3><button type="button" className="flex w-full items-center justify-between rounded-md border border-border px-3 py-2 text-sm" onClick={e=>{setSelectionMode(true);e.currentTarget.closest("details").open=false}}>Select transactions <ListChecks className="size-4"/></button><div className="flex flex-wrap gap-2">{[['This month',startOfMonth(new Date()),endOfMonth(new Date())],['Last month',startOfMonth(subMonths(new Date(),1)),endOfMonth(subMonths(new Date(),1))],['Last 3 months',startOfMonth(subMonths(new Date(),2)),endOfMonth(new Date())],['This year',startOfYear(new Date()),endOfYear(new Date())],['Last year',startOfYear(subYears(new Date(),1)),endOfYear(subYears(new Date(),1))],['All dates',null,null]].map(([label,from,to])=><button key={label} className="rounded px-2 py-1 text-sm text-primary hover:bg-muted" onClick={()=>{setDateMode(from?'range':'any');setDateFrom(from?format(from,'yyyy-MM-dd'):'');setDateTo(to?format(to,'yyyy-MM-dd'):'')}}>{label}</button>)}</div><div className="grid grid-cols-2 gap-3"><label className="text-sm">From<Input type="date" value={dateFrom} max={dateTo||undefined} onChange={e=>{setDateMode('range');setDateFrom(e.target.value)}}/></label><label className="text-sm">To<Input type="date" value={dateTo} min={dateFrom||undefined} onChange={e=>{setDateMode('range');setDateTo(e.target.value)}}/></label>{[['Account',accountFilter,setAccountFilter,[{id:'all',name:'All accounts'},...accounts.map(a=>({...a,name:a.is_archived?`${a.name} (Archived)`:a.name}))]],['Category',categoryFilter,setCategoryFilter,[{id:'all',name:'All categories'},...categoryFilterOptions(categories)]],['Source',sourceFilter,setSourceFilter,sourceFilters.map(x=>({id:x.value,name:x.label}))],['Sort',sortBy,setSortBy,sortOptions.map(x=>({id:x.value,name:x.label}))]].map(([label,value,set,options])=><label key={label} className="text-sm">{label}<Select value={value} onValueChange={set}><SelectTrigger aria-label={label}><SelectValue /></SelectTrigger><SelectContent>{options.map(o=><SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent></Select></label>)}</div><div className="flex justify-end gap-2"><Button variant="ghost" onClick={clearAdvancedFilters}>Reset</Button><Button onClick={e=>e.currentTarget.closest('details').open=false}>Done</Button></div></div></details>
        <div className="lg:hidden"><AdvancedFilterSheet
          open={filterSheetOpen}
          onOpenChange={setFilterSheetOpen}
          accounts={accounts}
          categories={categories}
          sourceFilter={sourceFilter}
          setSourceFilter={setSourceFilter}
          accountFilter={accountFilter}
          setAccountFilter={setAccountFilter}
          categoryFilter={categoryFilter}
          setCategoryFilter={setCategoryFilter}
          selectedDate={selectedDate}
          dateMode={dateMode}
          setDateMode={setDateMode}
          dateFrom={dateFrom}
          setDateFrom={setDateFrom}
          dateTo={dateTo}
          setDateTo={setDateTo}
          setSelectedDate={(date) => {
            setSelectedDate(date);
          }}
          sortBy={sortBy}
          setSortBy={setSortBy}
          onClearAdvanced={clearAdvancedFilters}
          activeCount={activeAdvancedCount}
        /></div>
      </div>

      {bulkMessage && <p role="status" className="mb-2 text-xs text-muted-foreground">{bulkMessage}</p>}
      {selectionMode && <div className="mb-2 hidden items-center gap-3 text-sm lg:flex">
        <Button size="icon" variant="ghost" aria-label="Exit selection" onClick={exitSelection}><X className="size-4"/></Button>
        <span aria-live="polite">{selectedRows.length} selected</span>
        <Button size="sm" variant="ghost" onClick={() => setSelectedIds(selectedRows.length === sortedTransactions.length ? [] : sortedTransactions.map(row => row.id))}>{selectedRows.length === sortedTransactions.length ? 'Deselect all' : 'Select all'}</Button>
        <Button size="icon" variant="ghost" aria-label="Delete selected transactions" disabled={bulkBusy || !deletableRows.length} onClick={()=>setDeleteRequest({rows:deletableRows, skipped:selectedRows.length-deletableRows.length})}><Trash2 className="size-5 text-destructive"/></Button>
        {selectedRows.length !== deletableRows.length && <span className="text-xs text-muted-foreground">{selectedRows.length-deletableRows.length} protected — skipped</span>}
      </div>}
      <div className="cero-history-type-toolbar mb-2 w-full min-w-0"><div className="cero-history-tab-baseline"><nav aria-label="Transaction types" className="cero-workplace-tabs flex w-full min-w-0 gap-2 md:gap-5">
        {[['all','All'],['income','Income'],['expense','Expense'],['transfer','Transfer']].map(([value,label]) => (
          <WorkspaceTab key={value} active={filterType === value} onClick={() => setFilterType(value)}>{label}</WorkspaceTab>
        ))}
      </nav></div><p className="cero-history-count pt-1.5 text-xs text-muted-foreground">{filtered.length} transactions</p></div>

      {activeFilterChips.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2 animate-child">
          {activeFilterChips.map((chip) => (
            <ActiveFilterChip
              key={chip.key}
              label={chip.label}
              onClear={chip.onClear}
            />
          ))}
          <button
            type="button"
            onClick={clearAdvancedFilters}
            className="text-xs font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Clear all
          </button>
        </div>
      )}

      {(globalScope ? allTransactionsPending : transactionsPending) ? (
        <div className="animate-child flex min-h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" />
        </div>
      ) : (globalScope ? allTransactionsError : transactionsError) ? (
        <div className="animate-child">
          <EmptyState
            icon={ArrowLeftRight}
            title="Couldn't load transactions"
            description="Your data has not been changed. Check your connection and try again."
            actionLabel="Retry"
            onAction={() => globalScope ? refetchAllTransactions() : refetchTransactions()}
          />
        </div>
      ) : !hasTransactions ? (
        <div className="animate-child">
          <EmptyState
            icon={ArrowLeftRight}
            title="No transactions found"
            description="Try changing the month, search, type, or advanced filters."
            actionLabel="Add Transaction"
            onAction={() => navigate(ADD_TRANSACTION_ROUTE)}
          />
        </div>
      ) : (
        <div>
        <div className="hidden overflow-auto md:block workspace:max-h-[65vh]">
          <table className="cero-transaction-register w-full min-w-[700px] table-fixed border-separate border-spacing-0 text-sm">
            <caption className="sr-only">Transaction history</caption>
            <colgroup>{[12,28,15,17,16,12].map((width,index)=><col key={index} style={{width:width+'%'}}/>)}</colgroup><thead className="sticky top-0 z-10 border-b border-border bg-card text-xs text-muted-foreground"><tr>{['Date','Category & Type','Payee','Account','Memo','Amount'].map((label,index)=><th key={label} scope="col" className={'px-3 py-3 font-medium '+(index===5?'text-right':'text-left')}>{index===0||index===5?<button type="button" className="font-medium hover:text-primary" onClick={()=>setSortBy(index===0?(sortBy==='newest'?'oldest':'newest'):(sortBy==='highest'?'lowest':'highest'))}>{label}{index===0?(sortBy==='newest'?' ↓':sortBy==='oldest'?' ↑':''):(sortBy==='highest'?' ↓':sortBy==='lowest'?' ↑':'')}</button>:label}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">{sortedTransactions.map(transaction => <TransactionRow key={transaction.id} desktopLedger transaction={transaction} category={categoriesById.get(transaction.category_id)} account={accountsById.get(transaction.account_id)} toAccount={accountsById.get(transaction.to_account_id)} recurringRule={recurringById.get(transaction.recurring_transaction_id)} goal={goalsById.get(transaction.savings_goal_id || transaction.goal_id)} formatCurrency={formatCurrency} selectionMode={selectionMode} selected={selectedIds.includes(transaction.id)} onClick={() => selectionMode ? toggleSelection(transaction.id) : openEdit(transaction.id)}/>)}</tbody>
          </table>
        </div>
        <div className="animate-child space-y-2 md:hidden">
          {sortedDates.map((date) => (
            <div
              key={date}
              className="overflow-hidden border-b border-border"
            >
              <div className="border-b border-border/50 px-0 py-1.5">
                <span className="text-xs font-semibold text-muted-foreground">
                  {date !== 'No Date'
                    ? format(new Date(`${date}T12:00:00`), 'EEE, d MMM')
                    : 'No Date'}
                </span>
              </div>

              <div className="divide-y divide-border/50">
                {grouped[date].map((transaction) => (
                  <div key={transaction.id} className="relative overflow-hidden touch-pan-y" onTouchStart={e=>{touchStart.current={id:transaction.id,x:e.touches[0].clientX,y:e.touches[0].clientY};}} onTouchCancel={()=>{touchStart.current=null;}} onTouchEnd={e=>{const start=touchStart.current;touchStart.current=null;if(!start||start.id!==transaction.id)return;const dx=e.changedTouches[0].clientX-start.x,dy=e.changedTouches[0].clientY-start.y;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5){suppressTapUntil.current=Date.now()+350;const direction=dx>0?'edit':'delete';setSwipedId(prev=>prev?.id===transaction.id&&prev.direction!==direction?null:{id:transaction.id,direction});}}}>
                  {swipedId?.id===transaction.id&&swipedId.direction==='edit'&&<button type="button" aria-label="Edit transaction" className="absolute inset-y-0 left-0 flex w-20 flex-col items-center justify-center gap-1 bg-primary text-primary-foreground" onClick={()=>openEdit(transaction.id)}><Pencil className="size-4"/><span className="text-xs">Edit</span></button>}
                  {swipedId?.id===transaction.id&&swipedId.direction==='delete'&&<button type="button" aria-label="Delete transaction" className="absolute inset-y-0 right-0 flex w-20 flex-col items-center justify-center gap-1 bg-destructive text-white" onClick={()=>{setSwipedId(null);setDeleteRequest({rows:[transaction],skipped:0,linked:isRecurringTransaction(transaction)||isGoalContribution(transaction)||Boolean(transaction.goal_id)})}}><Trash2 className="size-4"/><span className="text-xs">Delete</span></button>}
                  <div className="relative bg-background transition-transform duration-150" style={{transform:swipedId?.id===transaction.id?(swipedId.direction==='edit'?'translateX(80px)':'translateX(-80px)'):'none'}}>
                  <TransactionRow
                    transaction={transaction}
                    category={categories.find(
                      (category) => category.id === transaction.category_id
                    )}
                    account={accounts.find(
                      (account) => account.id === transaction.account_id
                    )}
                    toAccount={accounts.find(
                      (account) => account.id === transaction.to_account_id
                    )}
                    recurringRule={recurringById.get(transaction.recurring_transaction_id)}
                    goal={goalsById.get(transaction.savings_goal_id || transaction.goal_id)}
                    formatCurrency={formatCurrency}
                    onClick={() => {if(Date.now()<suppressTapUntil.current)return;openEdit(transaction.id);}}
                  />
                  </div></div>
                ))}
              </div>
            </div>
          ))}
        </div></div>
      )}
      <Dialog open={Boolean(deleteRequest)} onOpenChange={open=>{if(!open&&!deletionLock.current)setDeleteRequest(null);}}>
        <DialogContent><DialogHeader><DialogTitle>Delete {deleteRequest?.rows.length===1?'transaction':'transactions'}?</DialogTitle><DialogDescription>{deleteRequest?.rows.length} transaction(s) will be permanently deleted and balance effects reversed. {deleteRequest?.skipped ? deleteRequest.skipped+' protected transaction(s) will be kept.' : ''} {deleteRequest?.linked ? 'This linked payment may also affect its schedule or goal progress.' : ''}</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" disabled={bulkBusy} onClick={()=>setDeleteRequest(null)}>Cancel</Button><Button variant="destructive" disabled={bulkBusy} onClick={deleteSelected}>{bulkBusy?'Deleting…':'Delete'}</Button></DialogFooter></DialogContent>
      </Dialog>
    </div>
  );
}
