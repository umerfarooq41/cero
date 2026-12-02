import test from 'node:test';
import assert from 'node:assert/strict';
import {attachGoalFundingProgress,getGoalRemaining,getGoalProgress,getFixedGoalContributionAmount} from '../src/lib/goals.js';
const goal={id:'g',target_amount:11000,starting_amount:0,current_amount:11000};
const contributions=[3667,3667,3667].map(amount=>({type:'transfer',savings_goal_id:'g',amount}));
const rent={type:'expense',funded_by_goal_id:'g',amount:11000};
test('historical overfunding and linked expense preserve completion',()=>{
 const [g]=attachGoalFundingProgress([goal],[...contributions,rent]);
 assert.equal(g.funded_amount,11001);assert.equal(g.funds_used_amount,11000);assert.equal(g.current_amount,1);assert.equal(getGoalRemaining(g),0);assert.equal(getGoalProgress(g),100);
});
test('removing payment restores funds without changing contributions',()=>{
 const [g]=attachGoalFundingProgress([goal],contributions);assert.equal(g.current_amount,11001);assert.equal(g.funded_amount,11001);
});
test('legacy withdrawal is spending, not contribution',()=>{
 const [g]=attachGoalFundingProgress([{...goal,target_amount:8000,current_amount:8000}],[{type:'transfer',savings_goal_id:'g',amount:8000},{type:'transfer',savings_goal_id:'g',amount:8000,note:'Use Family Loan funds'}]);
 assert.equal(g.current_amount,0);assert.equal(g.funded_amount,8000);assert.equal(getGoalRemaining(g),0);
});
test('goal-funded recurring debt is spending',()=>{
 const [g]=attachGoalFundingProgress([goal],[...contributions,{type:'transfer',funded_by_goal_id:'g',recurring_transaction_id:'debt',amount:2000}]);assert.equal(g.current_amount,9001);assert.equal(g.funds_used_amount,2000);
});
test('legacy missing starting amount does not count withdrawals twice',()=>{
 const [g]=attachGoalFundingProgress([{...goal,starting_amount:null}], [...contributions,rent]);assert.equal(g.starting_amount,0);assert.equal(g.current_amount,1);
});
test('last fixed installment covers exact remainder',()=>{
 assert.equal(getFixedGoalContributionAmount({...goal,duration_count:3,current_amount:7334,posted_occurrence_count:2}),3666);
 assert.equal(Math.round(getFixedGoalContributionAmount({target_amount:100.03,starting_amount:0,current_amount:66.68,duration_count:3,posted_occurrence_count:2})*100),3335);
});
