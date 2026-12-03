import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDueDateAfterOccurrences,
  calculateNextDueDate,
  getIncomeExpensePostAction,
  getRecurringStatus,
  getUpcomingRecurringRules,
} from '../src/lib/recurringTransactions.js';

test('recurring schedules calculate next dates for supported frequencies', () => {
  assert.equal(calculateNextDueDate('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(calculateNextDueDate('2026-01-01', 'weekly'), '2026-01-08');
  assert.equal(calculateNextDueDate('2026-01-01', 'biweekly'), '2026-01-15');
  assert.equal(calculateNextDueDate('2026-01-01', 'quarterly'), '2026-04-01');
  assert.equal(calculateNextDueDate('2026-01-01', 'yearly'), '2027-01-01');
});

test('recurring schedule advances by multiple occurrences', () => {
  assert.equal(calculateDueDateAfterOccurrences('2026-01-31', 'monthly', 2), '2026-03-28');
});

test('recurring status identifies paused, overdue, due-today and upcoming rules', () => {
  assert.equal(getRecurringStatus({ is_active: false, next_due_date: '2026-11-02' }, '2026-11-02').key, 'paused');
  assert.equal(getRecurringStatus({ is_active: true, next_due_date: '2026-11-01' }, '2026-11-02').key, 'overdue');
  assert.equal(getRecurringStatus({ is_active: true, next_due_date: '2026-11-02' }, '2026-11-02').key, 'due_today');
  assert.equal(getRecurringStatus({ is_active: true, next_due_date: '2026-11-05' }, '2026-11-02').daysUntilDue, 3);
});

test('upcoming rules exclude paused items and honor the requested limit', () => {
  const rules = [
    { id: 'later', is_active: true, next_due_date: '2026-11-10' },
    { id: 'paused', is_active: false, next_due_date: '2026-11-01' },
    { id: 'soon', is_active: true, next_due_date: '2026-11-03' },
  ];
  assert.deepEqual(getUpcomingRecurringRules(rules, 1).map((rule) => rule.id), ['soon']);
});

test('income and expense actions allow early posting for an outstanding occurrence', () => {
  const future = { is_active: true, next_due_date: '2026-12-05', account_id: 'main', amount: 287.50 };
  assert.equal(getIncomeExpensePostAction({ ...future, type: 'expense' }, '2026-12-04'), 'Post early');
  assert.equal(getIncomeExpensePostAction({ ...future, type: 'income' }, '2026-12-04'), 'Receive early');
  assert.equal(getIncomeExpensePostAction({ ...future, type: 'expense' }, '2026-12-05'), 'Post');
  assert.equal(getIncomeExpensePostAction({ ...future, type: 'income' }, '2026-12-05'), 'Receive');

  const partial = { ...future, type: 'income', occurrence: { paid: 100, remaining: 187.50 } };
  assert.equal(getIncomeExpensePostAction(partial, '2026-12-04'), 'Receive early');
  assert.equal(getIncomeExpensePostAction(partial, '2026-12-06'), 'Receive remaining');
});

test('no early post action for a closed, undated, unfunded or non-income/expense rule', () => {
  const future = { type: 'expense', is_active: true, next_due_date: '2026-12-05', account_id: 'main', amount: 287.50 };
  const unavailable = [
    { is_active: false },
    { is_archived: true },
    { completed_at: '2026-12-03' },
    { next_due_date: null },
    { account_id: null },
    { occurrence: { paid: 287.50, remaining: 0 } },
    { type: 'transfer' },
  ];

  for (const override of unavailable) {
    assert.equal(getIncomeExpensePostAction({ ...future, ...override }, '2026-12-04'), null);
  }
});
