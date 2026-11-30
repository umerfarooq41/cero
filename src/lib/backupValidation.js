export function validateCeroBackup(backup) {
  if (
    !backup ||
    backup.format !== "cero-backup" ||
    ![1, 2].includes(Number(backup.version))
  ) {
    throw new Error("This is not a supported Cero backup.");
  }

  const sections = [
    "accounts",
    "categories",
    "transactions",
    "budget_plans",
    "recurring_transactions",
    "savings_goals",
    "goal_contributions",
    ...(backup.version >= 2 ? ["auto_sweep_decisions"] : []),
    "user_settings",
  ];

  if (!backup.data || typeof backup.data !== "object" || Array.isArray(backup.data)) {
    throw new Error("Cero backup data is missing.");
  }

  sections.forEach((section) => {
    if (!Array.isArray(backup.data[section])) {
      throw new Error(`Cero backup section "${section}" is missing or invalid.`);
    }
    if (backup.data[section].some(row => !row || typeof row !== "object" || Array.isArray(row))) {
      throw new Error(`Cero backup section "${section}" contains invalid records.`);
    }
  });

  if (backup.data.institutions !== undefined) {
    const names = new Set();
    if (!Array.isArray(backup.data.institutions)) throw new Error('Invalid institutions section');
    for (const item of backup.data.institutions) {
      const name = item?.name;
      if (typeof name !== 'string' || !name.trim() || name !== name.trim() || name.length > 120 || names.has(name.toLowerCase())) throw new Error('Invalid or duplicate institution name');
      names.add(name.toLowerCase());
    }
  }
  const primaryAccounts = backup.data.accounts.filter(a => a.is_primary === true && !a.is_archived);
  if (primaryAccounts.length > 1) throw new Error("Cero backup contains multiple active primary accounts.");
  for (const account of backup.data.accounts) {
    if (account.institution_name != null && (typeof account.institution_name !== 'string' || account.institution_name.trim().length > 120)) throw new Error("Invalid institution name in backup.");
    if (account.is_primary != null && typeof account.is_primary !== 'boolean') throw new Error("Invalid primary account flag in backup.");
    if (account.is_primary && account.category !== 'asset') throw new Error("A liability cannot be a primary account.");
  }
  if (backup.data.user_settings.length > 1) {
    throw new Error("Cero backup contains multiple settings records.");
  }

  return true;
}

