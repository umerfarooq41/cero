import { usePayees } from '@/components/transactions/PayeeManager';
import {EditorInput} from '@/components/shared/EditorPrimitives';
import {Calendar as RowCalendar, Clock as RowClock, FileText as RowNote, Banknote as RowMoney} from 'lucide-react';
import EditorTypeTabs from '@/components/shared/EditorTypeTabs';
import {ArrowDownLeft as TypeIncome,ArrowUpRight as TypeExpense,ArrowLeftRight as TypeDebt} from 'lucide-react';
import {EditorPalette,EditorField} from '@/components/shared/EditorPrimitives';
import CompactChoiceChip from '@/components/shared/CompactChoiceChip';
import { Switch } from '@/components/ui/switch';
import { EditorChoice, EditorAmount } from './EditorFields';
import { ChevronDown } from 'lucide-react';
import { groupCategoryChoices } from '@/lib/categoryGroups';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import CategoryIcon, { iconNames } from '@/components/shared/CategoryIcon';
import AppTabs from '@/components/shared/AppTabs';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { calculateNextDueDate, formatRecurringDate, FREQUENCY_OPTIONS, getRecurringFrequencyLabel, todayIsoDate } from '@/lib/recurringTransactions';
import { cn } from '@/lib/utils';
import { COLORS, TYPE_LABELS, TYPE_TABS, emptyForm, normalizeCategoryType, normalizeRuleType, isCheckingAccount, isLiabilityAccount, getAccountLabel } from './recurringPanelHelpers';

function RecurringPayeeField({payees,value,onChange}) {
  const [expanded,setExpanded]=useState(false);
  const [query,setQuery]=useState('');
  const [showAll,setShowAll]=useState(false);
  const [creating,setCreating]=useState(false);
  const active=payees.filter(p=>!p.is_archived);
  const matches=active.filter(p=>p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const choose=name=>{onChange(name);setExpanded(false);setCreating(false);setQuery('');};
  return <EditorField label="Payee" value={value||'Choose payee'} open={expanded} onToggle={()=>{setExpanded(v=>!v);setQuery('');setShowAll(false);setCreating(false);}}>
    <Input aria-label="Search payees" placeholder="Search payees" value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="flex flex-wrap gap-1.5">{matches.slice(0,showAll||query.trim()?undefined:8).map(p=><CompactChoiceChip key={p.id} selected={value===p.name} onClick={()=>choose(p.name)}>{p.name}</CompactChoiceChip>)}<CompactChoiceChip action onClick={()=>setCreating(true)}>New payee</CompactChoiceChip></div>
    {!query.trim()&&active.length>8&&<button type="button" className="min-h-9 text-sm font-medium text-primary" onClick={()=>setShowAll(v=>!v)}>{showAll?'Show less':'View all ('+active.length+')'}</button>}
    {(creating||query.trim())&&<div className="space-y-2">{creating&&<Input aria-label="New payee name" placeholder="Enter payee name" value={query} onChange={e=>setQuery(e.target.value)}/>}<Button type="button" size="sm" disabled={!query.trim()} onClick={()=>choose(active.find(p=>p.name.toLowerCase()===query.trim().toLowerCase())?.name||query.trim())}>Use payee</Button></div>}
  </EditorField>;
}

export default function RecurringRuleModal({
  open,
  onClose,
  onSave,
  editingRule = null,
  initialType = 'expense',
  accounts = [],
  categories = [],
  allTransactions = [],
  formatCurrency,
  saving = false,
  saveError = '',
}) {
  const { data: payees = [] } = usePayees();
  const nameRef = useRef(null);
  const [confirmCategory, setConfirmCategory] = useState(false);
  const [form, setForm] = useState(() => emptyForm(initialType));
  const isEditing = !!editingRule;
  const isDebt = form.type === 'transfer';
  const isFixedDebtLocked = Boolean(
    isEditing &&
    normalizeRuleType(editingRule?.type) === 'transfer' &&
    (editingRule?.payment_mode || 'fixed') === 'fixed'
  );
  const postedDebtTransactions = useMemo(
    () => isEditing && normalizeRuleType(editingRule?.type) === 'transfer'
      ? allTransactions.filter((transaction) =>
          transaction.recurring_transaction_id === editingRule.id &&
          transaction.type === 'transfer'
        )
      : [],
    [allTransactions, editingRule, isEditing]
  );
  const postedInstallments = useMemo(
    () => new Set(
      postedDebtTransactions
        .map((transaction) => transaction.recurring_posted_for_date)
        .filter(Boolean)
    ).size,
    [postedDebtTransactions]
  );
  const paidDebtAmount = useMemo(
    () => postedDebtTransactions.reduce(
      (sum, transaction) => sum + Math.max(0, Number(transaction.amount || 0)),
      0
    ),
    [postedDebtTransactions]
  );
  const hasPostedDebtHistory = isDebt && isEditing && postedDebtTransactions.length > 0;
  const isCompletedDebt = isDebt && isEditing && Boolean(editingRule?.completed_at);
  const debtTotal = Math.max(0, Number(form.total_amount || 0));
  const debtInstallments = Math.max(0, Math.floor(Number(form.duration_count || 0)));
  const debtRemaining = Math.max(0, debtTotal - paidDebtAmount);
  const remainingDebtInstallments = hasPostedDebtHistory
    ? Math.max(0, debtInstallments - postedInstallments)
    : debtInstallments;
  const finalInstallmentDate = useMemo(() => {
    if (!isDebt || !form.next_due_date || remainingDebtInstallments <= 0) return null;
    let date = form.next_due_date;
    for (let index = 1; index < remainingDebtInstallments; index += 1) {
      date = calculateNextDueDate(date, form.frequency);
    }
    return date;
  }, [form.frequency, form.next_due_date, isDebt, remainingDebtInstallments]);

  useEffect(() => {
    if (!open) return;

    if (editingRule) {
      setForm({
        name: editingRule.name || '',
        amount: String(editingRule.amount ?? ''),
        total_amount: String(editingRule.total_amount ?? Math.max(0, Number(accounts.find((account) => account.id === editingRule.to_account_id)?.balance || 0))),
        duration_count: String(editingRule.duration_count ?? ''),
        payment_mode: editingRule.payment_mode || 'fixed',
        type: normalizeRuleType(editingRule.type),
        category_id: editingRule.category_id || 'none',
        account_id: editingRule.account_id || 'none',
        to_account_id: editingRule.to_account_id || 'none',
        frequency: editingRule.frequency || 'monthly',
        next_due_date:
          normalizeRuleType(editingRule.type) === 'transfer'
            ? (editingRule.next_due_date || editingRule.start_date || todayIsoDate())
            : (editingRule.next_due_date || todayIsoDate()),
        is_active: editingRule.is_active !== false,
        icon: editingRule.icon || 'receipt',
        color: editingRule.color || COLORS[0],
        note: editingRule.note || '',
      });
    } else {
      setForm(emptyForm(initialType));
    }

    setTimeout(() => nameRef.current?.focus(), 80);
  }, [editingRule, initialType, open]);

  const filteredCategories = useMemo(() => {
    return categories.filter((category) => {
      if(category.is_group) return false;
      const type = normalizeCategoryType(category.type);

      if (form.type === 'income') return type === 'income';
      if (form.type === 'expense') return type === 'expense';

      return type === 'debt';
    });
  }, [categories, form.type]);

  const checkingAccounts = useMemo(
    () => accounts.filter((account) => isCheckingAccount(account)),
    [accounts]
  );

  const liabilityAccounts = useMemo(
    () => accounts.filter((account) => isLiabilityAccount(account)),
    [accounts]
  );

  const updateForm = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async (confirmed = false) => {
    const totalAmount = Number(form.total_amount || 0);
    const durationCount = Math.max(0, Math.floor(Number(form.duration_count || 0)));
    const amount = Number(form.amount || 0);

    if (!form.name.trim()) {
      toast.error(form.type === 'income' ? 'Enter the payer' : 'Enter the payee');
      return;
    }

    if (isCompletedDebt) {
      const changed = form.category_id !== (editingRule.category_id || 'none');
      if (changed && !filteredCategories.some(category => category.id === form.category_id)) {
        toast.error('Select a debt category'); return;
      }
      if (changed && confirmed !== true) { setConfirmCategory(true); return; }
      setConfirmCategory(false);
      await onSave({ name: form.name.trim(), icon: form.icon, color: form.color, note: form.note.trim() || null, ...(changed ? { category_id: form.category_id } : {}) });
      return;
    }

    if (!isCompletedDebt && !filteredCategories.some(category => category.id === form.category_id)) {
      toast.error('Select a category');
      return;
    }

    if (!amount || amount <= 0) {
      toast.error('Enter a valid amount');
      return;
    }

    if (form.account_id === 'none') {
      toast.error(
        form.type === 'transfer'
          ? 'Select a from account'
          : 'Select a checking account'
      );
      return;
    }

    if (form.type === 'transfer' && form.to_account_id === 'none') {
      toast.error('Select a liability account');
      return;
    }

    if (!form.next_due_date) {
      toast.error('Select the next due date');
      return;
    }

    if (form.type === 'transfer' && (!totalAmount || totalAmount <= 0)) {
      toast.error('Enter the total debt');
      return;
    }

    const lockedFixedDebt = isFixedDebtLocked ? editingRule : null;
    const savedFrequency = lockedFixedDebt?.frequency || form.frequency;
    const savedDurationCount = lockedFixedDebt
      ? lockedFixedDebt.duration_count
      : (form.type === 'transfer' && durationCount > 0 ? durationCount : null);

    await onSave({
      name: form.name.trim(),
      amount: lockedFixedDebt ? Number(lockedFixedDebt.amount) : amount,
      total_amount: lockedFixedDebt ? lockedFixedDebt.total_amount : (form.type === 'transfer' ? totalAmount : null),
      duration_count: savedDurationCount,
      duration_unit: lockedFixedDebt
        ? lockedFixedDebt.duration_unit
        : (form.type === 'transfer' && durationCount > 0 ? (form.frequency === 'weekly' ? 'weeks' : form.frequency === 'yearly' ? 'years' : 'months') : null),
      completed_at: editingRule?.completed_at || null,
      payment_mode: lockedFixedDebt ? 'fixed' : (form.type === 'transfer' ? form.payment_mode : null),
      type: lockedFixedDebt ? 'transfer' : form.type,
      category_id: filteredCategories.some(category => category.id === form.category_id) ? form.category_id : null,
      account_id: form.account_id === 'none' ? null : form.account_id,
      to_account_id:
        form.type === 'transfer' ? form.to_account_id : null,
      frequency: savedFrequency,
      start_date: lockedFixedDebt
        ? lockedFixedDebt.start_date
        : (editingRule?.start_date || form.next_due_date),
      next_due_date: lockedFixedDebt
        ? lockedFixedDebt.next_due_date
        : form.next_due_date,
      schedule_anchor_day: lockedFixedDebt
        ? lockedFixedDebt.schedule_anchor_day
        : Number(form.next_due_date.slice(8, 10)),
      is_active: form.is_active,
      icon: form.icon,
      color: form.color,
      note: form.note.trim() || null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !saving && !nextOpen && onClose()}>
      <DialogContent className="sm:max-w-md app-desktop-editor">
        <DialogHeader>
          <DialogTitle>{isDebt ? (isCompletedDebt ? 'Edit completed debt' : isEditing ? 'Edit Debt' : 'New Debt') : (isEditing ? 'Edit Recurring Rule' : 'New Recurring Rule')}</DialogTitle>
        </DialogHeader>

        <div className="app-dialog-scroll space-y-1">
        {(isCompletedDebt||hasPostedDebtHistory)&&<p className="text-xs text-muted-foreground">{isCompletedDebt?'Completed · Paid in full':postedInstallments+' of '+debtInstallments+' paid'}</p>}
<div className="space-y-1 py-1">
          <div className="space-y-1.5">
            
            {!isCompletedDebt && <EditorTypeTabs value={form.type} disabled={isCompletedDebt||hasPostedDebtHistory||isFixedDebtLocked} onChange={value=>{updateForm('type',value);updateForm('category_id','none');updateForm('account_id','none');updateForm('to_account_id','none')}} options={[{value:'income',label:'Income',icon:TypeIncome},{value:'expense',label:'Expenses',icon:TypeExpense},{value:'transfer',label:'Debt',icon:TypeDebt}]}/>}
          </div>

          <div className="space-y-1.5">
            {form.type === 'income' ? <EditorInput label="Payer" inputRef={nameRef} value={form.name} onChange={event=>updateForm('name',event.target.value)} placeholder="e.g. Employer"/> : <RecurringPayeeField key={form.type} payees={payees} value={form.name} onChange={value=>updateForm('name',value)} />}
          </div>

          {form.type === 'transfer' && !isCompletedDebt && (
            <div className="space-y-1.5">
              <EditorChoice label="Payment mode" icon={RowClock} value={form.payment_mode} disabled={hasPostedDebtHistory || isFixedDebtLocked} onChange={v=>updateForm('payment_mode',v)} items={[{"id":"fixed","name":"Fixed installments"},{"id":"flexible","name":"Flexible payments"}]}/>
              <p className="text-xs text-muted-foreground">{form.payment_mode === 'fixed' ? 'Each payment completes one installment. You can also pay the next installment early.' : 'Pay any amount, as many times as needed. Every payment reduces the remaining debt.'}</p>
            </div>
          )}

          {form.type === 'transfer' && !isCompletedDebt && (
            <div className="space-y-3 lg:space-y-5">
              <div>
                <p className="text-sm font-semibold">Payment plan</p>
                <p className="text-xs text-muted-foreground">
                  {isFixedDebtLocked
                    ? 'Fixed installment terms can’t be changed after creation.'
                    : hasPostedDebtHistory
                      ? 'Paid installments stay unchanged. You can adjust only the remaining flexible payment plan.'
                      : 'Set the original debt and installment schedule. The first installment is recorded on the selected start date.'}
                </p>
              </div>
              {hasPostedDebtHistory && (
                <div className="grid gap-1 rounded-xl bg-muted/35 px-3 py-2.5">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">First installment</p>
                    <p className="mt-1 text-sm font-medium">{formatRecurringDate(editingRule?.start_date || form.next_due_date)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Paid so far</p>
                    <p className="mt-1 text-sm font-medium">{formatCurrency ? formatCurrency(paidDebtAmount) : paidDebtAmount}</p>
                  </div>
                </div>
              )}
              <div className="grid gap-1">
                <div className="space-y-1.5">
                  <EditorAmount label="Total debt" value={form.total_amount} onChange={(value) => {
                    const total = Number(value || 0);
                    setForm((current) => ({ ...current, total_amount: value, amount: Number(current.duration_count) > 0 && total > 0 ? (total / Number(current.duration_count)).toFixed(2) : current.amount }));
                  }} disabled={hasPostedDebtHistory || isFixedDebtLocked} placeholder="0.00" />
                </div>
                <div className="space-y-1.5">
                  <EditorAmount label={hasPostedDebtHistory ? 'Installments left' : 'Installments'} integer
                    value={hasPostedDebtHistory ? Math.max(0, debtInstallments - postedInstallments) : form.duration_count}
                    onChange={(raw) => {
                      if (raw === '') {
                        setForm((current) => ({ ...current, duration_count: '' }));
                        return;
                      }
                      const count = Math.max(1, Math.floor(Number(raw)));
                      setForm((current) => ({
                        ...current,
                        duration_count: String(hasPostedDebtHistory ? postedInstallments + count : count),
                        amount: !hasPostedDebtHistory && Number(current.total_amount) > 0
                          ? (Number(current.total_amount) / count).toFixed(2)
                          : current.amount,
                      }));
                    }}
                    disabled={isFixedDebtLocked}
                    placeholder="Enter number"
                  />
                </div>
              </div>
            </div>
          )}

          {!isCompletedDebt && <div className="grid gap-1">
            {!(form.type === 'transfer' && form.payment_mode === 'fixed' && !hasPostedDebtHistory) && (
              <div className="space-y-1.5">
                <EditorAmount label={form.type === 'transfer' ? 'Payment amount' : 'Amount'} value={form.amount} onChange={value=>updateForm('amount',value)} disabled={isFixedDebtLocked}/>
              </div>
            )}
            <div className="space-y-1.5">
              <EditorChoice label="Frequency" icon={RowClock} value={form.frequency} disabled={isFixedDebtLocked} onChange={v=>updateForm('frequency',v)} items={FREQUENCY_OPTIONS.map(o=>({id:o.value,name:o.label}))}/>
            </div>
            {form.type === 'transfer' && form.payment_mode === 'fixed' && !hasPostedDebtHistory && (
            <div className="space-y-1.5">
              <EditorChoice label="Category" value={form.category_id} onChange={value=>updateForm('category_id',value)} items={filteredCategories} placeholder="Select category"/>
            </div>
            )}
          </div>}

          {!isCompletedDebt && !(form.type === 'transfer' && form.payment_mode === 'fixed' && !hasPostedDebtHistory) && (
          <div className="grid gap-1">
            <div className="space-y-1.5">
              <EditorChoice label="Category" value={form.category_id} onChange={value=>updateForm('category_id',value)} items={filteredCategories} placeholder="Select category"/>
            </div>

            <div className={cn('space-y-1.5', form.type === 'transfer' && 'hidden')}>
              <EditorChoice label="Account" accounts value={form.account_id} onChange={value=>updateForm('account_id',value)} items={checkingAccounts} placeholder="Select checking account"/>
            </div>
          </div>
          )}

          {form.type === 'transfer' && !isCompletedDebt && (
            <div className="grid gap-1">
              <div className="min-w-0 space-y-1.5">
                <EditorChoice label="Pay from" accounts value={form.account_id} onChange={value=>updateForm('account_id',value)} items={checkingAccounts} placeholder="Select checking account"/>
              </div>
              <div className="min-w-0 space-y-1.5">
                <EditorChoice label="Debt account" accounts value={form.to_account_id} onChange={value=>updateForm('to_account_id',value)} items={liabilityAccounts.filter(a=>a.id!==form.account_id)} placeholder="Select liability account"/>
              </div>
            </div>
          )}

          {!isCompletedDebt && <div className="min-w-0 space-y-1.5">
              <EditorInput label={form.type === 'transfer' ? (hasPostedDebtHistory ? 'Next installment' : 'First installment') : 'Next due date'} icon={RowCalendar}
                value={form.next_due_date}
                onChange={(event) => updateForm('next_due_date', event.target.value)}
                type="date"
                disabled={isFixedDebtLocked}
                className="min-w-0"
              />
          </div>}

          {!isCompletedDebt && isDebt && form.payment_mode === 'fixed' && debtInstallments > 0 && Number(form.amount || 0) > 0 && (
            <div className="rounded-2xl app-card-surface-soft px-4 py-3">
              <p className="text-sm font-semibold">
                {remainingDebtInstallments} {getRecurringFrequencyLabel(form.frequency).toLowerCase()} payments of {formatCurrency ? formatCurrency(Number(form.amount || 0)) : Number(form.amount || 0)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatRecurringDate(form.next_due_date)}
                {finalInstallmentDate ? <> → {formatRecurringDate(finalInstallmentDate)}</> : null}
                {hasPostedDebtHistory ? <> · {formatCurrency ? formatCurrency(debtRemaining) : debtRemaining} remaining</> : null}
              </p>
            </div>
          )}

          {!isCompletedDebt && <label className="flex items-center justify-between border-t border-border/50 px-1 py-3 text-sm">
            <span>
              <span className="font-medium">{isDebt ? 'Payment schedule active' : 'Active rule'}</span>
              <span className="block text-xs text-muted-foreground">
                {isDebt
                  ? 'Pause future scheduled installments without changing existing payment history.'
                  : 'Paused rules stay saved but are not treated as active scheduled items.'}
              </span>
            </span>
            <Switch checked={form.is_active} onCheckedChange={value=>updateForm('is_active',value)} aria-label="Active rule"/>
          </label>}

          {isCompletedDebt && <div className="space-y-2 py-3 text-sm">
            
            <EditorChoice label="Category" value={form.category_id} onChange={value=>updateForm('category_id',value)} items={filteredCategories} placeholder="Select category"/>
            {[

              ['Total debt', formatCurrency ? formatCurrency(debtTotal) : debtTotal],
              ['Paid', formatCurrency ? formatCurrency(paidDebtAmount) : paidDebtAmount],
              ['Installments', postedInstallments + ' of ' + debtInstallments],
              ['Frequency', getRecurringFrequencyLabel(form.frequency)],
              ['Completed', formatRecurringDate(String(editingRule.completed_at).slice(0,10))]
            ].map(([label,value]) => <div key={label} className="flex justify-between gap-3"><span className="text-muted-foreground">{label}</span><span>{value}</span></div>)}
          </div>}
          {isCompletedDebt && <details className="py-2 border-t border-border"><summary className="cursor-pointer text-sm font-medium">Payment history</summary>{[...postedDebtTransactions].sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(tx=><div key={tx.id} className="flex justify-between gap-3 py-2 text-sm"><span>{tx.date || "—"}</span><span>{formatCurrency ? formatCurrency(tx.amount) : tx.amount}</span></div>)}</details>}
          <EditorPalette label="Rule color" colors={COLORS} color={form.color} onColor={v=>updateForm('color',v)} icon={form.icon} onIcon={v=>updateForm('icon',v)}/>

          <div className="space-y-1.5">
            <EditorInput multiline label="Note (optional)" icon={RowNote}
              value={form.note}
              onChange={(event) => updateForm('note', event.target.value)}
              placeholder="Optional note"
              rows={3}
            />
          </div>
        </div>

        </div>
        {saveError && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive break-words">{saveError}</p>}
        {confirmCategory && <div className="rounded-xl border p-3 space-y-3"><p className="font-semibold">Change debt category?</p><p className="text-sm text-muted-foreground">All linked historical payments will move to the selected category. Amounts and balances remain unchanged.</p><div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={()=>setConfirmCategory(false)}>Cancel</Button><Button className="flex-1" onClick={()=>handleSave(true)}>Confirm change</Button></div></div>}
        <DialogFooter className="app-dialog-actions">
          <Button className="h-11 w-full rounded-xl text-sm font-semibold" onClick={handleSave} disabled={saving || !form.name.trim()}>
            {saving ? 'Saving...' : isEditing ? 'Save changes' : (isDebt ? 'Create debt' : 'Create rule')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

