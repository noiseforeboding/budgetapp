const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup() {
  const rows = [
    ['Category', 'Date', 'Note', 'Amount', 'Type', 'Other'],
    ['Food', new Date('2026-12-28T00:00:00Z'), 'Old', 12.34, 'Expense', '=literal'],
    ['Other', new Date('2026-12-29T00:00:00Z'), 'Second', 7, 'Expense', 'keep too']
  ];
  const sheet = {
    getDataRange: () => ({ getValues: () => rows.map(row => [...row]) }),
    getLastRow: () => rows.length,
    getRange: (r, c, height, width) => ({
      getFormulas: () => [Array(width).fill('')],
      setValues: values => {
        while (rows.length < r) rows.push([]);
        rows[r - 1] = values[0].map(value =>
          typeof value === 'string' && value.startsWith("'=") ? value.slice(1) : value
        );
      }
    })
  };
  const budgetSheet = { getDataRange: () => ({ getValues: () => [['Category', 'Budget Amount'], ['Food', 100]] }) };
  const lock = { waitLock() { this.locked = true; }, hasLock() { return this.locked; }, releaseLock() { this.locked = false; } };
  const context = {
    Date, Number, String, JSON,
    LockService: { getScriptLock: () => lock },
    SpreadsheetApp: { openById: () => ({ getSheetByName: name => name === 'Transactions' ? sheet : budgetSheet }), flush() {} },
    Utilities: { formatDate: date => date.toISOString().slice(0, 10), parseDate: date => new Date(`${date}T00:00:00Z`) },
    Session: { getScriptTimeZone: () => 'UTC' },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ setMimeType: () => JSON.parse(text) }) }
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('apps-script.js', 'utf8'), context);
  return { rows, get: () => context.doGet(), post: payload => context.doPost({ postData: { contents: JSON.stringify(payload) } }) };
}

test('updates only the selected matching row and returns its current row number', () => {
  const api = setup();
  const before = api.get();
  assert.equal(before.transactionUpdates, 1);
  assert.equal(before.transactions[0].sheetRow, 2);
  const { sheetRow, ...expected } = before.transactions[0];
  const transaction = { ...expected, category: 'Other', note: 'New' };
  assert.equal(api.post({ action: 'update', sheetRow, expected, transaction }).status, 'success');
  const after = api.get();
  assert.equal(after.transactions[0].category, 'Other');
  assert.equal(after.transactions[0].note, 'New');
  assert.equal(after.transactions[1].note, 'Second');
  assert.equal(api.rows[1][5], '=literal');
});

test('rejects stale rows and leaves the sheet unchanged', () => {
  const api = setup();
  const { sheetRow, ...expected } = api.get().transactions[0];
  api.rows[1][2] = 'Changed elsewhere';
  const result = api.post({ action: 'update', sheetRow, expected, transaction: { ...expected, category: 'Other' } });
  assert.equal(result.status, 'error');
  assert.equal(api.rows[1][0], 'Food');
  assert.equal(api.rows[1][2], 'Changed elsewhere');
});

test('preserves append support and rejects invalid updates', () => {
  const api = setup();
  const entry = { date: '2026-01-01', type: 'Expense', amount: 5, category: 'Food', note: '=literal' };
  assert.equal(api.post(entry).status, 'success');
  assert.equal(api.get().transactions[2].note, '=literal');
  assert.equal(api.post({ action: 'update', sheetRow: 999, expected: entry, transaction: entry }).status, 'error');
  assert.equal(api.rows.length, 4);
});

test('import atomically skips matching date, note, and amount regardless of category', () => {
  const api = setup();
  assert.equal(api.get().duplicateSafeImports, 1);
  const original = { date: '2026-12-28', type: 'Expense', amount: 12.34, category: 'Other', note: ' old ' };
  assert.equal(api.post({ action: 'import', transaction: original }).status, 'duplicate');
  assert.equal(api.rows.length, 3);
  const differentAmount = { ...original, amount: 12.35 };
  assert.equal(api.post({ action: 'import', transaction: differentAmount }).status, 'success');
  assert.equal(api.post({ action: 'import', transaction: differentAmount }).status, 'duplicate');
  assert.equal(api.rows.length, 4);
  assert.equal(api.post({ action: 'import', transaction: { ...original, note: '' } }).status, 'error');
});
