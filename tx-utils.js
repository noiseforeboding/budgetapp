const TRANSACTION_EDIT_KEY = 'transactionEdits';

function parseTxDate(value) {
  if (!value) return null;
  if (value instanceof Date && !isNaN(value)) return value;

  const s = String(value).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));

  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function formatLogDate(value) {
  const date = parseTxDate(value);
  return date ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : (value || '-');
}

function dateInputValue(value) {
  const date = parseTxDate(value);
  if (!date) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getExpenseCategories(budgets) {
  const budgetCategories = Object.keys(budgets);
  const uncategorized = budgetCategories.find(cat => cat.trim().toLowerCase() === 'uncategorized') || 'Uncategorized';
  return [uncategorized, ...budgetCategories.filter(cat => cat.trim().toLowerCase() !== 'uncategorized')];
}

function simpleHash(value) {
  let hash = 0;
  const str = String(value || '');
  for (let i = 0; i < str.length; i += 1) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

function getTxSignature(tx) {
  const amount = Number(tx.amount ?? tx.Amount ?? 0);
  const normalizedAmount = Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
  return [
    String(tx.type || '').trim().toLowerCase(),
    normalizedAmount,
    String(tx.category || '').trim().toLowerCase(),
    String(tx.date || '').trim().toLowerCase(),
    String(tx.note || '').trim().toLowerCase()
  ].join('|');
}

function normalizeTx(raw) {
  return {
    type: String(raw.type || raw.Type || 'Expense').trim() || 'Expense',
    amount: Number(raw.amount ?? raw.Amount ?? 0),
    category: String(raw.category || raw.Category || '').trim(),
    date: String(raw.date || raw.Date || '').trim(),
    note: String(raw.note || raw.Note || '').trim()
  };
}

function sameTransactionFields(a, b) {
  const left = normalizeTx(a);
  const right = normalizeTx(b);
  return left.date === right.date && left.type === right.type &&
    left.category === right.category && left.amount === right.amount && left.note === right.note;
}

function countMatchingTransactions(list, entry) {
  return list.filter(tx => sameTransactionFields(tx, entry)).length;
}

function assignTransactionIds(list) {
  const seen = new Map();
  return list.map((raw) => {
    const tx = normalizeTx(raw);
    const signature = getTxSignature(tx);
    const occurrence = (seen.get(signature) || 0) + 1;
    seen.set(signature, occurrence);
    return {
      ...tx,
      sheetRow: Number.isInteger(raw.sheetRow) && raw.sheetRow >= 2 ? raw.sheetRow : null,
      id: `tx-${simpleHash(signature)}-${occurrence}`
    };
  });
}

function loadTransactionState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(TRANSACTION_EDIT_KEY) || '{"edits":{}}');
    return {
      edits: parsed && typeof parsed === 'object' && parsed.edits && typeof parsed.edits === 'object' ? parsed.edits : {}
    };
  } catch {
    return { edits: {} };
  }
}

function saveTransactionState(state) {
  localStorage.setItem(TRANSACTION_EDIT_KEY, JSON.stringify(state));
}

function applyTransactionEdits(list) {
  const { edits } = loadTransactionState();
  return list.map(tx => (edits[tx.id] ? { ...tx, ...edits[tx.id] } : tx));
}

if (typeof module !== 'undefined') {
  module.exports = { formatLogDate, dateInputValue, getExpenseCategories, sameTransactionFields, countMatchingTransactions, assignTransactionIds };
}
