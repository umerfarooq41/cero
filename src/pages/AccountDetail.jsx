import { useState } from 'react';
import MaskableCurrencyAmount from '@/components/shared/CurrencyAmount';
import BalanceVisibilityToggle from '@/components/shared/BalanceVisibilityToggle';
import useBalancePrivacy from '@/hooks/useBalancePrivacy';
import { getAccountType } from '@/lib/accountTypes';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  PencilLine,
  Trash2,
  AlertTriangle,
} from 'lucide-react';

import PageHeader from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import {
  useAccounts,
  useAllTransactions,
  useCategories,
  useRecurringTransactions,
  useSavingsGoals,
} from '@/hooks/useBudgetData';

import TransactionRow from '@/components/transactions/TransactionRow';
import EmptyState from '@/components/shared/EmptyState';

import { useQueryClient } from '@tanstack/react-query';
import { transactionsApi } from '@/lib/budgetData';
import { getTransactionDeltas } from '@/lib/transactionEffects';
import { supabase } from '@/lib/supabase';
import { invalidateScheduledQueries } from '@/lib/queryInvalidation';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useCurrency } from '@/hooks/useCurrency';
import { usePageEntrance } from '@/hooks/usePageTransition';
import {
  getCurrencyCode as getSharedCurrencyCode,
  getCurrencySymbol as getSharedCurrencySymbol,
  formatCurrencyNumberText,
} from '@/lib/currencies';

const getCurrencyCode = (currency) => getSharedCurrencyCode(currency);

const getCurrencySymbol = (currency) => getSharedCurrencySymbol(currency);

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

function getExplicitStartingBalance(account) {
  const value =
    account?.starting_balance ??
    account?.opening_balance ??
    account?.initial_balance;

  if (value === undefined || value === null || value === '') return null;

  return Number(value) || 0;
}

function getDerivedStartingBalance({ account, accountId, accountTransactions, accounts }) {
  const explicitStartingBalance = getExplicitStartingBalance(account);

  if (explicitStartingBalance !== null) {
    return explicitStartingBalance;
  }

  const currentBalance = Number(account?.balance) || 0;
  const transactionDelta = accountTransactions.reduce((sum, transaction) => {
    const deltas = getTransactionDeltas(transaction, accounts);
    return sum + (Number(deltas[accountId]) || 0);
  }, 0);

  return currentBalance - transactionDelta;
}

function AccountBalanceHero({ account, startingBalance, balance, isLiability, formatCurrency, currency }) {
  const [hideBalances] = useBalancePrivacy();
  const balanceMoney = (amount) => hideBalances ? <MaskableCurrencyAmount currency={currency} masked /> : formatCurrency(amount);
  const typeLabel = getAccountType(account.type,account.category)?.label || 'Account';
  const categoryLabel = account.category || 'asset';

  return (
    <section className="animate-child mb-4 overflow-hidden">
      <div className="py-3">
        <div className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Current Balance <BalanceVisibilityToggle />
        </div>

        <div
          className={cn(
            'mt-2 flex items-center gap-1 text-3xl font-semibold tracking-tight tabular-nums',
            isLiability ? 'text-red-600 dark:text-red-400' : 'text-foreground'
          )}
        >
          {!hideBalances && isLiability && <span>-</span>}
          {balanceMoney(balance)}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:text-sm">
          {account.institution_name && <><span>{account.institution_name}</span><span>·</span></>}
          <span>{typeLabel}</span>
          {account.is_primary && !account.is_archived && <><span>·</span><span>Primary</span></>}
          <span>·</span>
          <span className="capitalize">{categoryLabel}</span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            Starting balance
            <span className="inline-flex items-center gap-0.5 font-semibold text-foreground">
              {!hideBalances && isLiability && <span>-</span>}
              {balanceMoney(Math.abs(startingBalance))}
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}

export default function AccountDetail() {
  const scope = usePageEntrance();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const currency = useCurrency();
  const formatCurrency = (amount) => (
    <CurrencyAmount amount={amount} currency={currency} compact />
  );

  const accountId = window.location.pathname.split('/').pop();

  const { data: accounts = [] } = useAccounts();
  const { data: allTransactions = [] } = useAllTransactions();
  const { data: categories = [] } = useCategories();
  const { data: savingsGoals = [] } = useSavingsGoals();
  const { data: recurringTransactions = [] } = useRecurringTransactions();

  const recurringById = new Map(recurringTransactions.map((rule) => [rule.id, rule]));
  const goalsById = new Map(savingsGoals.map((goal) => [goal.id, goal]));

  const [deleteOpen, setDeleteOpen] = useState(()=>searchParams.get('action')==='delete');
  const [replacementAccountId, setReplacementAccountId] = useState('');
  const [deleting, setDeleting] = useState(false);

  const account = accounts.find((a) => a.id === accountId);

  const accountTransactions = allTransactions.filter(
    (t) => t.account_id === accountId || t.to_account_id === accountId
  );

  const transactions = accountTransactions.slice(0, 50);

  const replacementAccounts = accounts.filter(
    (a) => a.id !== accountId && a.category === account?.category
  );

  const accountHasFutureReferences =
    recurringTransactions.some(
      (rule) => rule.account_id === accountId || rule.to_account_id === accountId
    ) ||
    savingsGoals.some(
      (goal) => goal.from_account_id === accountId || goal.to_account_id === accountId
    );
  const accountHasBalance = Math.abs(Number(account?.balance) || 0) > 0;
  const accountNeedsReplacement = accountHasFutureReferences || accountHasBalance;

  const handleDeleteTransaction = async (id) => {
    const transaction = allTransactions.find((item) => item.id === id);

    if (!transaction) {
      toast.error('Transaction not found');
      return;
    }

    try {
      const { error } = await supabase.rpc('cero_delete_transaction', {
        p_transaction_id: transaction.id,
      });

      if (error) throw error;

      invalidateScheduledQueries(queryClient);

      toast.success('Transaction deleted');
    } catch (error) {
      console.error('Transaction delete failed:', error);
      toast.error(error.message || 'Could not delete transaction');
    }
  };

  const handleDeleteAccount = async () => {
    if (!account) return;

    if (accountNeedsReplacement && !replacementAccountId) {
      toast.error('Select another account before deleting this account');
      return;
    }

    setDeleting(true);

    try {
      const { error } = await supabase.rpc('cero_delete_account', {
        p_account_id: accountId,
        p_replacement_account_id: replacementAccountId || null,
      });

      if (error) throw error;

      invalidateScheduledQueries(queryClient);

      toast.success('Account deleted');
      navigate('/accounts');
    } catch (error) {
      console.error('Account delete failed:', error);
      toast.error(error.message || 'Could not delete account');
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  if (!account) {
    return (
      <div ref={scope} className="min-h-screen bg-transparent">
        <PageHeader
          title="Account"
          subtitle="Account details and activity"
        />

        <main className="animate-child mx-auto w-full max-w-lg px-4 py-10 text-center">
          <p className="text-muted-foreground">Account not found</p>

          <Button
            variant="ghost"
            onClick={() => navigate('/accounts')}
            className="mt-4"
          >
            Back to Accounts
          </Button>
        </main>
      </div>
    );
  }

  const isLiability = account.category === 'liability';
  const balance = Math.abs(Number(account.balance) || 0);
  const startingBalance = getDerivedStartingBalance({
    account,
    accountId,
    accountTransactions,
    accounts,
  });

  return (
    <div ref={scope} className="min-h-screen bg-transparent">
      <PageHeader
        title={account.name}
        subtitle={getAccountType(account.type,account.category)?.label || 'Account details and activity'}
      />

      <main className="mx-auto w-full max-w-7xl px-4 py-4 pb-24 lg:py-8">
        <div className="mb-4 flex items-center justify-between gap-3 animate-child">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/accounts')}
            className="gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Accounts
          </Button>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate(`/accounts/${accountId}/edit`,{state:{backgroundLocation:location}})}
              aria-label="Edit account"
            >
              <PencilLine className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDeleteOpen(true)}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              aria-label="Delete account"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <AccountBalanceHero
          account={account}
          startingBalance={startingBalance}
          balance={balance}
          isLiability={isLiability}
          formatCurrency={formatCurrency}
          currency={currency}
        />

        <div className="mb-3 flex items-center justify-between animate-child">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Recent Transactions
          </h2>

          <span className="text-xs text-muted-foreground">
            {transactions.length} shown
          </span>
        </div>

        {transactions.length === 0 ? (
          <div className="animate-child">
            <EmptyState
              title="No transactions"
              description="No transactions for this account yet."
            />
          </div>
        ) : (
          <div className="animate-child overflow-hidden rounded-2xl app-card-surface">
            <div className="divide-y divide-border/50">
              {transactions.map((transaction) => (
                <TransactionRow
                  key={transaction.id}
                  transaction={transaction}
                  category={categories.find(
                    (c) => c.id === transaction.category_id
                  )}
                  account={accounts.find(
                    (a) => a.id === transaction.account_id
                  )}
                  toAccount={accounts.find(
                    (a) => a.id === transaction.to_account_id
                  )}
                  recurringRule={recurringById.get(transaction.recurring_transaction_id)}
                  goal={goalsById.get(transaction.savings_goal_id || transaction.goal_id)}
                  formatCurrency={formatCurrency}
                  onDelete={() => handleDeleteTransaction(transaction.id)}
                  onClick={() =>
                    navigate(`/transactions/${transaction.id}/edit`)
                  }
                />
              ))}
            </div>
          </div>
        )}

        <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                Delete Account
              </DialogTitle>

              <p className="text-sm text-muted-foreground">
                {accountHasBalance
                  ? 'This account has a remaining balance. Choose another account to receive that balance before deleting.'
                  : accountHasFutureReferences
                    ? 'This account is used by recurring rules or goals. Choose another account for future activity before deleting.'
                    : accountTransactions.length > 0
                      ? 'Historical transactions will be kept, but this account reference will be removed from them.'
                      : 'This account is not in use and can be deleted safely.'}
              </p>
            </DialogHeader>

            {accountNeedsReplacement && (
              <div className="space-y-2 py-2">
                <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Replace account with
                </label>

                <Select
                  value={replacementAccountId}
                  onValueChange={setReplacementAccountId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select another account" />
                  </SelectTrigger>

                  <SelectContent>
                    {replacementAccounts.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <p className="text-xs text-muted-foreground">
                  {accountHasBalance
                    ? 'The remaining balance will move to this account. Recurring rules and goals will also move here where needed. Historical transactions will not be reassigned.'
                    : 'Recurring rules and goals will use this account for future activity. Historical transactions will not be reassigned.'}
                </p>
              </div>
            )}

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDeleteOpen(false)}
              >
                Cancel
              </Button>

              <Button
                variant="destructive"
                onClick={handleDeleteAccount}
                disabled={
                  deleting ||
                  (accountNeedsReplacement && !replacementAccountId)
                }
              >
                {deleting ? 'Deleting...' : 'Delete Account'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
