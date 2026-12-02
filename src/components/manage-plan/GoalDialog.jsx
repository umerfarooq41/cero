import {EditorInput} from '@/components/shared/EditorPrimitives';
import {Calendar as RowCalendar, Clock as RowClock, FileText as RowNote, Banknote as RowMoney} from 'lucide-react';
import {EditorPalette,EditorField} from '@/components/shared/EditorPrimitives';
import { EditorChoice, EditorAmount } from './EditorFields';
import { ChevronDown } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import CategoryIcon, { iconNames } from '@/components/shared/CategoryIcon';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatGoalDate, getFixedGoalTargetDate, todayIsoDate } from '@/lib/goals';
import { cn } from '@/lib/utils';
import { COLORS, emptyGoalForm, isCheckingAccount, isSavingsAccount, getAccountLabel } from './goalPanelHelpers';

export default function GoalDialog({ open, onOpenChange, editingGoal, onSave, saveError, saving, accounts = [], categories = [], allTransactions = [], formatCurrency = String, completionDate }) {
  const completed = Boolean(editingGoal?.id) && Number(editingGoal.target_amount) > 0 && Number(editingGoal.funded_amount ?? editingGoal.current_amount) >= Number(editingGoal.target_amount);
  const nameRef = useRef(null);
  const [form, setForm] = useState(emptyGoalForm);

  useEffect(() => {
    if (!open) return;

    if (editingGoal) {
      setForm({
        name: editingGoal.name || '',
        category_id: editingGoal.category_id || 'none',
        target_amount: String(editingGoal.target_amount ?? ''),
        current_amount: String(editingGoal.starting_amount ?? editingGoal.current_amount ?? ''),
        target_date: editingGoal.target_date || '',
        duration_count: String(editingGoal.duration_count ?? ''),
        frequency: editingGoal.frequency || (editingGoal.duration_unit === 'weeks' ? 'weekly' : editingGoal.duration_unit === 'years' ? 'yearly' : 'monthly'),
        start_date: editingGoal.start_date || editingGoal.next_due_date || todayIsoDate(),
        contribution_mode: editingGoal.contribution_mode || 'flexible',
        from_account_id: editingGoal.from_account_id || 'none',
        to_account_id: editingGoal.to_account_id || 'none',
        icon_key: editingGoal.icon_key || 'target',
        color_key: editingGoal.color_key || '#276FE4',
        note: editingGoal.note || '',
      });
    } else {
      setForm(emptyGoalForm());
    }

  }, [editingGoal, open]);

  const checkingAccounts = useMemo(
    () => accounts.filter((account) => isCheckingAccount(account)),
    [accounts]
  );

  const savingsAccounts = useMemo(
    () => accounts.filter((account) => isSavingsAccount(account)),
    [accounts]
  );

  const updateForm = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = () => {
    const targetAmount = Number(form.target_amount || 0);
    const currentAmount = Number(editingGoal?.starting_amount ?? 0);

    if (!form.name.trim()) {
      toast.error('Enter a goal name');
      return;
    }

    if (!categories.some(c=>c.id===form.category_id)) { toast.error('Select a savings category'); return; }
    if (completed) {
      onSave({ category_id: form.category_id, name: form.name.trim(), icon_key: form.icon_key || 'target', color_key: form.color_key || '#276FE4', note: form.note.trim() || null });
      return;
    }

    if (!targetAmount || targetAmount <= 0) {
      toast.error('Enter a valid target amount');
      return;
    }

    if (currentAmount < 0) {
      toast.error('Starting amount cannot be negative');
      return;
    }

    if (currentAmount > targetAmount) {
      toast.error('Starting amount cannot be higher than the target');
      return;
    }

    if (form.from_account_id === 'none') {
      toast.error('Select a from account');
      return;
    }

    if (form.to_account_id === 'none') {
      toast.error('Select a savings account');
      return;
    }

    if (form.from_account_id === form.to_account_id) {
      toast.error('From and to accounts must be different');
      return;
    }

    if (form.contribution_mode === 'fixed' && (!Number.isSafeInteger(Number(form.duration_count)) || Number(form.duration_count) < 1 || !form.start_date)) {
      toast.error('Enter a valid number of contributions and first due date');
      return;
    }

    const preserveFixedSchedule = Boolean(editingGoal?.id) && (editingGoal?.contribution_mode || 'flexible') === 'fixed';

    onSave({
      name: form.name.trim(),
      category_id: form.category_id,
      target_amount: preserveFixedSchedule ? Number(editingGoal.target_amount || 0) : targetAmount,
      starting_amount: preserveFixedSchedule ? Number(editingGoal.starting_amount ?? 0) : currentAmount,
      current_amount: preserveFixedSchedule ? Number(editingGoal.current_amount || 0) : currentAmount,
      target_date: preserveFixedSchedule
        ? editingGoal.target_date
        : form.contribution_mode === 'fixed'
          ? getFixedGoalTargetDate(form.start_date, form.duration_count, form.frequency)
          : (form.target_date || null),
      duration_count: preserveFixedSchedule ? editingGoal.duration_count : (Number(form.duration_count) > 0 ? Math.floor(Number(form.duration_count)) : null),
      duration_unit: preserveFixedSchedule ? editingGoal.duration_unit : (Number(form.duration_count) > 0 ? (form.frequency === 'weekly' ? 'weeks' : form.frequency === 'yearly' ? 'years' : 'months') : null),
      frequency: preserveFixedSchedule ? editingGoal.frequency : (form.contribution_mode === 'fixed' ? form.frequency : null),
      // savings_goals.start_date is NOT NULL in Supabase. Flexible goals do
      // not use it as a due-date schedule, but still need a valid lifecycle
      // start date for persistence and reporting.
      start_date: preserveFixedSchedule
        ? editingGoal.start_date
        : (form.contribution_mode === 'fixed' ? form.start_date : (editingGoal?.start_date || todayIsoDate())),
      next_due_date: preserveFixedSchedule ? editingGoal.next_due_date : (form.contribution_mode === 'fixed' ? form.start_date : null),
      contribution_mode: preserveFixedSchedule ? 'fixed' : form.contribution_mode,
      from_account_id: form.from_account_id === 'none' ? null : form.from_account_id,
      to_account_id: form.to_account_id === 'none' ? null : form.to_account_id,
      icon_key: form.icon_key || 'target',
      color_key: form.color_key || '#276FE4',
      note: form.note.trim() || null,
    });
  };

  const isEditing = Boolean(editingGoal?.id);
  const fixedScheduleLocked = isEditing && (editingGoal?.contribution_mode || 'flexible') === 'fixed';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl app-desktop-editor app-desktop-wide-editor">
        <DialogHeader>
          <DialogTitle>{completed ? 'Edit completed goal' : isEditing ? 'Edit Goal' : 'New Goal'}</DialogTitle>
        </DialogHeader>

        <div className="app-dialog-scroll space-y-1">
          <div className="space-y-1.5">
            <EditorInput label="Goal name"
              inputRef={nameRef}
              value={form.name}
              onChange={(event) => updateForm('name', event.target.value)}
              placeholder="e.g. Emergency fund"
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleSubmit();
              }}
            />
          </div>

          <EditorChoice label="Savings category" value={form.category_id || 'none'} onChange={v=>updateForm('category_id',v)} items={categories} placeholder="Select savings category"/>
          {completed ? <div className="space-y-2 py-3 text-sm"><p className="font-semibold text-emerald-600">Goal achieved</p>{[['Target',formatCurrency(editingGoal.target_amount)],['Lifetime funded',formatCurrency(editingGoal.funded_amount ?? editingGoal.current_amount)],['Available savings',formatCurrency(editingGoal.current_amount)],['Completed',completionDate || editingGoal.completed_at?.slice(0,10) || '—']].map(([label,value])=><div key={label} className="flex justify-between gap-3"><span className="text-muted-foreground">{label}</span><span>{value}</span></div>)}</div> : <>
          <div className="grid gap-1">
            <div className="space-y-1.5">
              <EditorAmount label="Target amount" value={form.target_amount} onChange={value=>updateForm('target_amount',value)} disabled={fixedScheduleLocked}/>
            </div>



            {form.contribution_mode !== 'fixed' && (
              <div className="space-y-1.5">
                <EditorInput label="Target date" icon={RowCalendar}
                  value={form.target_date}
                  onChange={(event) => updateForm('target_date', event.target.value)}
                  type="date"
                />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <EditorChoice label="Contribution mode" disabled={fixedScheduleLocked} value={form.contribution_mode} onChange={value=>updateForm('contribution_mode',value)} items={[{id:'fixed',name:'Fixed contributions'},{id:'flexible',name:'Flexible contributions'}]}/>
            <p className="text-xs text-muted-foreground">{form.contribution_mode === 'fixed' ? 'Each planned contribution completes one scheduled occurrence.' : 'Contribute any amount, multiple times whenever you want.'}</p>
          </div>

          {form.contribution_mode === 'fixed' && (
            <div className="space-y-1 py-2">
              <div>
                <p className="text-sm font-semibold">Contribution schedule</p>
                <p className="text-xs text-muted-foreground">{fixedScheduleLocked ? 'Fixed contribution terms can’t be changed after creation.' : 'Set the number of contributions, their frequency, and the first contribution due date.'}</p>
              </div>
              <div className="grid gap-1">
                <div className="space-y-1.5">
                  <EditorInput label="Contributions" icon={RowMoney} disabled={fixedScheduleLocked} value={form.duration_count} onChange={(event) => updateForm('duration_count', event.target.value)} type="number" min="1" step="1" inputMode="numeric" placeholder="12" />
                </div>
                <div className="space-y-1.5">
                  <EditorChoice label="Contribution frequency" icon={RowClock} value={form.frequency} disabled={fixedScheduleLocked} onChange={v=>updateForm('frequency',v)} items={[{"id":"weekly","name":"Weekly"},{"id":"biweekly","name":"Biweekly"},{"id":"monthly","name":"Monthly"},{"id":"quarterly","name":"Quarterly"},{"id":"yearly","name":"Yearly"}]}/>
                </div>
                <div className="space-y-1.5">
                  <EditorInput label="First contribution due" icon={RowCalendar} disabled={fixedScheduleLocked} value={form.start_date} onChange={(event) => updateForm('start_date', event.target.value)} type="date" />
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-1">
            <div className="space-y-1.5">
              <EditorChoice label="From account" accounts value={form.from_account_id} onChange={value=>updateForm('from_account_id',value)} items={checkingAccounts} placeholder="Select checking account"/>
            </div>

            <div className="space-y-1.5">
              <EditorChoice label="To account" accounts value={form.to_account_id} onChange={value=>updateForm('to_account_id',value)} items={savingsAccounts.filter(a=>a.id!==form.from_account_id)} placeholder="Select savings account"/>
            </div>
          </div>

          </>}
          {completed && <details className="py-2 border-t border-border"><summary className="cursor-pointer text-sm font-medium">Contribution history</summary>{allTransactions.filter(tx => (tx.savings_goal_id || tx.goal_id) === editingGoal.id && tx.type === "transfer" && tx.source_type !== "goal_withdrawal" && !/^use .* funds$/i.test(tx.note || "")).sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(tx=><div key={tx.id} className="flex justify-between gap-3 py-2 text-sm"><span>{tx.date || "—"}</span><span>{formatCurrency(tx.amount)}</span></div>)}</details>}
          <EditorPalette label="Goal color" colors={COLORS} color={form.color_key} onColor={v=>updateForm('color_key',v)} icon={form.icon_key} onIcon={v=>updateForm('icon_key',v)}/>

          <div className="space-y-1.5">
            <EditorInput multiline label="Note (optional)" icon={RowNote}
              value={form.note}
              onChange={(event) => updateForm('note', event.target.value)}
              placeholder="Why this goal matters"
              rows={3}
            />
          </div>
        </div>

        {saveError && (
          <p role="alert" className="shrink-0 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive break-words">
            {saveError}
          </p>
        )}
        <DialogFooter className="app-dialog-actions shrink-0 border-t border-border/40 bg-background/95 pt-3">
          
          <Button className="h-11 w-full rounded-xl text-sm font-semibold" onClick={handleSubmit} disabled={saving || !form.name.trim()}>
            {saving ? 'Saving…' : isEditing ? 'Save Changes' : form.contribution_mode === 'fixed' && form.start_date === todayIsoDate() ? 'Create & post first contribution' : 'Create goal'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

