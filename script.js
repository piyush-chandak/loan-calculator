const $ = (id) => document.getElementById(id);

const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

const CURRENCY_LOCALES = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
};

const PRESETS = {
  home: { principal: 5000000, rate: 8.5, years: 20 },
  car: { principal: 1000000, rate: 9.2, years: 5 },
  personal: { principal: 500000, rate: 12.5, years: 3 },
};

const STORAGE_KEY = 'loan_clarity_state_v4';
const THEME_KEY = 'loan_clarity_theme';
const MAX_TRANCHES = 10;
const MAX_URL_PARAM_BYTES = 1800; // Hard safety cap on Base64 URL parameter size

let rows = [];
let baselineRows = [];
let tranches = []; // [{ date: 'YYYY-MM-DD', amount: number }] (Max 10)
let customPrepayments = {}; // manual month overrides: { [monthIndex]: amount }
let scheduleView = 'monthly'; // 'monthly' | 'yearly'
let expandedYears = new Set();
let charts = {};

function getCurrency() {
  return $('currency').value || 'INR';
}

function getLocale() {
  return CURRENCY_LOCALES[getCurrency()] || 'en-IN';
}

function updateCurrencySymbols() {
  const sym = CURRENCY_SYMBOLS[getCurrency()] || '₹';
  document.querySelectorAll('[data-currency-symbol]').forEach((el) => {
    el.textContent = sym;
  });
  const emiOpt = document.querySelector('#emiChargeType option[value="amt"]');
  if (emiOpt) emiOpt.textContent = `${sym} / mo`;
  const feeOpt = document.querySelector('#upfrontFeeType option[value="amt"]');
  if (feeOpt) feeOpt.textContent = `${sym} Fixed`;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function money(n) {
  const val = round2(n);
  const hasDecimals = Math.abs(val % 1) > 0.001;
  return new Intl.NumberFormat(getLocale(), {
    style: 'currency',
    currency: getCurrency(),
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(val);
}

function num(n) {
  return new Intl.NumberFormat(getLocale(), {
    maximumFractionDigits: 2,
  }).format(round2(n));
}

function pctFmt(n) {
  const val = round2(n);
  return Number.isInteger(val) ? `${val}%` : `${val.toFixed(1)}%`;
}

function compactAmount(n) {
  const val = Number(n) || 0;
  if (getCurrency() === 'INR') {
    if (val >= 10000000) return `${(val / 10000000).toFixed(2)} Cr`;
    if (val >= 100000) return `${(val / 100000).toFixed(2)} L`;
  }
  return new Intl.NumberFormat(getLocale(), {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(val);
}

function addMonthsISO(dateStr, n) {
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

function addMonthsObj(dateStr, n) {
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

function dateToYM(dateStr) {
  const d = new Date((dateStr || '2026-12-01') + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return 0;
  return d.getFullYear() * 12 + d.getMonth();
}

function pmt(P, r, n) {
  return r === 0 ? P / n : (P * r) / (1 - Math.pow(1 + r, -n));
}

function syncSlidersFromInputs() {
  $('principalSlider').value = $('principal').value;
  $('rateSlider').value = $('rate').value;
  $('yearsSlider').value = $('years').value;
  $('principalHint').textContent = compactAmount($('principal').value);
}

function updateToggleSectionsVisibility() {
  $('preEmiBody').hidden = !$('enablePreEmi').checked;
  $('plannerBody').hidden = !$('enablePlanner').checked;
  $('chargesBody').hidden = !$('enableCharges').checked;
}

function updateClearCustomBtn() {
  const hasCustom = Object.keys(customPrepayments).length > 0;
  $('clearCustom').hidden = !hasCustom;
}

// Default Tranches initialization (3 realistic construction stages if empty)
function ensureDefaultTranches() {
  const P = Math.max(1, Number($('principal').value) || 5000000);
  const start = $('start').value || '2026-12-01';
  if (!Array.isArray(tranches) || tranches.length === 0) {
    const t1 = round2(P * 0.4);
    const t2 = round2(P * 0.35);
    const t3 = round2(P - t1 - t2);
    tranches = [
      { date: start, amount: t1 },
      { date: addMonthsISO(start, 3), amount: t2 },
      { date: addMonthsISO(start, 6), amount: t3 },
    ];
  }
  if (tranches.length > MAX_TRANCHES) {
    tranches = tranches.slice(0, MAX_TRANCHES);
  }
}

function renderTranchesUI() {
  ensureDefaultTranches();
  const P = Math.max(0.01, Number($('principal').value) || 1);
  const allocated = round2(
    tranches.reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
  );
  const diff = round2(P - allocated);
  const rawPct = (allocated / P) * 100;
  const pctTotal = Math.min(100, rawPct);

  $('allocatedAmount').textContent = `${money(allocated)} (${pctFmt(rawPct)})`;
  const remEl = $('remainingAllocation');
  if (Math.abs(diff) < 0.01) {
    remEl.textContent = '100% Allocated';
    remEl.className = 'positive';
  } else if (diff > 0) {
    remEl.textContent = `Unallocated: ${money(diff)}`;
    remEl.className = 'muted';
  } else {
    remEl.textContent = `Exceeds by: ${money(Math.abs(diff))}`;
    remEl.className = 'negative';
  }

  const bar = $('disburseProgressBar');
  bar.style.width = `${Math.max(4, pctTotal)}%`;
  bar.classList.toggle('warning', diff > 0.01);
  bar.classList.toggle('danger', diff < -0.01);

  $('trancheCounter').textContent = `${tranches.length}/${MAX_TRANCHES}`;
  $('trancheCountBadge').textContent = $('enablePreEmi').checked
    ? `${tranches.length}/${MAX_TRANCHES} stages`
    : 'Max 10';
  $('addTrancheBtn').disabled = tranches.length >= MAX_TRANCHES;

  $('trancheList').innerHTML = tranches
    .map((t, idx) => {
      const stagePct = ((Number(t.amount) || 0) / P) * 100;
      return `<div class="tranche-row" data-tranche-idx="${idx}">
        <span class="tranche-badge">#${idx + 1}</span>
        <input type="date" class="tranche-date" data-idx="${idx}" value="${t.date}" aria-label="Disbursement stage ${idx + 1} date">
        <div class="tranche-amt-wrap">
          <input type="number" class="tranche-amount" data-idx="${idx}" min="0" step="any" value="${t.amount}" aria-label="Disbursement stage ${idx + 1} amount">
          <span class="pct-tag">${pctFmt(stagePct)}</span>
        </div>
        <button type="button" class="tranche-remove no-print" data-remove-idx="${idx}" title="Remove stage" ${tranches.length <= 1 ? 'disabled' : ''}>
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>`;
    })
    .join('');
}

// URL-safe Base64 encoding & decoding with strict byte size guard
function encodeBase64Url(obj) {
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

function decodeBase64Url(b64) {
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

function buildCompactState(includeCustomOverrides = true) {
  const state = {
    v: 4,
    p: Number($('principal').value) || 5000000,
    r: Number($('rate').value) || 8.5,
    y: Number($('years').value) || 10,
    s: $('start').value || '2026-12-01',
    c: $('currency').value || 'INR',
  };

  if ($('enablePlanner').checked) {
    state.ep = 1;
    state.st = $('strategy').value;
    if (Number($('monthlyExtra').value) > 0) state.me = Number($('monthlyExtra').value);
    if (Number($('annualBonus').value) > 0) state.ab = Number($('annualBonus').value);
    if (Number($('stepUp').value) > 0) state.su = Number($('stepUp').value);
  }

  if ($('enablePreEmi').checked) {
    state.pe = 1;
    state.pm = $('preEmiMode').value;
    state.tr = tranches
      .slice(0, MAX_TRANCHES)
      .map((t) => [t.date, round2(t.amount)]);
  }

  if ($('enableCharges').checked) {
    state.ec = 1;
    if (Number($('emiChargeVal').value) > 0) {
      state.ecv = Number($('emiChargeVal').value);
      state.ect = $('emiChargeType').value;
    }
    if (Number($('upfrontFeeVal').value) > 0) {
      state.ufv = Number($('upfrontFeeVal').value);
      state.uft = $('upfrontFeeType').value;
    }
    if (Number($('prepayFeePct').value) > 0) {
      state.pfp = Number($('prepayFeePct').value);
    }
  }

  if (includeCustomOverrides && Object.keys(customPrepayments).length > 0) {
    // Limit custom month overrides to at most 40 entries before encoding
    const entries = Object.entries(customPrepayments).slice(0, 40);
    state.cp = Object.fromEntries(entries);
  }

  return state;
}

function saveStateToStorageAndURL() {
  const fullState = buildCompactState(true);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fullState));
  } catch (_) {}

  let encoded = encodeBase64Url(fullState);
  // Enforce URL param size limit: if custom overrides push it over MAX_URL_PARAM_BYTES, drop custom overrides in URL
  if (encoded.length > MAX_URL_PARAM_BYTES) {
    encoded = encodeBase64Url(buildCompactState(false));
  }

  if (encoded.length <= MAX_URL_PARAM_BYTES) {
    const newUrl = `${window.location.pathname}?q=${encoded}`;
    window.history.replaceState({}, '', newUrl);
  }
}

function applyDecodedState(state) {
  if (!state || typeof state !== 'object') return;

  if (state.p) $('principal').value = state.p;
  if (state.r !== undefined) $('rate').value = state.r;
  if (state.y) $('years').value = state.y;
  if (state.s) $('start').value = state.s;
  if (state.c) $('currency').value = state.c;

  // Recurring Prepayment Planner
  if (state.st) $('strategy').value = state.st;
  if (state.me !== undefined) $('monthlyExtra').value = state.me;
  if (state.ab !== undefined) $('annualBonus').value = state.ab;
  if (state.su !== undefined) $('stepUp').value = state.su;
  const hasPlanner =
    Boolean(state.ep) ||
    Number(state.me) > 0 ||
    Number(state.ab) > 0 ||
    Number(state.su) > 0;
  $('enablePlanner').checked = hasPlanner;

  // Pre-EMI & Staged Disbursements (max 10)
  if (state.pm) $('preEmiMode').value = state.pm;
  if (Array.isArray(state.tr) && state.tr.length > 0) {
    tranches = state.tr.slice(0, MAX_TRANCHES).map((item) => ({
      date: String(item[0] || $('start').value),
      amount: Math.max(0, Number(item[1]) || 0),
    }));
  }
  $('enablePreEmi').checked = Boolean(state.pe);

  // Bank & EMI Extra Charges
  if (state.ecv !== undefined) $('emiChargeVal').value = state.ecv;
  if (state.ect) $('emiChargeType').value = state.ect;
  if (state.ufv !== undefined) $('upfrontFeeVal').value = state.ufv;
  if (state.uft) $('upfrontFeeType').value = state.uft;
  if (state.pfp !== undefined) $('prepayFeePct').value = state.pfp;
  const hasCharges =
    Boolean(state.ec) ||
    Number(state.ecv) > 0 ||
    Number(state.ufv) > 0 ||
    Number(state.pfp) > 0;
  $('enableCharges').checked = hasCharges;

  if (state.cp && typeof state.cp === 'object') {
    customPrepayments = {};
    Object.entries(state.cp).forEach(([k, v]) => {
      const m = Number(k);
      const val = Number(v);
      if (m > 0 && val >= 0) customPrepayments[m] = val;
    });
  }
}

function loadStateFromURLOrStorage() {
  const params = new URLSearchParams(window.location.search);
  let state = null;

  // 1. Check Base64 `?q=` parameter first (with size guard)
  if (params.has('q')) {
    const rawQ = params.get('q');
    if (rawQ && rawQ.length <= MAX_URL_PARAM_BYTES) {
      try {
        state = decodeBase64Url(rawQ);
      } catch (_) {
        state = null;
      }
    }
  } else if (params.has('p') || params.has('r') || params.has('y')) {
    // 2. Backwards compatibility with legacy query params
    state = Object.fromEntries(params.entries());
  }

  // 3. Fallback to localStorage
  if (!state) {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) state = JSON.parse(saved);
    } catch (_) {}
  }

  if (state) {
    applyDecodedState(state);
  }
  ensureDefaultTranches();
  updateToggleSectionsVisibility();
}

function computeBaselineSchedule(P, rate, n, baseEMI, start) {
  let bal = P;
  let cumInt = 0;
  const list = [];
  for (let m = 1; m <= n && bal > 0.005; m++) {
    const opening = bal;
    const interest = opening * rate;
    const payment = Math.min(baseEMI, opening + interest);
    const principal = Math.max(0, payment - interest);
    let closing = Math.max(0, opening - principal);
    if (closing < 0.005) closing = 0;
    cumInt += interest;
    const dObj = addMonthsObj(start, m - 1);
    list.push({
      index: m,
      date: dObj.label,
      year: dObj.year,
      opening,
      disbursed: m === 1 ? P : 0,
      emi: payment,
      interest,
      principal,
      extra: 0,
      charges: 0,
      closing,
      cumInt,
      phase: 'EMI',
    });
    bal = closing;
  }
  return list;
}

function calc() {
  updateCurrencySymbols();
  syncSlidersFromInputs();
  updateToggleSectionsVisibility();
  updateClearCustomBtn();
  renderTranchesUI();

  const P = Number($('principal').value);
  const annual = Number($('rate').value);
  const years = Number($('years').value);
  const n = Math.max(1, Math.round(years * 12));
  const start = $('start').value;
  const rate = annual / 1200;

  if (!(P > 0 && annual >= 0 && years > 0 && n > 0 && start)) {
    return;
  }

  const plannerEnabled = $('enablePlanner').checked;
  const monthlyExtraInput = plannerEnabled
    ? Math.max(0, Number($('monthlyExtra').value) || 0)
    : 0;
  const annualBonusInput = plannerEnabled
    ? Math.max(0, Number($('annualBonus').value) || 0)
    : 0;
  const stepUpPercent = plannerEnabled
    ? Math.max(0, Number($('stepUp').value) || 0)
    : 0;
  const strategy = plannerEnabled ? $('strategy').value : 'same';

  const preEmiEnabled = $('enablePreEmi').checked;
  const preEmiMode = $('preEmiMode').value; // 'preemi' | 'full'

  const chargesEnabled = $('enableCharges').checked;
  const emiChargeVal = chargesEnabled
    ? Math.max(0, Number($('emiChargeVal').value) || 0)
    : 0;
  const emiChargeType = $('emiChargeType').value; // 'amt' | 'pct'
  const upfrontFeeVal = chargesEnabled
    ? Math.max(0, Number($('upfrontFeeVal').value) || 0)
    : 0;
  const upfrontFeeType = $('upfrontFeeType').value; // 'pct' | 'amt'
  const prepayFeePct = chargesEnabled
    ? Math.max(0, Number($('prepayFeePct').value) || 0)
    : 0;

  saveStateToStorageAndURL();

  // Baseline comparison (100% lump sum on start date, no prepayments, no extra charges)
  const baseEMI = pmt(P, rate, n);
  baselineRows = computeBaselineSchedule(P, rate, n, baseEMI, start);
  const originalInterest = baselineRows.length
    ? baselineRows[baselineRows.length - 1].cumInt
    : 0;

  // Build Tranche Schedule Map by Month Offset (0 = start month)
  const startYM = dateToYM(start);
  const disbByOffset = new Map();
  let maxDisbOffset = 0;

  if (preEmiEnabled && tranches.length > 0) {
    // Sort tranches chronologically and normalize to match total principal if needed
    const sorted = [...tranches]
      .slice(0, MAX_TRANCHES)
      .map((t) => ({
        offset: Math.max(0, dateToYM(t.date) - startYM),
        amount: Math.max(0, Number(t.amount) || 0),
      }))
      .sort((a, b) => a.offset - b.offset);

    sorted.forEach((t) => {
      if (t.amount > 0) {
        disbByOffset.set(t.offset, (disbByOffset.get(t.offset) || 0) + t.amount);
        if (t.offset > maxDisbOffset) maxDisbOffset = t.offset;
      }
    });

    if (disbByOffset.size === 0) {
      disbByOffset.set(0, P);
    }
  } else {
    disbByOffset.set(0, P);
  }

  const totalScheduledPrincipal = Array.from(disbByOffset.values()).reduce(
    (a, b) => a + b,
    0
  );

  // Upfront processing fee (charged once at start)
  const upfrontFeeAmount =
    upfrontFeeType === 'pct'
      ? (totalScheduledPrincipal * upfrontFeeVal) / 100
      : upfrontFeeVal;

  let bal = 0;
  let cumDisbursed = 0;
  let cumInt = 0;
  let totalInt = 0;
  let totalPreEmiInt = 0;
  let totalPaid = upfrontFeeAmount;
  let totalPrepaid = 0;
  let totalBankCharges = upfrontFeeAmount;
  let month = 0;
  let emiMonthCounter = 0;
  let currentFullEmi = pmt(totalScheduledPrincipal, rate, n);

  const newRows = [];
  const maxMonthsLimit = Math.max(n + maxDisbOffset + 600, 1200);

  while ((bal > 0.005 || month <= maxDisbOffset) && month < maxMonthsLimit) {
    const offset = month;
    month++;

    const newDisb = disbByOffset.get(offset) || 0;
    cumDisbursed += newDisb;
    const opening = bal + newDisb;
    const interest = opening * rate;

    const isPreEmiPhase =
      preEmiEnabled && preEmiMode === 'preemi' && offset < maxDisbOffset;

    let payment = 0;
    let principal = 0;
    let phase = 'EMI';

    if (isPreEmiPhase) {
      // Pre-EMI phase: borrower pays only the monthly interest on the amount disbursed so far
      payment = interest;
      principal = 0;
      phase = 'Pre-EMI';
      totalPreEmiInt += interest;
    } else {
      emiMonthCounter++;
      if (preEmiEnabled && preEmiMode === 'full' && newDisb > 0) {
        // Pro-rata full EMI recalculated whenever a new tranche is disbursed
        const remMonths = Math.max(1, n - emiMonthCounter + 1);
        currentFullEmi = pmt(opening, rate, remMonths);
      } else if (emiMonthCounter === 1) {
        currentFullEmi = pmt(opening, rate, n);
      } else if (strategy === 'emi' && emiMonthCounter > 1 && emiMonthCounter <= n) {
        currentFullEmi = pmt(opening, rate, Math.max(1, n - emiMonthCounter + 1));
      }

      const yearIndex = Math.floor((emiMonthCounter - 1) / 12);
      const stepUpMultiplier = Math.pow(1 + stepUpPercent / 100, yearIndex);
      const targetEmi = currentFullEmi * stepUpMultiplier;

      payment = Math.min(targetEmi, opening + interest);
      principal = Math.max(0, payment - interest);
    }

    const afterEmi = Math.max(0, opening - principal);

    // Recurring prepayments apply during active EMI repayment (or manual override in any month)
    const plannedExtra = isPreEmiPhase
      ? 0
      : monthlyExtraInput + (emiMonthCounter % 12 === 0 ? annualBonusInput : 0);
    const isCustom = Object.prototype.hasOwnProperty.call(
      customPrepayments,
      month
    );
    const rawExtra = isCustom ? customPrepayments[month] : plannedExtra;
    const extra = Math.min(Math.max(0, Number(rawExtra) || 0), afterEmi);

    let closing = Math.max(0, afterEmi - extra);
    if (closing < 0.005) closing = 0;

    // Bank charges for this month: monthly EMI charge + prepayment fee + upfront fee on month 1
    const monthlyEmiCharge =
      payment > 0
        ? emiChargeType === 'pct'
          ? (payment * emiChargeVal) / 100
          : emiChargeVal
        : 0;
    const prepayPenalty = extra > 0 ? (extra * prepayFeePct) / 100 : 0;
    const monthCharges =
      monthlyEmiCharge + prepayPenalty + (month === 1 ? upfrontFeeAmount : 0);

    cumInt += interest;
    totalInt += interest;
    totalPrepaid += extra;
    totalBankCharges += monthlyEmiCharge + prepayPenalty;
    totalPaid += payment + extra + monthlyEmiCharge + prepayPenalty;

    const dObj = addMonthsObj(start, offset);
    newRows.push({
      index: month,
      date: dObj.label,
      year: dObj.year,
      opening,
      disbursed: newDisb,
      emi: payment,
      interest,
      principal,
      extra,
      charges: monthCharges,
      isCustom,
      closing,
      cumInt,
      phase,
    });

    bal = closing;
  }

  rows = newRows;

  // Compare interest against baseline
  const saved = Math.max(0, originalInterest - totalInt);
  const monthsSavedCount = Math.max(0, baselineRows.length - emiMonthCounter);
  const yrsSaved = (monthsSavedCount / 12).toFixed(1);

  const firstFullEmiRow = rows.find((r) => r.phase === 'EMI');
  const displayEmi = firstFullEmiRow ? firstFullEmiRow.emi : baseEMI;
  const perMonthFee =
    emiChargeVal > 0
      ? emiChargeType === 'pct'
        ? (displayEmi * emiChargeVal) / 100
        : emiChargeVal
      : 0;

  $('emi').textContent = money(displayEmi + perMonthFee);
  if (perMonthFee > 0) {
    $('emiSub').textContent = `${money(displayEmi)} EMI + ${money(perMonthFee)} fee`;
  } else if (preEmiEnabled && maxDisbOffset > 0 && preEmiMode === 'preemi') {
    $('emiSub').textContent = `After ${maxDisbOffset} Pre-EMI mos`;
  } else if (stepUpPercent > 0) {
    $('emiSub').textContent = `Steps up ${stepUpPercent}%/yr`;
  } else {
    $('emiSub').textContent = 'Regular monthly payment';
  }

  $('interest').textContent = money(totalInt);
  const intPct = totalPaid > 0 ? round2((totalInt / totalPaid) * 100) : 0;
  $('interestSub').textContent =
    totalPreEmiInt > 0
      ? `Incl. ${money(totalPreEmiInt)} Pre-EMI int`
      : `${pctFmt(intPct)} of total payment`;

  $('total').textContent = money(totalPaid);
  $('payoff').textContent = rows.length ? rows[rows.length - 1].date : '—';
  $('payoffSub').textContent =
    totalPreEmiInt > 0
      ? `${maxDisbOffset} Pre-EMI + ${emiMonthCounter} EMI mos`
      : `${rows.length} of ${baselineRows.length} instalments`;

  $('prepaidTotal').textContent = money(totalPrepaid);
  $('extraCostsTotal').textContent = money(totalPreEmiInt + totalBankCharges);
  $('extraCostsSub').textContent =
    totalBankCharges > 0 || totalPreEmiInt > 0
      ? `${money(totalPreEmiInt)} Pre-EMI • ${money(totalBankCharges)} fees`
      : 'Pre-EMI int + bank fees';

  $('saved').textContent = money(saved);
  $('monthsSaved').textContent = `${monthsSavedCount} mos`;
  $('monthsSavedSub').textContent =
    monthsSavedCount >= 12
      ? `~${yrsSaved} years faster payoff`
      : 'Months saved vs baseline';

  const banner = $('insightBanner');
  const insightEl = $('insightText');
  if (insightEl && banner) {
    const finalDate = rows.length ? rows[rows.length - 1].date : '—';
    const extraParts = [];
    if (totalPreEmiInt > 0) {
      extraParts.push(`<strong>${money(totalPreEmiInt)}</strong> in Pre-EMI interest across <strong>${maxDisbOffset} staged months</strong>`);
    }
    if (totalBankCharges > 0) {
      extraParts.push(`<strong>${money(totalBankCharges)}</strong> in bank charges`);
    }
    const extraNote = extraParts.length
      ? ` Includes ${extraParts.join(' and ')}.`
      : '';

    if (saved > 0 || monthsSavedCount > 0) {
      banner.classList.add('has-savings');
      insightEl.innerHTML = `<strong>Smart Prepayment Impact:</strong> By prepaying <strong>${money(totalPrepaid)}</strong>, you save <strong>${money(saved)}</strong> in interest and cut <strong>${monthsSavedCount} EMI months (~${yrsSaved} yrs)</strong>, finishing by <strong>${finalDate}</strong>.${extraNote}`;
    } else {
      banner.classList.remove('has-savings');
      insightEl.innerHTML = `<strong>Loan Summary:</strong> A <strong>${money(totalScheduledPrincipal)}</strong> loan at <strong>${annual}% p.a.</strong> for <strong>${years} years</strong> has a full monthly outflow of <strong>${money(displayEmi + perMonthFee)}/mo</strong> and <strong>${money(totalInt)}</strong> in total interest until <strong>${finalDate}</strong>.${extraNote}`;
    }
  }

  render(totalBankCharges > 0, preEmiEnabled);
  drawCharts(
    totalScheduledPrincipal,
    totalInt,
    totalBankCharges,
    saved,
    rows,
    baselineRows
  );
}

function render(showChargesCol = false, showDisbursedBadges = false) {
  const q = $('filter').value.trim().toLowerCase();
  const hasAnyCharges =
    showChargesCol || rows.some((r) => (r.charges || 0) > 0);

  if (scheduleView === 'monthly') {
    $('scheduleHead').innerHTML = `<tr>
      <th>#</th>
      <th>EMI date</th>
      <th>Opening balance</th>
      <th>Instalment / EMI</th>
      <th>Interest</th>
      <th>Principal</th>
      <th>Prepayment <span class="muted no-print">(edit)</span></th>
      ${hasAnyCharges ? '<th>Bank charges</th>' : ''}
      <th>Closing balance</th>
      <th>Cumulative interest</th>
    </tr>`;

    $('schedule').innerHTML = rows
      .filter(
        (r) =>
          `${r.index} ${r.date} ${r.phase}`.toLowerCase().includes(q)
      )
      .map((r) => {
        const phaseBadge =
          r.phase === 'Pre-EMI'
            ? '<span class="phase-pill phase-pre">Pre-EMI</span>'
            : showDisbursedBadges && r.disbursed > 0
              ? `<span class="phase-pill phase-disb">+${compactAmount(r.disbursed)}</span>`
              : '';
        return `<tr>
          <td>${r.index}</td>
          <td>${r.date}${phaseBadge}</td>
          <td>${money(r.opening)}</td>
          <td>${money(r.emi)}</td>
          <td>${money(r.interest)}</td>
          <td>${money(r.principal)}</td>
          <td>
            <input
              aria-label="Prepayment for instalment ${r.index}"
              class="${r.isCustom ? 'custom-edited' : ''}"
              type="number"
              min="0"
              step="any"
              value="${r.extra ? round2(r.extra) : ''}"
              placeholder="0"
              data-month="${r.index}"
            >
          </td>
          ${hasAnyCharges ? `<td>${money(r.charges)}</td>` : ''}
          <td><b>${money(r.closing)}</b></td>
          <td>${money(r.cumInt)}</td>
        </tr>`;
      })
      .join('');
    return;
  }

  // Yearly Accordion Summary View
  $('scheduleHead').innerHTML = `<tr>
    <th>Year</th>
    <th>Instalments</th>
    <th>Opening balance</th>
    <th>Total EMI</th>
    <th>Interest paid</th>
    <th>Principal paid</th>
    <th>Prepayments</th>
    ${hasAnyCharges ? '<th>Bank charges</th>' : ''}
    <th>Closing balance</th>
    <th>Cumulative interest</th>
  </tr>`;

  const yearGroups = new Map();
  rows.forEach((r) => {
    if (!yearGroups.has(r.year)) {
      yearGroups.set(r.year, {
        year: r.year,
        months: [],
        opening: r.opening,
        emi: 0,
        interest: 0,
        principal: 0,
        extra: 0,
        charges: 0,
        closing: r.closing,
        cumInt: r.cumInt,
      });
    }
    const g = yearGroups.get(r.year);
    g.months.push(r);
    g.emi += r.emi;
    g.interest += r.interest;
    g.principal += r.principal;
    g.extra += r.extra;
    g.charges += r.charges || 0;
    g.closing = r.closing;
    g.cumInt = r.cumInt;
  });

  const html = [];
  yearGroups.forEach((g) => {
    if (
      q &&
      !String(g.year).includes(q) &&
      !g.months.some((m) => m.date.toLowerCase().includes(q))
    ) {
      return;
    }
    const isOpen = expandedYears.has(g.year) || Boolean(q);
    const chevronClass = isOpen ? 'fa-chevron-down' : 'fa-chevron-right';
    html.push(`<tr class="year-row" data-year="${g.year}" title="Click to expand months">
      <td><span class="year-toggle-icon"><i class="fa-solid ${chevronClass}"></i></span>${g.year}</td>
      <td>${g.months.length} mos</td>
      <td>${money(g.opening)}</td>
      <td>${money(g.emi)}</td>
      <td>${money(g.interest)}</td>
      <td>${money(g.principal)}</td>
      <td class="${g.extra > 0 ? 'positive' : ''}">${money(g.extra)}</td>
      ${hasAnyCharges ? `<td>${money(g.charges)}</td>` : ''}
      <td><b>${money(g.closing)}</b></td>
      <td>${money(g.cumInt)}</td>
    </tr>`);

    if (isOpen) {
      g.months.forEach((m) => {
        const badge =
          m.phase === 'Pre-EMI'
            ? '<span class="phase-pill phase-pre">Pre-EMI</span>'
            : '';
        html.push(`<tr class="year-detail-row">
          <td>#${m.index}</td>
          <td>${m.date}${badge}</td>
          <td>${money(m.opening)}</td>
          <td>${money(m.emi)}</td>
          <td>${money(m.interest)}</td>
          <td>${money(m.principal)}</td>
          <td class="${m.extra > 0 ? 'positive' : ''}">${money(m.extra)}</td>
          ${hasAnyCharges ? `<td>${money(m.charges)}</td>` : ''}
          <td><b>${money(m.closing)}</b></td>
          <td>${money(m.cumInt)}</td>
        </tr>`);
      });
    }
  });

  $('schedule').innerHTML = html.join('');
}

function drawCharts(P, int, charges, saved, actualRs, baseRs) {
  if (charts.breakdown) charts.breakdown.destroy();
  if (charts.balance) charts.balance.destroy();

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const gridColor = isDark ? '#283548' : '#edf1f6';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  charts.breakdown = new Chart($('breakdown'), {
    type: 'bar',
    data: {
      labels: ['Principal', 'Interest', 'Charges', 'Saved'],
      datasets: [
        {
          data: [P, int, charges, saved],
          backgroundColor: ['#2563eb', '#f59e0b', '#8b5cf6', '#0f9d85'],
          borderRadius: 7,
          maxBarThickness: 50,
        },
      ],
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (c) => money(c.raw) } },
      },
      scales: {
        x: {
          ticks: { color: tickColor },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          ticks: { color: tickColor, callback: (v) => num(v) },
          grid: { color: gridColor },
        },
      },
    },
  });

  const maxLen = Math.max(actualRs.length, baseRs.length);
  const longest = actualRs.length >= baseRs.length ? actualRs : baseRs;
  const labels = ['Start', ...longest.map((r) => r.date)];

  const startActualBal = actualRs.length ? actualRs[0].opening : P;
  const actualValues = [startActualBal];
  const baseValues = [P];

  for (let i = 0; i < maxLen; i++) {
    actualValues.push(i < actualRs.length ? actualRs[i].closing : 0);
    baseValues.push(i < baseRs.length ? baseRs[i].closing : 0);
  }

  charts.balance = new Chart($('balance'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          data: actualValues,
          label: 'Active Plan Balance',
          borderColor: '#0f9d85',
          backgroundColor: 'rgba(15, 157, 133, 0.12)',
          fill: true,
          tension: 0.22,
          pointRadius: 0,
          borderWidth: 2.2,
        },
        {
          data: baseValues,
          label: 'Original Baseline',
          borderColor: '#94a3b8',
          borderDash: [6, 4],
          fill: false,
          tension: 0.22,
          pointRadius: 0,
          borderWidth: 1.8,
        },
      ],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => `${c.dataset.label}: ${money(c.raw)}`,
          },
        },
      },
      scales: {
        x: {
          ticks: { color: tickColor, maxTicksLimit: 6, maxRotation: 0 },
          grid: { display: false },
        },
        y: {
          ticks: { color: tickColor, callback: (v) => num(v) },
          grid: { color: gridColor },
        },
      },
    },
  });
}

function exportCSV() {
  const head = [
    'Instalment',
    'Date',
    'Phase',
    'Disbursed',
    'Opening balance',
    'EMI / Instalment',
    'Interest',
    'Principal',
    'Prepayment',
    'Bank charges',
    'Closing balance',
    'Cumulative interest',
  ];
  const lines = [
    head,
    ...rows.map((r) => [
      r.index,
      r.date,
      r.phase,
      (r.disbursed || 0).toFixed(2),
      r.opening.toFixed(2),
      r.emi.toFixed(2),
      r.interest.toFixed(2),
      r.principal.toFixed(2),
      r.extra.toFixed(2),
      (r.charges || 0).toFixed(2),
      r.closing.toFixed(2),
      r.cumInt.toFixed(2),
    ]),
  ].map((a) =>
    a.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')
  );

  const blob = new Blob([lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'loan-repayment-schedule.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}

function resetLoan() {
  $('principal').value = 5000000;
  $('rate').value = 8.5;
  $('years').value = 10;
  $('start').value = '2026-12-01';
  $('currency').value = 'INR';
  $('enablePreEmi').checked = false;
  $('preEmiMode').value = 'preemi';
  $('enablePlanner').checked = false;
  $('strategy').value = 'same';
  $('monthlyExtra').value = 0;
  $('annualBonus').value = 0;
  $('stepUp').value = 0;
  $('enableCharges').checked = false;
  $('emiChargeVal').value = 0;
  $('emiChargeType').value = 'amt';
  $('upfrontFeeVal').value = 0;
  $('upfrontFeeType').value = 'pct';
  $('prepayFeePct').value = 0;
  $('filter').value = '';
  tranches = [];
  customPrepayments = {};
  expandedYears.clear();
  document
    .querySelectorAll('.preset-chip')
    .forEach((b) => b.classList.toggle('active', b.dataset.preset === 'home'));
  ensureDefaultTranches();
  calc();
}

// Theme Management
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const prefersDark =
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved || (prefersDark ? 'dark' : 'light');
  applyTheme(theme);
}

function applyTheme(theme) {
  const icon = $('themeIcon');
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
    icon.className = 'fa-solid fa-sun';
  } else {
    document.documentElement.removeAttribute('data-theme');
    icon.className = 'fa-solid fa-moon';
  }
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (_) {}
}

$('themeToggle').addEventListener('click', () => {
  const current =
    document.documentElement.getAttribute('data-theme') === 'dark'
      ? 'dark'
      : 'light';
  applyTheme(current === 'dark' ? 'light' : 'dark');
  calc();
});

// Share & Print
$('shareBtn').addEventListener('click', async () => {
  saveStateToStorageAndURL();
  try {
    await navigator.clipboard.writeText(window.location.href);
    $('shareIcon').className = 'fa-solid fa-check';
    $('shareText').textContent = 'Copied Link!';
    setTimeout(() => {
      $('shareIcon').className = 'fa-solid fa-link';
      $('shareText').textContent = 'Share Link';
    }, 2000);
  } catch (_) {
    prompt('Copy this shareable URL:', window.location.href);
  }
});

window.addEventListener('beforeprint', () => {
  if (charts.breakdown) charts.breakdown.resize();
  if (charts.balance) charts.balance.resize();
});

window.addEventListener('afterprint', () => {
  if (charts.breakdown) charts.breakdown.resize();
  if (charts.balance) charts.balance.resize();
});

$('printBtn').addEventListener('click', () => {
  window.print();
});

// Sliders <-> Inputs two-way binding
function bindSlider(inputId, sliderId) {
  const input = $(inputId);
  const slider = $(sliderId);
  slider.addEventListener('input', () => {
    input.value = slider.value;
    calc();
  });
  input.addEventListener('input', () => {
    slider.value = input.value;
    calc();
  });
}

bindSlider('principal', 'principalSlider');
bindSlider('rate', 'rateSlider');
bindSlider('years', 'yearsSlider');

// Presets
document.querySelectorAll('.preset-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = PRESETS[btn.dataset.preset];
    if (!preset) return;
    document
      .querySelectorAll('.preset-chip')
      .forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    $('principal').value = preset.principal;
    $('rate').value = preset.rate;
    $('years').value = preset.years;
    tranches = [];
    customPrepayments = {};
    ensureDefaultTranches();
    calc();
  });
});

// Pre-EMI Staged Disbursements Events (Max 10 stages)
$('trancheList').addEventListener('change', (e) => {
  if (e.target.matches('.tranche-date')) {
    const idx = Number(e.target.dataset.idx);
    if (tranches[idx]) tranches[idx].date = e.target.value;
    calc();
  } else if (e.target.matches('.tranche-amount')) {
    const idx = Number(e.target.dataset.idx);
    if (tranches[idx]) {
      tranches[idx].amount = Math.max(0, Number(e.target.value) || 0);
    }
    calc();
  }
});

$('trancheList').addEventListener('click', (e) => {
  const rmBtn = e.target.closest('[data-remove-idx]');
  if (rmBtn && tranches.length > 1) {
    const idx = Number(rmBtn.dataset.removeIdx);
    tranches.splice(idx, 1);
    calc();
  }
});

$('addTrancheBtn').addEventListener('click', () => {
  if (tranches.length >= MAX_TRANCHES) return;
  const P = Math.max(1, Number($('principal').value) || 5000000);
  const allocated = tranches.reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const remaining = round2(Math.max(0, P - allocated));
  const lastDate = tranches.length
    ? tranches[tranches.length - 1].date
    : $('start').value;
  tranches.push({
    date: addMonthsISO(lastDate, 2),
    amount: remaining,
  });
  calc();
});

$('autoBalanceTranchesBtn').addEventListener('click', () => {
  ensureDefaultTranches();
  const P = Math.max(1, Number($('principal').value) || 5000000);
  if (tranches.length === 1) {
    tranches[0].amount = round2(P);
  } else {
    const sumBeforeLast = round2(
      tranches
        .slice(0, -1)
        .reduce((s, t) => s + (Number(t.amount) || 0), 0)
    );
    if (sumBeforeLast < P) {
      tranches[tranches.length - 1].amount = round2(P - sumBeforeLast);
    } else {
      const equalShare = round2(P / tranches.length);
      tranches.forEach((t, i) => {
        t.amount =
          i === tranches.length - 1
            ? round2(P - equalShare * (tranches.length - 1))
            : equalShare;
      });
    }
  }
  calc();
});

// Toggle switches
['enablePreEmi', 'enablePlanner', 'enableCharges'].forEach((id) => {
  $(id).addEventListener('change', calc);
});

// Schedule table events (manual prepayment edit + yearly accordion toggle)
$('schedule').addEventListener('change', (e) => {
  if (e.target.matches('input[data-month]')) {
    const month = Number(e.target.dataset.month);
    const valStr = e.target.value.trim();
    if (valStr === '') {
      delete customPrepayments[month];
    } else {
      customPrepayments[month] = Math.max(0, Number(valStr) || 0);
    }
    calc();
  }
});

$('schedule').addEventListener('click', (e) => {
  const yearRow = e.target.closest('tr.year-row');
  if (yearRow) {
    const yr = Number(yearRow.dataset.year);
    if (expandedYears.has(yr)) {
      expandedYears.delete(yr);
    } else {
      expandedYears.add(yr);
    }
    render();
  }
});

// View Toggle (Monthly vs Yearly)
document.querySelectorAll('.toggle-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    scheduleView = btn.dataset.view;
    document
      .querySelectorAll('.toggle-btn')
      .forEach((b) => b.classList.toggle('active', b === btn));
    render();
  });
});

$('clearCustom').addEventListener('click', () => {
  customPrepayments = {};
  calc();
});

// Live updates on form fields
[
  'start',
  'currency',
  'preEmiMode',
  'strategy',
  'monthlyExtra',
  'annualBonus',
  'stepUp',
  'emiChargeVal',
  'emiChargeType',
  'upfrontFeeVal',
  'upfrontFeeType',
  'prepayFeePct',
].forEach((id) => {
  $(id).addEventListener('input', calc);
  $(id).addEventListener('change', calc);
});

$('calculate').addEventListener('click', calc);
$('filter').addEventListener('input', () => render());
$('reset').addEventListener('click', resetLoan);
$('export').addEventListener('click', exportCSV);

// Initialize
initTheme();
loadStateFromURLOrStorage();
calc();
