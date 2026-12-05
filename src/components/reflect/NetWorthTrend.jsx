import { useReducedMotion } from 'framer-motion';
import useChartScrub from '@/hooks/useChartScrub';
import { useState,useEffect } from 'react';
import { format,subMonths,parseISO } from 'date-fns';
import { Area,AreaChart,ResponsiveContainer,XAxis,YAxis,ReferenceDot } from 'recharts';
import { reconstructNetWorth } from '@/lib/netWorthHistory';
import { toLocalIsoDate } from '@/lib/dashboardPace';
import { supabase } from '@/lib/supabase';
import CurrencyAmount from '@/components/shared/CurrencyAmount';
import BalanceVisibilityToggle from '@/components/shared/BalanceVisibilityToggle';
import useBalancePrivacy from '@/hooks/useBalancePrivacy';
import { SectionHeading } from '@/components/shared/WorkspacePrimitives';
const ranges={'1M':1,'3M':3,'6M':6,'1Y':12,All:Infinity};
export default function NetWorthTrend({accounts,transactions,ready,currency,netWorth,totalAssets,totalLiabilities}){
  const [range,setRange]=useState('6M');
  const [hideBalances] = useBalancePrivacy();
  const reducedMotion=useReducedMotion();
  const now=new Date(),today=toLocalIsoDate(now);
  const historical=ready?reconstructNetWorth(accounts,transactions,new Date(today+'T12:00:00')):[];
  const signature=JSON.stringify(historical);
  useEffect(()=>{
    if(!ready||!navigator.onLine||signature==='[]')return;
    // Optional cache: chart remains usable before migration or when offline.
    supabase.rpc('cero_cache_net_worth_history',{p_points:JSON.parse(signature)}).then(({error})=>{if(error&&error.code!=='PGRST202')console.warn('Net worth cache unavailable',error.message);});
  },[ready,signature]);
  const cutoff=range==='All'?'0000-00-00':toLocalIsoDate(subMonths(now,ranges[range]));
  const data=[...historical.filter(p=>p.date>=cutoff),{date:today,type:'live',assets:totalAssets,liabilities:totalLiabilities,value:netWorth}].map(p=>({...p,label:p.type==='live'?'Today':format(parseISO(p.date),'d MMM'),key:p.date+':'+p.type}));
  const {index,selected,reset,props:scrub}=useChartScrub(data.length,data.length-1);
  const active=data[index],previous=data[index-1],change=previous?active.value-previous.value:null;
  const money=v=><CurrencyAmount amount={v} currency={currency} masked={hideBalances}/>;
  const total=active.assets+active.liabilities;
  return <section className="space-y-3 py-3 border-t border-border lg:border-0">
    <SectionHeading title="Net worth"/>
    <div className="text-center py-2 min-h-[112px]"><p className="text-sm text-muted-foreground">{active.type==='live'?'Current net worth':format(parseISO(active.date),'d MMM yyyy')+(active.type==='opening'?' · Opening':' · Closing')}</p><div className="mt-2 flex items-center justify-center gap-1"><BalanceVisibilityToggle /><p className="cero-primary-amount">{money(active.value)}</p></div>{!hideBalances&&selected!==null&&change!==null&&<p className={'mt-1 text-xs '+(change<0?'text-destructive':'text-[hsl(var(--success))]')}>{change>0?'+':''}{money(change)} since previous point</p>}</div>
    {data.length>1?<div className="cero-chart-scrub h-[180px] lg:h-[240px] min-w-0 touch-pan-y" {...scrub} aria-label="Net worth history" aria-valuetext={active.label}><ResponsiveContainer width="100%" height="100%"><AreaChart key={range} data={data} accessibilityLayer={false} margin={{top:8,left:8,right:8,bottom:0}}><XAxis dataKey="key" tickFormatter={k=>data.find(p=>p.key===k)?.label||''} minTickGap={24} axisLine={false} tickLine={false} tick={{fontSize:11,fill:'hsl(var(--muted-foreground))'}}/><YAxis hide domain={['auto','auto']}/><Area type="linear" dataKey="value" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.09)" strokeWidth={2.5} dot={false} activeDot={false} isAnimationActive={!reducedMotion} animationDuration={650} animationEasing="ease-out"/><ReferenceDot x={active.key} y={active.value} r={4} fill="hsl(var(--background))" stroke="hsl(var(--primary))" strokeWidth={2}/></AreaChart></ResponsiveContainer></div>:<p className="text-xs text-muted-foreground">{ready?'Not enough reliable account history for a trend.':'Loading account history…'}</p>}
    <div className="flex justify-center gap-1" aria-label="Net worth range">{Object.keys(ranges).map(r=><button key={r} type="button" aria-pressed={range===r} onClick={()=>{setRange(r);reset()}} className={'rounded-md px-3 py-2 text-sm font-medium '+(range===r?'bg-primary/10 text-primary':'text-muted-foreground')}>{r}</button>)}</div>
    <div className="grid grid-cols-2 gap-3"><div><p className="text-xs text-muted-foreground">Assets</p><p className="text-sm font-medium">{money(active.assets)}</p></div><div className="text-right"><p className="text-xs text-muted-foreground">Liabilities</p><p className="text-sm font-medium">{money(active.liabilities)}</p></div></div>
    {active.assets>0&&total>0&&<div className="flex h-1.5 overflow-hidden rounded-full bg-destructive"><div className="bg-[hsl(var(--success))]" style={{width:100*active.assets/total+'%'}}/></div>}
    <p className="text-xs text-muted-foreground">Reconstructed opening and mid-month balances. Current balance excludes archived accounts.</p>
  </section>;
}
