// Proposed extended account types; do not wire into persisted accounts until the SQL migration is applied.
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
