import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export default function AllocationStatus({amount,formatCurrency,to,className,style}){
  const raw=Number(amount||0);
  const value=Math.abs(raw)<0.01?0:raw;
  if(to&&value===0)return null;
  const label=value===0?'Fully allocated':value<0?'Overallocated':'Ready to allocate';
  const tone=value===0?'text-[hsl(var(--success))]':value<0?'text-destructive':'text-primary';
  const classes=cn('cero-allocation-status flex w-full min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-left',className);
  const content=<><span className="text-base font-medium">{label}</span><span className={cn('ml-auto inline-flex max-w-full items-center justify-end gap-1 text-lg font-semibold tabular-nums',tone)}>{formatCurrency(value)}{to&&<ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground"/>}</span></>;
  return to?<Link to={to} className={classes} style={style}>{content}</Link>:<div className={classes} style={style} role="status">{content}</div>;
}
