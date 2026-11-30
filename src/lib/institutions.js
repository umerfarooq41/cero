// Personal directory only. No geographic defaults or preloaded institutions.
export function institutionOptions(accounts = [], saved = []) {
 const names=new Map();
 for(const item of saved){const n=item.name?.trim();if(n)names.set(n.toLowerCase(),n);}
 for(const account of accounts){const n=account.institution_name?.trim();if(n&&!names.has(n.toLowerCase()))names.set(n.toLowerCase(),n);}
 return [...names.values()].sort((a,b)=>a.localeCompare(b));
}
