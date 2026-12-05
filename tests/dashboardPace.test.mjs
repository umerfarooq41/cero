import assert from 'node:assert/strict';
import { calculateDiscretionaryPace as calc } from '../src/lib/dashboardPace.js';
const near = (a,b) => assert.ok(Math.abs(a-b)<0.011, `${a} != ${b}`);
const allocations=[{category_id:'family',planned_amount:2500},{category_id:'food',planned_amount:1524}];
const now=new Date(2026,9,13,19);
const tx=(category_id,amount,date,extra={})=>({type:'expense',category_id,amount,date,...extra});
const run=(transactions=[],date=now,month='2026-10')=>calc({allocations,transactions,now:date,currentMonth:month});
let r=run([tx('family',2000,'2026-10-02'),tx('food',215.18,'2026-10-08'),tx('food',16,'2026-10-13'),tx('food',287.5,'2026-10-05',{recurring_transaction_id:'bill'}),tx('food',50,'2026-10-20'),tx('food',40,'2026-09-30')]);
near(r.spent,2518.68);near(r.spentToday,16);near(r.budget,4024);near(r.allowance,(4024-2502.68)/19);near(r.leftToday,r.allowance-16);assert.equal(r.topDriver.categoryId,'family');assert.equal(r.status,'over');
r=run([tx('food',30,'2026-10-12')]);near(r.spentToday,0);near(r.spent,30);
r=run([tx('family',4500,'2026-10-03')]);assert.equal(r.status,'overBudget');near(r.leftToday,0);
assert.equal(calc({allocations:[],currentMonth:'2026-10'}),null);assert.equal(run([] ,now,'bad'),null);
r=run([],new Date(2026,9,1));assert.equal(r.daysRemaining,31);near(r.allowance,4024/31);
r=run([tx('food',10,'2026-10-31')],new Date(2026,9,31));assert.equal(r.daysRemaining,1);near(r.leftToday,4014);
const before=run([]),after=run([tx('food',40,'2026-10-13')]);near(before.allowance,after.allowance);near(before.leftToday-after.leftToday,40);
r=run([tx('food',25,'')]);near(r.spent,0);near(r.spentToday,0);
r=run([tx('food',100,'2026-09-10')],now,'2026-09');assert.equal(r.daysRemaining,0);near(r.leftToday,0);
r=run([tx('food',0.1,'2026-10-13'),tx('food',0.2,'2026-10-13')]);near(r.spentToday,0.3);
r=run([tx('food',4024,'2026-10-13')]);assert.equal(r.status,'over');assert.equal(r.overBudget,false);
console.log('dashboard pace edge cases passed');

// Unplanned and recurring expenses count; transfers do not.
r=run([tx('unplanned',409,'2026-10-13'),tx('food',287.5,'2026-10-13',{recurring_transaction_id:'bill'}),{type:'transfer',amount:500,date:'2026-10-13'}]);
near(r.spent,696.5);near(r.paceSeries[13].actual,696.5);
const billPlan=[{category_id:'food',planned_amount:1000},{source_type:'recurring',source_id:'bill',planned_amount:300}];
const billRun=transactions=>calc({allocations:billPlan,transactions,now,currentMonth:'2026-10'});
const unpaid=billRun([]), paid=billRun([tx('food',300,'2026-10-13',{recurring_transaction_id:'bill'})]);
near(unpaid.outstandingBills,300);near(paid.outstandingBills,0);near(unpaid.leftToday,paid.leftToday);near(paid.spent,300);near(paid.remaining,1000);
