import { CURRENCY_LOCALES, CURRENCY_SYMBOLS } from './constants';

export function getCurrencySymbol(currency) {
  return CURRENCY_SYMBOLS[currency] || '₹';
}

export function getLocale(currency) {
  return CURRENCY_LOCALES[currency] || 'en-IN';
}

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function formatMoney(n, currency = 'INR') {
  const val = round2(n);
  const hasDecimals = Math.abs(val % 1) > 0.001;
  return new Intl.NumberFormat(getLocale(currency), {
    style: 'currency',
    currency: currency || 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(val);
}

export function formatNum(n, currency = 'INR') {
  return new Intl.NumberFormat(getLocale(currency), {
    maximumFractionDigits: 2,
  }).format(round2(n));
}

export function pctFmt(n) {
  const val = round2(n);
  return Number.isInteger(val) ? `${val}%` : `${val.toFixed(1)}%`;
}

export function compactAmount(n, currency = 'INR') {
  const val = Number(n) || 0;
  if (currency === 'INR') {
    if (val >= 10000000) return `${(val / 10000000).toFixed(2)} Cr`;
    if (val >= 100000) return `${(val / 100000).toFixed(2)} L`;
  }
  return new Intl.NumberFormat(getLocale(currency), {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(val);
}

export function addMonthsISO(dateStr, n) {
  const d = new Date((dateStr || '2026-12-01') + 'T12:00:00');
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function addMonthsObj(dateStr, n) {
  const d = new Date((dateStr || '2026-12-01') + 'T12:00:00');
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return {
    year: d.getFullYear(),
    ym: d.getFullYear() * 12 + d.getMonth(),
    label: d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
  };
}

export function dateToYM(dateStr) {
  const d = new Date((dateStr || '2026-12-01') + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return 0;
  return d.getFullYear() * 12 + d.getMonth();
}
