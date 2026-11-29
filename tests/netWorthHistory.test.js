import test from 'node:test';
import assert from 'node:assert/strict';
import {reconstructNetWorth} from '../src/lib/netWorthHistory.js';
test('opening excludes first-day expense; midmonth includes fifteenth',()=>{
 const accounts=[{id:'a',category:'asset',balance:800,created_at:'2026-01-01'}];
 const transactions=[{account_id:'a',type:'expense',amount:100,date:'2026-02-01'},{account_id:'a',type:'expense',amount:100,date:'2026-02-15'}];
 const rows=reconstructNetWorth(accounts,transactions,new Date(2026,1,20));
 assert.equal(rows.find(p=>p.date==='2026-02-01').value,1000);
 assert.equal(rows.find(p=>p.date==='2026-02-15').value,800);
});
test('new account does not erase older points and transfer preserves worth',()=>{
 const a=[{id:'a',category:'asset',balance:800,created_at:'2026-01-01'},{id:'b',category:'asset',balance:200,created_at:'2026-02-10'}];
 const t=[{account_id:'a',to_account_id:'b',type:'transfer',amount:200,date:'2026-02-10'}];
 const p=reconstructNetWorth(a,t,new Date(2026,1,20));
 assert.equal(p.find(x=>x.date==='2026-01-15').value,1000);
 assert.equal(p.find(x=>x.date==='2026-02-15').value,1000);
});
