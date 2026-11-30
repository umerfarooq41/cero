// Local naming directory; institution artwork is deliberately not used.
export const institutions = [
  {
    "id": "sa-alrajhi",
    "country": "SA",
    "name": "Al Rajhi Bank",
    "kind": "bank",
    "aliases": [
      "Alrajhi",
      "الراجحي"
    ]
  },
  {
    "id": "sa-snb",
    "country": "SA",
    "name": "Saudi National Bank",
    "kind": "bank",
    "aliases": [
      "SNB",
      "Al Ahli"
    ]
  },
  {
    "id": "sa-riyad",
    "country": "SA",
    "name": "Riyad Bank",
    "kind": "bank",
    "aliases": []
  },
  {
    "id": "sa-alinma",
    "country": "SA",
    "name": "Alinma Bank",
    "kind": "bank",
    "aliases": []
  },
  {
    "id": "sa-albilad",
    "country": "SA",
    "name": "Bank Albilad",
    "kind": "bank",
    "aliases": []
  },
  {
    "id": "sa-sab",
    "country": "SA",
    "name": "Saudi Awwal Bank",
    "kind": "bank",
    "aliases": [
      "SAB"
    ]
  },
  {
    "id": "sa-bsf",
    "country": "SA",
    "name": "Banque Saudi Fransi",
    "kind": "bank",
    "aliases": [
      "BSF"
    ]
  },
  {
    "id": "sa-anb",
    "country": "SA",
    "name": "Arab National Bank",
    "kind": "bank",
    "aliases": [
      "ANB"
    ]
  },
  {
    "id": "sa-stc",
    "country": "SA",
    "name": "STC Bank",
    "kind": "bank",
    "aliases": [
      "stc pay"
    ]
  },
  {
    "id": "sa-urpay",
    "country": "SA",
    "name": "urpay",
    "kind": "wallet",
    "aliases": []
  },
  {
    "id": "sa-d360",
    "country": "SA",
    "name": "D360 Bank",
    "kind": "bank",
    "aliases": []
  },
  {
    "id": "sa-awaed",
    "country": "SA",
    "name": "Awaed",
    "kind": "investment",
    "aliases": []
  },
  {
    "id": "sa-tabby",
    "country": "SA",
    "name": "Tabby",
    "kind": "installment",
    "aliases": []
  },
  {
    "id": "sa-tamara",
    "country": "SA",
    "name": "Tamara",
    "kind": "installment",
    "aliases": []
  },
  {
    "id": "pk-meezan",
    "country": "PK",
    "name": "Meezan Bank",
    "kind": "bank",
    "aliases": []
  },
  {
    "id": "pk-hbl",
    "country": "PK",
    "name": "HBL",
    "kind": "bank",
    "aliases": [
      "Habib Bank"
    ]
  },
  {
    "id": "pk-ubl",
    "country": "PK",
    "name": "UBL",
    "kind": "bank",
    "aliases": [
      "United Bank"
    ]
  },
  {
    "id": "pk-alfalah",
    "country": "PK",
    "name": "Bank Alfalah",
    "kind": "bank",
    "aliases": []
  },
  {
    "id": "pk-allied",
    "country": "PK",
    "name": "Allied Bank",
    "kind": "bank",
    "aliases": []
  },
  {
    "id": "pk-standard-chartered",
    "country": "PK",
    "name": "Standard Chartered",
    "kind": "bank",
    "aliases": []
  },
  {
    "id": "pk-faysal",
    "country": "PK",
    "name": "Faysal Bank",
    "kind": "bank",
    "aliases": []
  },
  {
    "id": "pk-alhabib",
    "country": "PK",
    "name": "Bank AL Habib",
    "kind": "bank",
    "aliases": []
  },
  {
    "id": "pk-sadapay",
    "country": "PK",
    "name": "SadaPay",
    "kind": "wallet",
    "aliases": []
  },
  {
    "id": "pk-nayapay",
    "country": "PK",
    "name": "NayaPay",
    "kind": "wallet",
    "aliases": []
  },
  {
    "id": "pk-jazzcash",
    "country": "PK",
    "name": "JazzCash",
    "kind": "wallet",
    "aliases": []
  },
  {
    "id": "pk-easypaisa",
    "country": "PK",
    "name": "Easypaisa",
    "kind": "wallet",
    "aliases": []
  }
];
export function searchInstitutions(query = '', country = null) {
  const q = String(query).trim().toLowerCase();
  return institutions.filter(i => (!country || i.country === country) && [i.name, ...i.aliases].some(n => n.toLowerCase().includes(q)));
}

// Merge user-defined institution names already used by accounts.
export function institutionOptions(accounts = []) {
  const names = new Map(institutions.map(i => [i.name.toLowerCase(), i.name]));
  for (const account of accounts) {
    const name = account.institution_name?.trim();
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()].sort((a,b) => a.localeCompare(b));
}
