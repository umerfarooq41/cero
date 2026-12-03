import { Eye, EyeOff } from 'lucide-react';
import useBalancePrivacy from '@/hooks/useBalancePrivacy';

export default function BalanceVisibilityToggle() {
  const [hideBalances, setHideBalances] = useBalancePrivacy();
  const Icon = hideBalances ? EyeOff : Eye;
  return (
    <button type="button" aria-label="Hide balances" aria-pressed={hideBalances}
      title={hideBalances ? 'Show balances' : 'Hide balances'}
      className="inline-grid size-10 shrink-0 place-items-center rounded-full text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => setHideBalances(!hideBalances)}>
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}
