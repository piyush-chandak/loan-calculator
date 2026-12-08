export const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

export const CURRENCY_LOCALES = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
};

export const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR (₹)' },
  { value: 'USD', label: 'USD ($)' },
  { value: 'EUR', label: 'EUR (€)' },
  { value: 'GBP', label: 'GBP (£)' },
];

export const PRESETS = {
  home: { principal: 5000000, rate: 8.5, years: 20 },
  car: { principal: 1000000, rate: 9.2, years: 5 },
  personal: { principal: 500000, rate: 12.5, years: 3 },
};

export const STORAGE_KEY = 'loan_clarity_state_v4';
export const THEME_KEY = 'loan_clarity_theme';
export const MAX_TRANCHES = 10;
export const MAX_URL_PARAM_BYTES = 1800;

export const DEFAULT_LOAN_STATE = {
  principal: 5000000,
  rate: 8.5,
  years: 10,
  start: '2026-12-01',
  currency: 'INR',
  enablePreEmi: false,
  preEmiMode: 'preemi',
  tranches: [],
  enablePlanner: false,
  strategy: 'same',
  monthlyExtra: 0,
  annualBonus: 0,
  stepUp: 0,
  enableCharges: false,
  emiChargeVal: 0,
  emiChargeType: 'amt',
  upfrontFeeVal: 0,
  upfrontFeeType: 'pct',
  prepayFeePct: 0,
  customPrepayments: {},
};
