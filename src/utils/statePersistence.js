import {
  DEFAULT_LOAN_STATE,
  MAX_TRANCHES,
  MAX_URL_PARAM_BYTES,
  STORAGE_KEY,
} from './constants';
import { round2 } from './formatters';
import { createDefaultTranches } from './loanCalculator';

export function encodeBase64Url(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function decodeBase64Url(b64) {
  if (!b64 || b64.length > MAX_URL_PARAM_BYTES) {
    throw new Error('URL parameter exceeds maximum allowed size');
  }
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const json = new TextDecoder().decode(bytes);
  return JSON.parse(json);
}

export function buildCompactState(loanState, includeCustomOverrides = true) {
  const state = {
    v: 4,
    p: Number(loanState.principal) || 5000000,
    r: Number(loanState.rate) || 8.5,
    y: Number(loanState.years) || 10,
    s: loanState.start || '2026-12-01',
    c: loanState.currency || 'INR',
  };

  if (loanState.enablePlanner) {
    state.ep = 1;
    state.st = loanState.strategy;
    if (Number(loanState.monthlyExtra) > 0) state.me = Number(loanState.monthlyExtra);
    if (Number(loanState.annualBonus) > 0) state.ab = Number(loanState.annualBonus);
    if (Number(loanState.stepUp) > 0) state.su = Number(loanState.stepUp);
  }

  if (loanState.enablePreEmi) {
    state.pe = 1;
    state.pm = loanState.preEmiMode;
    state.tr = (loanState.tranches || [])
      .slice(0, MAX_TRANCHES)
      .map((t) => [t.date, round2(t.amount)]);
  }

  if (loanState.enableCharges) {
    state.ec = 1;
    if (Number(loanState.emiChargeVal) > 0) {
      state.ecv = Number(loanState.emiChargeVal);
      state.ect = loanState.emiChargeType;
    }
    if (Number(loanState.upfrontFeeVal) > 0) {
      state.ufv = Number(loanState.upfrontFeeVal);
      state.uft = loanState.upfrontFeeType;
    }
    if (Number(loanState.prepayFeePct) > 0) {
      state.pfp = Number(loanState.prepayFeePct);
    }
  }

  const customPrepayments = loanState.customPrepayments || {};
  if (includeCustomOverrides && Object.keys(customPrepayments).length > 0) {
    const entries = Object.entries(customPrepayments).slice(0, 40);
    state.cp = Object.fromEntries(entries);
  }

  return state;
}

export function decodeCompactState(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const next = { ...DEFAULT_LOAN_STATE };

  if (raw.p) next.principal = Number(raw.p);
  if (raw.r !== undefined) next.rate = Number(raw.r);
  if (raw.y) next.years = Number(raw.y);
  if (raw.s) next.start = String(raw.s);
  if (raw.c) next.currency = String(raw.c);

  if (raw.st) next.strategy = String(raw.st);
  if (raw.me !== undefined) next.monthlyExtra = Number(raw.me);
  if (raw.ab !== undefined) next.annualBonus = Number(raw.ab);
  if (raw.su !== undefined) next.stepUp = Number(raw.su);
  next.enablePlanner =
    Boolean(raw.ep) ||
    Number(raw.me) > 0 ||
    Number(raw.ab) > 0 ||
    Number(raw.su) > 0;

  if (raw.pm) next.preEmiMode = String(raw.pm);
  if (Array.isArray(raw.tr) && raw.tr.length > 0) {
    next.tranches = raw.tr.slice(0, MAX_TRANCHES).map((item) => ({
      date: String(item[0] || next.start),
      amount: Math.max(0, Number(item[1]) || 0),
    }));
  } else {
    next.tranches = createDefaultTranches(next.principal, next.start);
  }
  next.enablePreEmi = Boolean(raw.pe);

  if (raw.ecv !== undefined) next.emiChargeVal = Number(raw.ecv);
  if (raw.ect) next.emiChargeType = String(raw.ect);
  if (raw.ufv !== undefined) next.upfrontFeeVal = Number(raw.ufv);
  if (raw.uft) next.upfrontFeeType = String(raw.uft);
  if (raw.pfp !== undefined) next.prepayFeePct = Number(raw.pfp);
  next.enableCharges =
    Boolean(raw.ec) ||
    Number(raw.ecv) > 0 ||
    Number(raw.ufv) > 0 ||
    Number(raw.pfp) > 0;

  if (raw.cp && typeof raw.cp === 'object') {
    const custom = {};
    Object.entries(raw.cp).forEach(([k, v]) => {
      const m = Number(k);
      const val = Number(v);
      if (m > 0 && val >= 0) custom[m] = val;
    });
    next.customPrepayments = custom;
  }

  return next;
}

export function loadInitialState() {
  const params = new URLSearchParams(window.location.search);
  let raw = null;

  if (params.has('q')) {
    const rawQ = params.get('q');
    if (rawQ && rawQ.length <= MAX_URL_PARAM_BYTES) {
      try {
        raw = decodeBase64Url(rawQ);
      } catch (_) {
        raw = null;
      }
    }
  } else if (params.has('p') || params.has('r') || params.has('y')) {
    raw = Object.fromEntries(params.entries());
  }

  if (!raw) {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) raw = JSON.parse(saved);
    } catch (_) {}
  }

  const decoded = decodeCompactState(raw);
  if (decoded) return decoded;

  return {
    ...DEFAULT_LOAN_STATE,
    tranches: createDefaultTranches(
      DEFAULT_LOAN_STATE.principal,
      DEFAULT_LOAN_STATE.start
    ),
  };
}

export function saveStateToStorageAndURL(loanState) {
  const fullState = buildCompactState(loanState, true);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fullState));
  } catch (_) {}

  let encoded = encodeBase64Url(fullState);
  if (encoded.length > MAX_URL_PARAM_BYTES) {
    encoded = encodeBase64Url(buildCompactState(loanState, false));
  }

  if (encoded.length <= MAX_URL_PARAM_BYTES) {
    const newUrl = `${window.location.pathname}?q=${encoded}`;
    window.history.replaceState({}, '', newUrl);
  }
}
