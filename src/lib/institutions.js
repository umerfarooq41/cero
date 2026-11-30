// Local institution catalogue. Logo paths remain null until artwork and usage rights are verified.
export const institutions = [
  {
    "id": "sa-alrajhi",
    "country": "SA",
    "name": "Al Rajhi Bank",
    "kind": "bank",
    "aliases": [
      "Alrajhi",
      "الراجحي"
    ],
    "logo": null
  },
  {
    "id": "sa-snb",
    "country": "SA",
    "name": "Saudi National Bank",
    "kind": "bank",
    "aliases": [
      "SNB",
      "Al Ahli"
    ],
    "logo": null
  },
  {
    "id": "sa-riyad",
    "country": "SA",
    "name": "Riyad Bank",
    "kind": "bank",
    "aliases": [],
    "logo": null
  },
  {
    "id": "sa-alinma",
    "country": "SA",
    "name": "Alinma Bank",
    "kind": "bank",
    "aliases": [],
    "logo": null
  },
  {
    "id": "sa-albilad",
    "country": "SA",
    "name": "Bank Albilad",
    "kind": "bank",
    "aliases": [],
    "logo": null
  },
  {
    "id": "sa-sab",
    "country": "SA",
    "name": "Saudi Awwal Bank",
    "kind": "bank",
    "aliases": [
      "SAB"
    ],
    "logo": null
  },
  {
    "id": "sa-bsf",
    "country": "SA",
    "name": "Banque Saudi Fransi",
    "kind": "bank",
    "aliases": [
      "BSF"
    ],
    "logo": null
  },
  {
    "id": "sa-anb",
    "country": "SA",
    "name": "Arab National Bank",
    "kind": "bank",
    "aliases": [
      "ANB"
    ],
    "logo": null
  },
  {
    "id": "sa-stc",
    "country": "SA",
    "name": "STC Bank",
    "kind": "bank",
    "aliases": [
      "stc pay"
    ],
    "logo": null
  },
  {
    "id": "sa-urpay",
    "country": "SA",
    "name": "urpay",
    "kind": "wallet",
    "aliases": [],
    "logo": null
  },
  {
    "id": "sa-d360",
    "country": "SA",
    "name": "D360 Bank",
    "kind": "bank",
    "aliases": [],
    "logo": null
  },
  {
    "id": "sa-awaed",
    "country": "SA",
    "name": "Awaed",
    "kind": "investment",
    "aliases": [],
    "logo": null
  },
  {
    "id": "sa-tabby",
    "country": "SA",
    "name": "Tabby",
    "kind": "installment",
    "aliases": [],
    "logo": null
  },
  {
    "id": "sa-tamara",
    "country": "SA",
    "name": "Tamara",
    "kind": "installment",
    "aliases": [],
    "logo": null
  },
  {
    "id": "pk-meezan",
    "country": "PK",
    "name": "Meezan Bank",
    "kind": "bank",
    "aliases": [],
    "logo": null
  },
  {
    "id": "pk-hbl",
    "country": "PK",
    "name": "HBL",
    "kind": "bank",
    "aliases": [
      "Habib Bank"
    ],
    "logo": null
  },
  {
    "id": "pk-ubl",
    "country": "PK",
    "name": "UBL",
    "kind": "bank",
    "aliases": [
      "United Bank"
    ],
    "logo": null
  },
  {
    "id": "pk-alfalah",
    "country": "PK",
    "name": "Bank Alfalah",
    "kind": "bank",
    "aliases": [],
    "logo": null
  },
  {
    "id": "pk-allied",
    "country": "PK",
    "name": "Allied Bank",
    "kind": "bank",
    "aliases": [],
    "logo": null
  },
  {
    "id": "pk-standard-chartered",
    "country": "PK",
    "name": "Standard Chartered",
    "kind": "bank",
    "aliases": [],
    "logo": null
  },
  {
    "id": "pk-faysal",
    "country": "PK",
    "name": "Faysal Bank",
    "kind": "bank",
    "aliases": [],
    "logo": null
  },
  {
    "id": "pk-alhabib",
    "country": "PK",
    "name": "Bank AL Habib",
    "kind": "bank",
    "aliases": [],
    "logo": null
  },
  {
    "id": "pk-sadapay",
    "country": "PK",
    "name": "SadaPay",
    "kind": "wallet",
    "aliases": [],
    "logo": null
  },
  {
    "id": "pk-nayapay",
    "country": "PK",
    "name": "NayaPay",
    "kind": "wallet",
    "aliases": [],
    "logo": null
  },
  {
    "id": "pk-jazzcash",
    "country": "PK",
    "name": "JazzCash",
    "kind": "wallet",
    "aliases": [],
    "logo": null
  },
  {
    "id": "pk-easypaisa",
    "country": "PK",
    "name": "Easypaisa",
    "kind": "wallet",
    "aliases": [],
    "logo": null
  }
];
export function searchInstitutions(query = '', country = null) {
  const q = String(query).trim().toLowerCase();
  return institutions.filter(i => (!country || i.country === country) && [i.name, ...i.aliases].some(n => n.toLowerCase().includes(q)));
}
export function institutionInitials(name = '') {
  return String(name).trim().split(/\s+/).filter(Boolean).slice(0,2).map(w => Array.from(w)[0]).join('').toUpperCase() || '?';
}
