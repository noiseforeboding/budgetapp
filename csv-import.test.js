const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCsv, parseImportDate, parseImportAmount, importMatchKey, filterNewTransactions } = require('./csv-import.js');

test('parses quoted CSV fields, escaped quotes, and embedded newlines', () => {
  const rows = parseCsv('\uFEFFDate,Description,Amount\r\n2026-01-02,"Store, ""Main""\nbranch",12.34\r\n');
  assert.deepEqual(rows[1], ['2026-01-02', 'Store, "Main"\nbranch', '12.34']);
  assert.throws(() => parseCsv('Date,Amount\n"unclosed,1'), /Unclosed/);
  assert.throws(() => parseCsv('Date,Amount\n2026-01-01'), /wrong number/);
});

test('finds the card export table and flags descriptions with unquoted commas', () => {
  const rows = parseCsv('MY ACCOUNT TRANSACTIONS\nSTART DATE,END DATE\n2026-01-01,2026-01-31\nREF,TRANSACTION DATE,POSTED DATE,TYPE,DESCRIPTION,Category,AMOUNT\n1,2026-01-02,2026-01-03,Purchase,Store, Inc.,Shopping,12.34\n');
  assert.equal(rows.length, 2);
  assert.deepEqual(Array.from(rows[1]), ['1', '2026-01-02', '2026-01-03', 'Purchase', 'Store, Inc.', 'Shopping', '12.34']);
  assert.equal(rows[1].repaired, true);
});

test('validates dates and makes numeric date ordering explicit', () => {
  assert.equal(parseImportDate('2026-02-03', ''), '2026-02-03');
  assert.equal(parseImportDate('02/03/2026', 'mdy'), '2026-02-03');
  assert.equal(parseImportDate('02/03/2026', 'dmy'), '2026-03-02');
  assert.equal(parseImportDate('02/30/2026', 'mdy'), null);
  assert.equal(parseImportDate('02/03/2026', ''), null);
});

test('validates signed amounts without silently changing malformed values', () => {
  assert.equal(parseImportAmount('($1,234.50)'), -1234.5);
  assert.equal(parseImportAmount('-4.5'), -4.5);
  assert.equal(parseImportAmount('0'), null);
  assert.equal(parseImportAmount('1,23.45'), null);
  assert.equal(parseImportAmount('1.234'), null);
});

test('matches date, note and amount without depending on category', () => {
  const base = { date: '2026-01-02', amount: 12.5, note: 'Store', category: 'Food' };
  assert.equal(
    importMatchKey({ date: '01/02/2026', amount: 12.5, note: ' Store ', category: 'Food' }),
    importMatchKey({ date: '2026-01-02T00:00:00.000Z', amount: 12.5, note: 'store', category: 'Other' })
  );
  assert.notEqual(importMatchKey(base), importMatchKey({ ...base, amount: 12.51 }));
  assert.notEqual(importMatchKey(base), importMatchKey({ ...base, note: 'Other' }));
  assert.notEqual(importMatchKey(base), importMatchKey({ ...base, date: '2026-01-03' }));
  assert.equal(importMatchKey({ ...base, note: '' }), '');
});

test('skips matches already in the sheet and repeated selected rows', () => {
  const existing = { date: '2026-01-02', amount: 12.5, note: 'Store', category: 'Food' };
  const fresh = { date: '2026-01-03', amount: 12.5, note: 'Store', category: 'Food' };
  assert.deepEqual(filterNewTransactions([{ ...existing, category: 'Other' }, fresh, { ...fresh }, { ...fresh, amount: 13 }], [existing]),
    [fresh, { ...fresh, amount: 13 }]);
});
