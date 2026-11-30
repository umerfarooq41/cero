import test from 'node:test';
import assert from 'node:assert/strict';
import {accountTypes,getAccountType,groupAccounts} from '../src/lib/accountTypes.js';
test('every selectable type has a category and group',()=>{assert.equal(new Set(accountTypes.map(t=>t.value)).size,10);for(const t of accountTypes){assert.ok(['asset','liability'].includes(t.category));assert.ok(t.group);}});
test('legacy other retains its category',()=>{assert.equal(getAccountType('other','asset').value,'other_asset');assert.equal(getAccountType('other','liability').value,'other_liability');assert.equal(getAccountType('unknown'),null);});
test('primary group and account come first without mutating input',()=>{const rows=[{name:'Bank',type:'checking'},{name:'A',type:'digital_wallet'},{name:'Z',type:'digital_wallet',is_primary:true}];const groups=groupAccounts(rows);assert.equal(groups[0].group,'Digital wallets');assert.equal(groups[0].accounts[0].name,'Z');assert.equal(rows[0].name,'Bank');});
