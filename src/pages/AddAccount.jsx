import { useAppSheetKeyboard } from '@/hooks/useAppSheetKeyboard';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { X, ChevronDown, Wallet, Landmark, Tag, Banknote, Star, Palette } from 'lucide-react';
import CompactChoiceChip from '@/components/shared/CompactChoiceChip';
import { Switch } from '@/components/ui/switch';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';


import { useQueryClient } from '@tanstack/react-query';

import { accountsApi } from '@/lib/budgetData';
import { useInstitutions } from '@/hooks/useInstitutions';
import { useAccounts } from '@/hooks/useBudgetData';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { institutionOptions } from '@/lib/institutions';

import { accountTypes, getAccountType } from '@/lib/accountTypes';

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

function normalizeColor(value) {
  const text=String(value||'').trim().toLowerCase();
  if(/^#[0-9a-f]{3}$/.test(text))return '#'+text.slice(1).split('').map(c=>c+c).join('');
  return text;
}

function formatBalance(value){return value!==''&&Number.isFinite(Number(value))?Number(value).toFixed(2):value;}

function AccountField({label,value,meta,icon:Icon,open,onToggle,children}) {
  return <section className="border-b border-border/60"><button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-14 w-full items-center gap-3 py-2 text-left"><Icon className="size-5 shrink-0 text-muted-foreground"/><span className="min-w-0 flex-1"><span className="block text-sm font-medium text-foreground">{label}</span><span className="cero-account-field-value block break-words text-sm text-foreground">{value}</span></span>{meta&&<span className="text-xs capitalize text-muted-foreground">{meta}</span>}<ChevronDown className={cn('size-4 shrink-0 text-muted-foreground',open&&'rotate-180')}/></button>{open&&<div className="space-y-2 pb-3">{children}</div>}</section>;
}
export default function AddAccount() {
  useAppSheetKeyboard();
  const navigate = useNavigate();
  const location = useLocation();
  const closeEditor = () => { if (location.state?.backgroundLocation) navigate(-1); else navigate('/accounts', {replace:true}); };
  const { id } = useParams();

  const isEditing = Boolean(id);

  const queryClient = useQueryClient();
  const { data: accounts = [] } = useAccounts();
  const {data: savedInstitutions=[]}=useInstitutions();

  const existingAccount = accounts.find((a) => a.id === id);

  const initialized = useRef(null);
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [expanded,setExpanded] = useState('');
  const [search,setSearch] = useState('');
  const [showAll,setShowAll] = useState(false);
  const [adding,setAdding] = useState(false);
  const [custom,setCustom] = useState('');
  const [type, setType] = useState('');
  const [primary, setPrimary] = useState(false);
  const [balance, setBalance] = useState('');
  const [color, setColor] = useState(colors[0]);
  const originalColor=existingAccount?.color;
  const palette=originalColor&&!colors.some(item=>normalizeColor(item)===normalizeColor(originalColor))?[...colors,originalColor]:colors;
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!existingAccount || initialized.current === existingAccount.id) return;
    initialized.current = existingAccount.id;

    setName(existingAccount.name || '');
    setInstitution(existingAccount.institution_name || '');
    setType(getAccountType(existingAccount.type, existingAccount.category)?.value || '');
    setPrimary(Boolean(existingAccount.is_primary));
    setBalance(formatBalance(String(existingAccount.balance ?? '')));
    setColor(existingAccount.color || colors[0]);
  }, [existingAccount]);



  const handleSave = async () => {
    if (!name.trim() || !type) {
      toast.error('Name and type are required');
      return;
    }

    const nextCategory = getAccountType(type)?.category;
    if (!nextCategory) { toast.error('Select a valid account type'); return; }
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
        institution_name: type === 'cash' ? null : institution.trim() || null,
        is_primary: nextCategory === 'asset' && primary,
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
        queryClient.invalidateQueries({queryKey:['institutions']}),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['all-transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions-for-months'] }),
      ]);

      toast.success(isEditing ? 'Account updated' : 'Account created');

      closeEditor();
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
          <button type="button" onClick={closeEditor} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted/60">
            <X className="size-5" />
          </button>
        </div>
      </header>

      <main className="app-route-sheet-body mx-auto w-full max-w-3xl px-4 py-2">
        <section className="cero-account-fields">
          <AccountField label="Account type" value={getAccountType(type)?.label || 'Select type'} meta={getAccountType(type)?.category} icon={Wallet} open={expanded==='type'} onToggle={()=>setExpanded(v=>v==='type'?'':'type')}>
            {['asset','liability'].filter(category=>!isEditing||!existingAccount||existingAccount.category===category).map(category=><div key={category} className="space-y-1.5"><p className="text-xs capitalize text-muted-foreground">{category==='asset'?'Assets':'Liabilities'}</p><div className="flex flex-wrap gap-1.5">{accountTypes.filter(t=>t.category===category).map(t=><CompactChoiceChip key={t.value} selected={type===t.value} onClick={()=>{setType(t.value);if(t.category!=='asset')setPrimary(false);setExpanded('');}}>{t.label}</CompactChoiceChip>)}</div></div>)}
          </AccountField>
          {type!=='cash'&&<AccountField label="Institution" value={institution||'Select institution'} icon={Landmark} open={expanded==='institution'} onToggle={()=>{setExpanded(v=>v==='institution'?'':'institution');setSearch('');setAdding(false);setShowAll(false);}}>
            <Input aria-label="Search institutions" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search institutions…" className="h-9"/>
            <div className="flex flex-wrap gap-1.5">{institutionOptions(accounts,savedInstitutions).sort((a,b)=>Number(accounts.some(x=>x.institution_name===b))-Number(accounts.some(x=>x.institution_name===a))||a.localeCompare(b)).filter(n=>n.toLowerCase().includes(search.trim().toLowerCase())).slice(0,showAll||search?Infinity:8).map(n=><CompactChoiceChip key={n} selected={institution===n} onClick={()=>{setInstitution(n);setExpanded('');}}>{n}</CompactChoiceChip>)}
            <CompactChoiceChip action onClick={()=>{setAdding(true);setCustom(search.trim());}}>Add institution</CompactChoiceChip><CompactChoiceChip selected={!institution} onClick={()=>{setInstitution('');setExpanded('');}}>None</CompactChoiceChip></div>
            {!search&&<button type="button" className="text-xs text-primary" onClick={()=>setShowAll(v=>!v)}>{showAll?'Show less':'View all institutions'}</button>}
            {adding&&<div className="space-y-2 border-t border-border pt-2"><Input aria-label="New institution name" maxLength={120} value={custom} onChange={e=>setCustom(e.target.value)} placeholder="Institution name"/><div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={()=>setAdding(false)}>Cancel</Button><Button size="sm" disabled={!custom.trim()} onClick={()=>{const n=custom.trim();const existing=institutionOptions(accounts,savedInstitutions).find(x=>x.toLowerCase()===n.toLowerCase());setInstitution(existing||n);setAdding(false);setExpanded('');}}>Add institution</Button></div></div>}
          </AccountField>}
          <label className="cero-account-input-row"><Tag className="size-5 shrink-0 text-muted-foreground"/><span className="min-w-0 flex-1"><span className="block text-sm font-medium text-foreground">Account name</span><input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Main" className="cero-account-value-input w-full bg-transparent text-sm text-foreground outline-none"/></span></label>
          <label className="cero-account-input-row"><Banknote className="size-5 shrink-0 text-muted-foreground"/><span className="min-w-0 flex-1"><span className="block text-sm font-medium text-foreground">{isEditing?'Current balance':'Starting balance'}</span><input type="number" step="0.01" inputMode="decimal" value={balance} onChange={e=>setBalance(e.target.value)} onBlur={()=>setBalance(formatBalance)} placeholder="0.00" className="cero-account-value-input w-full bg-transparent text-sm text-foreground outline-none"/></span></label>
          {getAccountType(type)?.category==='asset'&&<div className="cero-account-input-row"><Star className="size-5 shrink-0 text-muted-foreground"/><span className="flex-1 text-sm">Primary account</span><Switch aria-label="Primary account" checked={primary} onCheckedChange={setPrimary}/></div>}
          <section className="py-3"><div className="mb-3 flex items-center gap-3"><Palette className="size-5 shrink-0 text-muted-foreground"/><span className="text-sm font-medium">Account color</span></div><div className="cero-account-palette">{palette.map(item=><button key={item} type="button" onClick={()=>setColor(item)} className={cn('app-color-swatch',normalizeColor(color)===normalizeColor(item)&&'is-selected')} style={{backgroundColor:item}} aria-label={'Use color '+item} aria-pressed={normalizeColor(color)===normalizeColor(item)}/>)}</div></section>
        </section>
      </main>
        <div className="app-route-sheet-footer">
          <Button type="button" variant="outline" className="hidden lg:inline-flex" onClick={closeEditor} disabled={saving}>Cancel</Button>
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