import { formatCurrencyNumberText } from '@/lib/currencies';
import CurrencyAmount from '@/components/shared/CurrencyAmount';
export function formatPlanNumber(value=0){return formatCurrencyNumberText(Number(value||0));}
export default function PlanMoney({amount,currency,className=''}){return <CurrencyAmount amount={amount} currency={currency} className={className}/>;}
