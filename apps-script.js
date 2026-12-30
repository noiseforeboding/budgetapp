// Replace this value with your existing spreadsheet ID before deploying.
const SPREADSHEET_ID = 'YOUR_SPREADSHEET_ID';
const TX_SHEET = 'Transactions';
const BUDGET_SHEET = 'Categories & Budgets';

function jsonOutput(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function txColumns(headers) {
  const names = headers.map(h => String(h).trim());
  const columns = {
    date: names.indexOf('Date'),
    type: names.indexOf('Type'),
    category: names.indexOf('Category'),
    amount: names.indexOf('Amount'),
    note: names.indexOf('Note')
  };
  if ([columns.date, columns.type, columns.category, columns.amount].some(i => i < 0)) {
    throw new Error('Transactions headers must include: Date, Type, Category, Amount (Note optional)');
  }
  return columns;
}

function readTransaction(row, columns) {
  const rawDate = row[columns.date];
  const date = rawDate instanceof Date ? rawDate : new Date(rawDate);
  return {
    date: rawDate && !isNaN(date.getTime()) ? Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd') : '',
    type: String(row[columns.type] || '').trim() || 'Expense',
    category: String(row[columns.category] || '').trim(),
    amount: Number(row[columns.amount] || 0),
    note: columns.note >= 0 ? String(row[columns.note] || '').trim() : ''
  };
}

function validatedTransaction(value, noteColumn) {
  if (!value || typeof value !== 'object') throw new Error('Missing transaction');
  const date = String(value.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Invalid date');
  const dateValue = Utilities.parseDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  if (Utilities.formatDate(dateValue, Session.getScriptTimeZone(), 'yyyy-MM-dd') !== date) throw new Error('Invalid date');
  const type = String(value.type || '').trim();
  const category = String(value.category || '').trim();
  const note = String(value.note || '').trim();
  const amount = Number(value.amount);
  if (!['Expense', 'Income'].includes(type) || !category || !Number.isFinite(amount)) throw new Error('Invalid transaction');
  if (noteColumn < 0 && note) throw new Error('Add a Note column before saving a note');
  return { date, dateValue, type, category, amount, note };
}

function sameFields(a, b) {
  return ['date', 'type', 'category', 'amount', 'note'].every(key => a[key] === b[key]);
}

function literalText(value) {
  return value.startsWith('=') ? "'" + value : value;
}

function importMatchKey(tx) {
  const note = String(tx.note || '').trim().toLowerCase();
  const amount = Number(tx.amount);
  return tx.date && note && Number.isFinite(amount) ? JSON.stringify([tx.date, note, amount.toFixed(2)]) : '';
}

function doGet() {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = ss.getSheetByName(TX_SHEET);
    if (!sheet) throw new Error(`Sheet "${TX_SHEET}" not found`);
    const values = sheet.getDataRange().getValues();
    const columns = txColumns(values[0] || []);
    const transactions = values.slice(1).map((row, i) => ({ row, sheetRow: i + 2 }))
      .filter(item => item.row.some(cell => cell !== '' && cell !== null))
      .map(item => ({ ...readTransaction(item.row, columns), sheetRow: item.sheetRow }));

    const bSheet = ss.getSheetByName(BUDGET_SHEET);
    if (!bSheet) throw new Error(`Sheet "${BUDGET_SHEET}" not found`);
    const bValues = bSheet.getDataRange().getValues();
    const headers = (bValues[0] || []).map(h => String(h).trim());
    const categoryIndex = headers.indexOf('Category');
    const typeIndex = headers.indexOf('Type');
    const amountIndex = headers.indexOf('Budget Amount');
    if (categoryIndex < 0 || amountIndex < 0) throw new Error('Categories & Budgets headers must include: Category, Budget Amount');
    const budgets = {};
    bValues.slice(1).forEach(row => {
      const category = String(row[categoryIndex] || '').trim();
      const type = typeIndex >= 0 ? String(row[typeIndex] || '').trim() : '';
      if (category && (!type || type.toLowerCase() === 'expense')) budgets[category] = Number(row[amountIndex] || 0);
    });
    return jsonOutput({ status: 'success', transactionUpdates: 1, duplicateSafeImports: 1, transactions, budgets });
  } catch (err) {
    return jsonOutput({ status: 'error', message: err.message || String(err) });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(TX_SHEET);
    if (!sheet) throw new Error(`Sheet "${TX_SHEET}" not found`);
    const payload = JSON.parse(e.postData.contents || '{}');
    const values = sheet.getDataRange().getValues();
    const columns = txColumns(values[0] || []);
    if (payload.action && !['update', 'import'].includes(payload.action)) throw new Error('Unknown action');
    const transaction = validatedTransaction(payload.action ? payload.transaction : payload, columns.note);
    if (payload.action === 'import' && !transaction.note) throw new Error('Imported transactions require a note');
    let row;
    if (payload.action === 'update') {
      row = payload.sheetRow;
      if (!Number.isInteger(row) || row < 2 || row > values.length) throw new Error('Transaction row no longer exists');
      if (!payload.expected || !sameFields(readTransaction(values[row - 1], columns), payload.expected)) {
        throw new Error('Transaction changed; refresh before editing');
      }
    } else {
      if (payload.action === 'import' && values.slice(1).some(existing =>
        existing.some(cell => cell !== '' && cell !== null) &&
        importMatchKey(transaction) && importMatchKey(readTransaction(existing, columns)) === importMatchKey(transaction)
      )) {
        return jsonOutput({ status: 'duplicate' });
      }
      row = sheet.getLastRow() + 1;
    }

    const fields = {
      date: transaction.dateValue,
      type: literalText(transaction.type),
      category: literalText(transaction.category),
      amount: transaction.amount,
      note: literalText(transaction.note)
    };
    const width = values[0].length;
    const range = sheet.getRange(row, 1, 1, width);
    const output = payload.action === 'update' ? values[row - 1].slice() : Array(width).fill('');
    if (payload.action === 'update') {
      const formulas = range.getFormulas()[0];
      formulas.forEach((formula, index) => {
        if (formula) output[index] = formula;
        else if (typeof output[index] === 'string') output[index] = literalText(output[index]);
      });
    }
    Object.keys(fields).forEach(key => {
      if (columns[key] >= 0) output[columns[key]] = fields[key];
    });
    range.setValues([output]);
    SpreadsheetApp.flush();
    return jsonOutput({ status: 'success' });
  } catch (err) {
    return jsonOutput({ status: 'error', message: err.message || String(err) });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
