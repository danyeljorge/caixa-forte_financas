export interface BankPreset {
  code: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  accentColor: string;
  tagline?: string;
}

export const BANK_PRESETS: BankPreset[] = [
  {
    code: "nubank",
    name: "Nubank",
    primaryColor: "#820AD1",
    secondaryColor: "#4E077E",
    textColor: "#FFFFFF",
    accentColor: "#E0B3FF",
    tagline: "Roxinho",
  },
  {
    code: "picpay",
    name: "PicPay",
    primaryColor: "#11C76F",
    secondaryColor: "#0B8F4E",
    textColor: "#FFFFFF",
    accentColor: "#B7F7D6",
    tagline: "PicPay Card",
  },
  {
    code: "itau",
    name: "Itaú",
    primaryColor: "#EC7000",
    secondaryColor: "#003399",
    textColor: "#FFFFFF",
    accentColor: "#FFD1A6",
    tagline: "Itaucard",
  },
  {
    code: "santander",
    name: "Santander",
    primaryColor: "#EC0000",
    secondaryColor: "#990000",
    textColor: "#FFFFFF",
    accentColor: "#FFC2C2",
    tagline: "Santander",
  },
  {
    code: "bradesco",
    name: "Bradesco",
    primaryColor: "#CC092F",
    secondaryColor: "#8A0620",
    textColor: "#FFFFFF",
    accentColor: "#FFC2CE",
    tagline: "Bradesco",
  },
  {
    code: "next",
    name: "Next",
    primaryColor: "#00E654",
    secondaryColor: "#0D1F14",
    textColor: "#FFFFFF",
    accentColor: "#A6FFCB",
    tagline: "next",
  },
  {
    code: "pagbank",
    name: "PagBank",
    primaryColor: "#00A868",
    secondaryColor: "#006640",
    textColor: "#FFFFFF",
    accentColor: "#FFE600",
    tagline: "PagBank",
  },
  {
    code: "caixa",
    name: "Caixa",
    primaryColor: "#005CA9",
    secondaryColor: "#00396B",
    textColor: "#FFFFFF",
    accentColor: "#F39200",
    tagline: "CAIXA",
  },
  {
    code: "other",
    name: "Outro Banco",
    primaryColor: "#1E293B",
    secondaryColor: "#0F172A",
    textColor: "#FFFFFF",
    accentColor: "#94A3B8",
    tagline: "Personalizado",
  },
];

export const CARD_BRANDS = [
  "Mastercard",
  "Visa",
  "Elo",
  "American Express",
  "Hipercard",
  "Outra",
] as const;

export function getBankPreset(bankCode?: string | null): BankPreset {
  const code = (bankCode || "other").toLowerCase();
  return BANK_PRESETS.find((b) => b.code === code) ?? BANK_PRESETS[BANK_PRESETS.length - 1];
}
