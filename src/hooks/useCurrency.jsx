import { useQuery } from '@tanstack/react-query';
import { getUserSettings } from '@/lib/budgetData';
import { useAuth } from '@/lib/AuthContext';
import CurrencyAmount from '@/components/shared/CurrencyAmount';

export function useCurrency() {
  const { session } = useAuth();

  const { data: currencyCode = 'SAR' } = useQuery({
    queryKey: ['currency-code', session?.user?.id],
    queryFn: async () => {
      const settings = await getUserSettings();
      return settings?.currency || 'SAR';
    },
    enabled: Boolean(session?.user?.id),
    staleTime: 5 * 60_000,
  });

  return currencyCode;
}

export function useCurrencyFormatter() {
  const currencyCode = useCurrency();

  return (amount) => formatCurrency(amount, currencyCode);
}

export function formatCurrency(amount, currency = 'SAR') {
  return <CurrencyAmount amount={Math.abs(amount || 0)} currency={currency}/>;
}
