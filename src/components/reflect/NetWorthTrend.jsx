import { useMemo } from 'react';
import { format } from 'date-fns';
import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts';
import { getTransactionDeltas } from '@/lib/transactionEffects';
import { toLocalIsoDate } from '@/lib/dashboardPace';
import { CurrencyAmount } from './ReflectSummaryCard';
import { SectionHeading } from '@/components/shared/WorkspacePrimitives';

export function reconstructNetWorth(accounts,transactions,now=new Date()){
  if(!accounts.length)return [];
  const today=toLocalIsoDate(now);
  const dates=accounts.map(a=>String(a.created_at||'').slice(0,10));
  // Only show history for a period during which all currently included accounts existed.
  if(dates.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)))return [];
  const start=dates.sort().at(-1);
  const rows=transactions.map(t=>({date:String(t.date||'').slice(0,10),delta:getTransactionDeltas(t,accounts)}));
  if(rows.some(r=>Object.keys(r.delta).length&&!/^\d{4}-\d{2}-\d{2}$/.test(r.date)))return [];
  const points=[];
  for(let i=5;i>=0;i--){
    const end=i===0?now:new Date(now.getFullYear(),now.getMonth()-i+1,0);
    const date=toLocalIsoDate(end);
    if(date<start||date>today)continue;
    const later=rows.filter(r=>r.date>date);
    const value=accounts.reduce((sum,a)=>{
      const balance=Number(a.balance||0)-later.reduce((n,r)=>n+(Number(r.delta[a.id])||0),0);
      return sum+(a.category==='asset'?balance:-Math.abs(balance));
    },0);
    points.push({month:format(end,'MMM'),value:Math.round(value*100)/100});
  }
  return points;
}
export default function NetWorthTrend({accounts,transactions,ready,currency,netWorth,totalAssets,totalLiabilities}){
  const data=useMemo(()=>ready?reconstructNetWorth(accounts,transactions):[],[accounts,transactions,ready]);
  const money=v=><CurrencyAmount amount={v} currency={currency} compact/>;
  return <section className="space-y-3 py-3 border-t border-border lg:border-0">
    <SectionHeading title="Net worth"/>
    <div className="text-center py-2"><p className="text-sm text-muted-foreground">Current net worth</p><p className="cero-primary-amount mt-2">{money(netWorth)}</p></div>
    {data.length>1?<><div className="h-[180px] lg:h-[240px] min-w-0"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{top:8,left:8,right:8,bottom:0}}><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fontSize:12,fill:'hsl(var(--muted-foreground))'}}/><YAxis hide domain={['auto','auto']}/><Tooltip formatter={v=>[money(v),'Net worth']}/><Area type="linear" dataKey="value" stroke="hsl(var(--success))" fill="hsl(var(--success) / 0.09)" strokeWidth={2.5} dot={{r:3}} isAnimationActive={false}/></AreaChart></ResponsiveContainer></div><p className="text-xs text-muted-foreground">Reconstructed from recorded transactions for current accounts · latest 6 months</p></>:<p className="text-xs text-muted-foreground">{ready?'Not enough reliable account history for a trend.':'Loading account history…'}</p>}
    <div className="grid grid-cols-2 gap-3"><div><p className="text-xs text-muted-foreground">Assets</p><p className="text-sm font-medium">{money(totalAssets)}</p></div><div className="text-right"><p className="text-xs text-muted-foreground">Liabilities</p><p className="text-sm font-medium">{money(totalLiabilities)}</p></div></div>
    {totalAssets>0&&totalLiabilities>=0&&<div className="flex h-1.5 overflow-hidden rounded-full bg-destructive"><div className="bg-[hsl(var(--success))]" style={{width:100*totalAssets/(totalAssets+totalLiabilities)+'%'}}/></div>}
  </section>;
}
