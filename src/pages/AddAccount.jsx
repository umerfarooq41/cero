import { useAppSheetKeyboard } from '@/hooks/useAppSheetKeyboard';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { useQueryClient } from '@tanstack/react-query';

import { accountsApi } from '@/lib/budgetData';
import { useAccounts } from '@/hooks/useBudgetData';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { institutionOptions, searchInstitutions } from '@/lib/institutions';

const accountTypes = [
  { value: 'checking', label: 'Checking', category: 'asset' },
  { value: 'savings', label: 'Savings', category: 'asset' },
  { value: 'cash', label: 'Cash', category: 'asset' },
  { value: 'investment', label: 'Investment', category: 'asset' },
  { value: 'credit_card', label: 'Credit Card', category: 'liability' },
  { value: 'loan', label: 'Loan', category: 'liability' },
  { value: 'other', label: 'Other', category: null },
];

function getAccountCategory(type, otherCategory = 'asset') {
  return accountTypes.find((item) => item.value === type)?.category || otherCategory;
}

const colors = [
  '#276FE4',
  '#16AAFE',
  '#5FCEF3',
  '#18D1C8',
  '#1B8989',
  '#2898BB',
  '#8CBC95',
  '#9CB3C7',
  '#6F979F',
  '#54887C',
  '#72AA00',
  '#38C17D',
  '#3BA40E',
  '#634E4A',
  '#A85539',
  '#A58F85',
  '#EEB82D',
  '#FFB800',
  '#FF8B00',
  '#FF6D10',
  '#F84C00',
  '#FB2C2C',
  '#E40335',
  '#B1003B',
  '#E98ABE',
  '#F39AB5',
  '#FA5C8C',
  '#E33BA3',
  '#B393EA',
  '#8C7EF0',
  '#6970ED',
  '#8845F5',
];

export default function AddAccount() {
  useAppSheetKeyboard();
  const navigate = useNavigate();
  const { id } = useParams();

  const isEditing = Boolean(id);

  const queryClient = useQueryClient();
  const { data: accounts = [] } = useAccounts();

  const existingAccount = accounts.find((a) => a.id === id);

  const nameInputRef = useRef(null);
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [institutionOpen, setInstitutionOpen] = useState(false);
  const [type, setType] = useState('');
  const [otherCategory, setOtherCategory] = useState('asset');
  const [balance, setBalance] = useState('');
  const [color, setColor] = useState(colors[0]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!existingAccount) return;

    setName(existingAccount.name || '');
    setInstitution(existingAccount.institution_name || '');
    setType(existingAccount.type || '');
    setOtherCategory(existingAccount.category || 'asset');
    setBalance(String(existingAccount.balance ?? ''));
    setColor(existingAccount.color || colors[0]);
  }, [existingAccount]);

  useEffect(() => {
    // Allow the bottom sheet to finish opening before Android displays the keyboard.
    const focusTimer = window.setTimeout(() => {
      nameInputRef.current?.focus({ preventScroll: true });
    }, 260);
    return () => window.clearTimeout(focusTimer);
  }, []);

  const handleSave = async () => {
    if (!name.trim() || !type) {
      toast.error('Name and type are required');
      return;
    }

    const nextCategory = getAccountCategory(type, otherCategory);
    const existingCategory = existingAccount?.category || null;

    if (isEditing && existingCategory && nextCategory !== existingCategory) {
      toast.error('An existing account cannot switch between asset and liability');
      return;
    }

    const numericBalance = Number(balance || 0);
    if (!Number.isFinite(numericBalance)) {
      toast.error('Enter a valid balance');
      return;
    }

    if (nextCategory === 'liability' && numericBalance < 0) {
      toast.error('Enter the amount owed as a positive balance');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        name: name.trim(),
        institution_name: institution.trim() || null,
        type,
        category: nextCategory,
        balance: numericBalance,
        color,
      };

      if (isEditing) {
        const balanceChanged =
          Math.round(numericBalance * 100) !==
          Math.round(Number(existingAccount?.balance || 0) * 100);

        // Save account metadata without ever writing the balance column.
        await accountsApi.updateDetails(id, payload);
        if (balanceChanged) {
          await accountsApi.adjustBalance(id, numericBalance);
        }
      } else {
        await accountsApi.create(payload);
      }

      // Account creation and balance edits can also insert adjustment transactions.
      // Refresh every transaction view before navigating so history updates
      // immediately without a browser reload.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['all-transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions-for-months'] }),
      ]);

      toast.success(isEditing ? 'Account updated' : 'Account created');

      navigate(isEditing ? `/accounts/${id}` : '/accounts');
    } catch (error) {
      console.error('Account save failed:', error);
      toast.error(error.message || 'Could not save account');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <>
      <div className="app-route-sheet-backdrop" aria-hidden="true" />
    <div className="app-route-sheet app-sheet-surface app-desktop-route-form cero-route-editor cero-account-editor">
      <header className="app-sheet-header relative flex shrink-0 flex-col px-5 pb-2 pt-2">
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-muted-foreground/35 lg:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-base font-semibold">{isEditing ? 'Edit account' : 'Add account'}</h1>
          <button type="button" onClick={() => navigate('/accounts')} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted/60">
            <X className="size-5" />
          </button>
        </div>
      </header>

      <main className="app-route-sheet-body mx-auto w-full max-w-3xl px-4 py-3">
        <div className="animate-child space-y-4 rounded-2xl app-card-surface p-4 sm:p-5 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 lg:!rounded-none">
          <div className="space-y-1.5 lg:col-span-2">
            <label htmlFor="account-institution" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Financial institution (optional)</label>
            <Input id="account-institution" value={institution} maxLength={120}
              onFocus={() => setInstitutionOpen(true)}
              onChange={e => { setInstitution(e.target.value); setInstitutionOpen(true); }}
              placeholder="Search or enter institution name" autoComplete="off"/>
            {institutionOpen && <div className="max-h-48 overflow-y-auto rounded-md border border-border bg-background">
              {institutionOptions(accounts).filter(n => n.toLowerCase().includes(institution.trim().toLowerCase()) || searchInstitutions(institution).some(i => i.name === n)).slice(0, 12).map(n => <button key={n} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => {setInstitution(n);setInstitutionOpen(false);}}>{n}</button>)}
              {institution.trim() && <button type="button" className="block w-full px-3 py-2 text-left text-sm text-primary" onClick={() => setInstitutionOpen(false)}>Use “{institution.trim()}”</button>}
              <button type="button" className="block w-full px-3 py-2 text-left text-sm text-muted-foreground" onClick={() => {setInstitution('');setInstitutionOpen(false);}}>No institution</button>
            </div>}
          </div>
          <div className="space-y-1.5 lg:col-span-2">
            <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Account Name
            </label>

            <Input
              ref={nameInputRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Main Checking"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Type
            </label>

            <Select value={type} onValueChange={setType}>
              <SelectTrigger>
                <SelectValue placeholder="Select type" />
              </SelectTrigger>

              <SelectContent>
                {accountTypes.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>


          {type === 'other' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Category
              </label>

              <Select value={otherCategory} onValueChange={setOtherCategory}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="asset">Asset</SelectItem>
                  <SelectItem value="liability">Liability</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {isEditing ? 'Current Balance' : 'Starting Balance'}
            </label>

            <Input
              type="number"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              placeholder="0.00"
              step="0.01"
            />
          </div>

          <section className="border-t border-border/50 lg:col-span-2">
            <div className="flex items-center justify-between py-3">
              <span className="text-sm font-medium">Appearance</span>
            </div>
            <div className="pb-3">
          <div className="space-y-2">
            <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Color
            </label>

            <div className="app-appearance-colors">
              {colors.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setColor(item)}
                  className={cn(
                    'app-color-swatch',
                    color === item ? 'is-selected' : ''
                  )}
                  style={{
                    backgroundColor: item,
                  }}
                  aria-label={`Use color ${item}`}
                  aria-pressed={color === item}
                />
              ))}
            </div>
          </div>
            </div>
          </section>
        </div>


      </main>
        <div className="app-route-sheet-footer">
          <Button type="button" variant="outline" className="hidden lg:inline-flex" onClick={() => navigate('/accounts')} disabled={saving}>Cancel</Button>
        <Button
          onClick={handleSave}
          disabled={saving}
          className="h-11 w-full rounded-xl text-sm font-semibold"
        >
          {saving
            ? 'Saving...'
            : isEditing
              ? 'Save Changes'
              : 'Create Account'}
        </Button>
        </div>
    </div>
    </>
  , document.body);
}