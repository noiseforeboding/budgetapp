const test = require('node:test');
const assert = require('node:assert/strict');
process.env.TZ = 'America/Toronto';
const { formatLogDate, dateInputValue, getExpenseCategories, sameTransactionFields, countMatchingTransactions, assignTransactionIds } = require('./tx-utils.js');

test('formats log dates and restores sheet timestamps to date inputs', () => {
  assert.equal(formatLogDate('2026-12-28'), 'Dec 28');
  assert.equal(formatLogDate('2026-01-01'), 'Jan 1');
  assert.equal(dateInputValue('2026-12-28T05:00:00.000Z'), '2026-12-28');
  assert.equal(formatLogDate('not a date'), 'not a date');
  assert.equal(dateInputValue('not a date'), '');
});

test('offers Uncategorized first even without a budget category', () => {
  assert.deepEqual(getExpenseCategories({ Food: 50 }), ['Uncategorized', 'Food']);
  assert.deepEqual(getExpenseCategories({ Food: 50, Uncategorized: 0 }), ['Uncategorized', 'Food']);
  assert.deepEqual(getExpenseCategories({}), ['Uncategorized']);
});

test('preserves the sheet row and compares exact values when confirming a save', () => {
  const tx = { date: '2026-01-01', type: 'Expense', amount: 5, category: 'Food', note: 'Lunch', sheetRow: 4 };
  assert.equal(assignTransactionIds([tx])[0].sheetRow, 4);
  assert.equal(sameTransactionFields(tx, { ...tx }), true);
  assert.equal(sameTransactionFields(tx, { ...tx, category: 'food' }), false);
  assert.equal(sameTransactionFields(tx, { ...tx, amount: 5.001 }), false);
  assert.equal(countMatchingTransactions([tx, { ...tx, category: 'Other' }], tx), 1);
  assert.equal(countMatchingTransactions([tx, { ...tx }], tx), 2);
});
