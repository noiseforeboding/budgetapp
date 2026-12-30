function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let closedQuote = false;
  const input = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
          closedQuote = true;
        }
      } else {
        field += char;
      }
    } else if (char === '"' && field === '' && !closedQuote) {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
      closedQuote = false;
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some(value => value.trim() !== '')) rows.push(row);
      row = [];
      field = '';
      closedQuote = false;
    } else {
      if (closedQuote || char === '"') throw new Error('Invalid CSV quoting.');
      field += char;
    }
  }
  if (quoted) throw new Error('Unclosed quoted field in CSV.');
  row.push(field);
  if (row.some(value => value.trim() !== '')) rows.push(row);
  const cardHeaders = ['ref', 'transaction date', 'posted date', 'type', 'description', 'category', 'amount'];
  const headerIndex = rows.findIndex(values =>
    values.length === cardHeaders.length &&
    values.every((value, i) => value.trim().toLowerCase() === cardHeaders[i])
  );
  const data = headerIndex >= 0 ? rows.slice(headerIndex) : rows;
  if (data.length < 2) throw new Error('CSV must contain a header and at least one transaction.');
  const width = data[0].length;
  data.slice(1).forEach((values, i) => {
    if (headerIndex >= 0 && values.length > width) {
      const extra = values.length - width;
      const repaired = [...values.slice(0, 4), values.slice(4, 5 + extra).join(','), ...values.slice(5 + extra)];
      repaired.repaired = true;
      data[i + 1] = repaired;
    } else if (values.length !== width) {
      throw new Error(`CSV transaction row ${i + 1} has the wrong number of columns.`);
    }
  });
  return data;
}

function parseImportDate(value, format) {
  const text = value.trim();
  let year, month, day;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (match) {
    [, year, month, day] = match;
  } else {
    match = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(text);
    if (!match || !['mdy', 'dmy'].includes(format)) return null;
    year = match[3];
    month = format === 'mdy' ? match[1] : match[2];
    day = format === 'mdy' ? match[2] : match[1];
  }
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseImportAmount(value) {
  let text = value.trim();
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1).trim();
  } else if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1).trim();
  } else if (text.startsWith('+')) {
    text = text.slice(1).trim();
  }
  text = text.replace(/^\$\s*/, '');
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(text)) return null;
  const amount = Number(text.replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount === 0) return null;
  return negative ? -amount : amount;
}

function importMatchKey(tx) {
  const dateText = String(tx.date || '');
  const date = parseImportDate(dateText.replace(/^(\d{4}-\d{2}-\d{2})T.*$/, '$1'), 'mdy');
  const note = String(tx.note || '').trim().toLowerCase();
  const amount = Number(tx.amount);
  if (!date || !note || !Number.isFinite(amount)) return '';
  return JSON.stringify([date, note, amount.toFixed(2)]);
}

function filterNewTransactions(entries, existing) {
  const keys = new Set(existing.map(importMatchKey).filter(Boolean));
  return entries.filter(entry => {
    const key = importMatchKey(entry);
    if (!key || keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}

if (typeof module !== 'undefined') {
  module.exports = { parseCsv, parseImportDate, parseImportAmount, importMatchKey, filterNewTransactions };
}
