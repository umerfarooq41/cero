import { getTransactionDeltas } from './transactionEffects.js';
import { toLocalIsoDate } from './dashboardPace.js';

const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d);
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
export function reconstructNetWorth(accounts,transactions,now=new Date()){
  if(!accounts.length)return [];
  const today=toLocalIsoDate(now);
  const known=new Set(accounts.map(a=>a.id));
  const rows=transactions.map(t=>({date:String(t.date||'').slice(0,10),delta:getTransactionDeltas(t,accounts),orphan:!known.has(t.account_id)||(t.type==='transfer'&&!known.has(t.to_account_id))}));
  if(rows.some(r=>!validDate(r.date)))return [];
  const opened=accounts.map(a=>{
    const dates=[String(a.created_at||'').slice(0,10),...rows.filter(r=>Object.hasOwn(r.delta,a.id)).map(r=>r.date)].filter(validDate).sort();
    return {...a,opening:dates[0]};
  });
  if(opened.some(a=>!a.opening||!Number.isFinite(Number(a.balance))))return [];
  // Deleted account identities cannot be recovered from names alone. Only show dates after unresolved entries.
  const lastOrphan=rows.filter(r=>r.orphan).map(r=>r.date).sort().at(-1);
  const start=opened.map(a=>a.opening).sort()[0];
  const points=[];
  const build=(date,type)=>{
    const cutoff=type==='opening'?toLocalIsoDate(new Date(Number(date.slice(0,4)),Number(date.slice(5,7))-1,0)):date;
    if(cutoff<start||(lastOrphan&&cutoff<lastOrphan))return;
    let assets=0,liabilities=0;
    for(const a of opened){
      if(a.opening>cutoff)continue;
      const balance=Number(a.balance)-rows.reduce((sum,r)=>sum+(r.date>cutoff?(r.delta[a.id]||0):0),0);
      if(a.category==='asset')assets+=balance;else liabilities+=Math.abs(balance);
    }
    points.push({date,type,assets:round(assets),liabilities:round(liabilities),value:round(assets-liabilities)});
  };
  let d=new Date(Number(start.slice(0,4)),Number(start.slice(5,7))-1,1);
  while(toLocalIsoDate(d)<=today){
    const first=toLocalIsoDate(d),mid=toLocalIsoDate(new Date(d.getFullYear(),d.getMonth(),15));
    build(first,'opening');
    if(mid<today)build(mid,'midmonth');
    d=new Date(d.getFullYear(),d.getMonth()+1,1);
  }
  return points;
}
