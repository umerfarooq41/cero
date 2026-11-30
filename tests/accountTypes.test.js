import test from 'node:test';
import assert from 'node:assert/strict';
import {accountTypes,getAccountType,groupAccounts,getPrimaryAccount,accountDisplayName,accountMatches} from '../src/lib/accountTypes.js';
test('every selectable type has a category and group',()=>{assert.equal(new Set(accountTypes.map(t=>t.value)).size,10);for(const t of accountTypes){assert.ok(['asset','liability'].includes(t.category));assert.ok(t.group);}});
test('legacy other retains its category',()=>{assert.equal(getAccountType('other','asset').value,'other_asset');assert.equal(getAccountType('other','liability').value,'other_liability');assert.equal(getAccountType('unknown'),null);});
test('primary group and account come first without mutating input',()=>{const rows=[{name:'Bank',type:'checking'},{name:'A',type:'digital_wallet'},{name:'Z',type:'digital_wallet',is_primary:true}];const groups=groupAccounts(rows);assert.equal(groups[0].group,'Digital wallets');assert.equal(groups[0].accounts[0].name,'Z');assert.equal(rows[0].name,'Bank');});

test('primary default excludes archived accounts and liabilities',()=>{assert.equal(getPrimaryAccount([{id:'old',is_primary:true,is_archived:true,category:'asset'},{id:'debt',is_primary:true,category:'liability'},{id:'main',is_primary:true,category:'asset'}]).id,'main');assert.equal(getPrimaryAccount([]),null);});
test('account search includes institution and type',()=>{const a={name:'Main',institution_name:'Al Rajhi Bank',type:'checking'};assert.equal(accountDisplayName(a),'Main · Al Rajhi Bank');assert.ok(accountMatches(a,'rajhi'));assert.ok(accountMatches(a,'checking'));assert.ok(!accountMatches(a,'loan'));});
