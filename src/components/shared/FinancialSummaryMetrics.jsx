import { cn } from '@/lib/utils';

export default function FinancialSummaryMetrics({items}){
  return <div className="grid grid-cols-3 items-start gap-2">{items.map(([label,value,tone],index)=><div key={label} className={cn("min-w-0 flex flex-col gap-1",index===0?"text-left":index===1?"text-center":"text-right")}><span className="text-xs text-muted-foreground">{label}</span><span className={cn("break-words text-sm font-medium tabular-nums",tone)}>{value}</span></div>)}</div>;
}
