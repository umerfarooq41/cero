import { formatCurrencyNumberText,getCurrencyCode,getCurrencySymbol } from '@/lib/currencies';
import { cn } from '@/lib/utils';
/** Render a monetary value without changing its caller's sign convention. */
export default function CurrencyAmount({amount=0,currency='SAR',className='',variant='regular',masked=false}){
 const code=getCurrencyCode(currency);
 return <span className={cn('cero-currency-amount',variant==='inline'&&'cero-money-inline',variant==='compact'&&'cero-money-compact',className)}>
 {code==='SAR'?<span className="cero-currency-symbol" aria-label="SAR" role="img" style={{mask:'url(/sar.svg) center / contain no-repeat',WebkitMask:'url(/sar.svg) center / contain no-repeat'}}/>:<span>{getCurrencySymbol(code)}</span>}
 {masked
  ? <><span aria-hidden="true">••••••</span><span className="sr-only">Balance hidden</span></>
  : <span>{formatCurrencyNumberText(amount)}</span>}
 </span>;
}
