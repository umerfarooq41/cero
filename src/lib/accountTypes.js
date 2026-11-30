// Account classification and presentation shared across the app.
export const accountTypes = Object.freeze([
  ['checking','Current / Checking','asset','Bank accounts'],
  ['savings','Savings','asset','Bank accounts'],
  ['digital_wallet','Digital wallet','asset','Digital wallets'],
  ['investment','Investment','asset','Investments'],
  ['cash','Cash','asset','Cash'],
  ['other_asset','Other asset','asset','Other assets'],
  ['credit_card','Credit card','liability','Credit cards'],
  ['loan','Loan','liability','Loans'],
  ['installment','Installment / BNPL','liability','Installments'],
  ['other_liability','Other debt','liability','Other debts'],
].map(([value,label,category,group]) => Object.freeze({value,label,category,group})));
export function getAccountType(type, legacyCategory) {
  if (type === 'other') return accountTypes.find(t => t.value === (legacyCategory === 'asset' ? 'other_asset' : legacyCategory === 'liability' ? 'other_liability' : '')) ?? null;
  return accountTypes.find(t => t.value === type) ?? null;
}

export function groupAccounts(accounts) {
  const order = [...new Set(accountTypes.map(t => t.group)), 'Other accounts'];
  const groups = new Map();
  for (const account of accounts) {
    const group = getAccountType(account.type, account.category)?.group || 'Other accounts';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(account);
  }
  return order.filter(group => groups.has(group)).map(group => ({
    group, accounts: groups.get(group).sort((a,b) => Number(Boolean(b.is_primary&&!b.is_archived))-Number(Boolean(a.is_primary&&!a.is_archived)) || String(a.name).localeCompare(String(b.name)))
  })).sort((a,b)=>Number(b.accounts.some(a=>a.is_primary&&!a.is_archived))-Number(a.accounts.some(a=>a.is_primary&&!a.is_archived)));
}

export function getPrimaryAccount(accounts = []) {
  return accounts.find(a => a.is_primary && !a.is_archived && a.category === 'asset') ?? null;
}
export function accountDisplayName(account) {
  if (!account) return '';
  const name = account.name || 'Account';
  return account.institution_name && account.institution_name.toLowerCase() !== name.toLowerCase() ? name + ' · ' + account.institution_name : name;
}
export function accountMatches(account, query = '') {
  const q = query.trim().toLowerCase();
  return [accountDisplayName(account), getAccountType(account.type,account.category)?.label].some(v => String(v || '').toLowerCase().includes(q));
}
