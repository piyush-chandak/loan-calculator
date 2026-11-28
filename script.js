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

const STORAGE_KEY = 'loan_clarity_state_v3';
const THEME_KEY = 'loan_clarity_theme';

let rows = [];
let baselineRows = [];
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
}

function money(n) {
  return new Intl.NumberFormat(getLocale(), {
    style: 'currency',
    currency: getCurrency(),
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);
}

function num(n) {
  return new Intl.NumberFormat(getLocale(), {
    maximumFractionDigits: 0,
  }).format(n || 0);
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

function addMonthsObj(dateStr, n) {
  const d = new Date(dateStr + 'T12:00:00');
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return {
    year: d.getFullYear(),
    label: d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
  };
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

function updatePlannerVisibility() {
  const enabled = $('enablePlanner').checked;
  $('plannerBody').hidden = !enabled;
}

function updateClearCustomBtn() {
  const hasCustom = Object.keys(customPrepayments).length > 0;
  $('clearCustom').hidden = !hasCustom;
}

function saveStateToStorageAndURL() {
  const state = {
    p: $('principal').value,
    r: $('rate').value,
    y: $('years').value,
    s: $('start').value,
    c: $('currency').value,
    ep: $('enablePlanner').checked ? '1' : '0',
    st: $('strategy').value,
    me: $('monthlyExtra').value,
    ab: $('annualBonus').value,
    su: $('stepUp').value,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_) {}

  const params = new URLSearchParams();
  Object.entries(state).forEach(([k, v]) => {
    if (v !== '' && v !== '0') params.set(k, v);
  });
  const query = params.toString();
  const newUrl = query
    ? `${window.location.pathname}?${query}`
    : window.location.pathname;
  window.history.replaceState({}, '', newUrl);
}

function loadStateFromURLOrStorage() {
  const params = new URLSearchParams(window.location.search);
  let state = null;

  if (params.has('p') || params.has('r') || params.has('y')) {
    state = Object.fromEntries(params.entries());
  } else {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) state = JSON.parse(saved);
    } catch (_) {}
  }

  if (!state) return;

  if (state.p) $('principal').value = state.p;
  if (state.r) $('rate').value = state.r;
  if (state.y) $('years').value = state.y;
  if (state.s) $('start').value = state.s;
  if (state.c) $('currency').value = state.c;
  if (state.st) $('strategy').value = state.st;
  if (state.me !== undefined) $('monthlyExtra').value = state.me;
  if (state.ab !== undefined) $('annualBonus').value = state.ab;
  if (state.su !== undefined) $('stepUp').value = state.su;

  const hasPlannerValues =
    state.ep === '1' ||
    Number(state.me) > 0 ||
    Number(state.ab) > 0 ||
    Number(state.su) > 0;
  $('enablePlanner').checked = Boolean(hasPlannerValues);
  updatePlannerVisibility();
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
      emi: payment,
      interest,
      principal,
      extra: 0,
      closing,
      cumInt,
    });
    bal = closing;
  }
  return list;
}

function calc() {
  updateCurrencySymbols();
  syncSlidersFromInputs();
  updatePlannerVisibility();
  updateClearCustomBtn();

  const P = Number($('principal').value);
  const annual = Number($('rate').value);
  const years = Number($('years').value);
  const n = Math.round(years * 12);
  const start = $('start').value;
  const rate = annual / 1200;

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

  if (!(P > 0 && annual >= 0 && years > 0 && n > 0 && start)) {
    return;
  }

  saveStateToStorageAndURL();

  const baseEMI = pmt(P, rate, n);
  baselineRows = computeBaselineSchedule(P, rate, n, baseEMI, start);
  const originalInterest = baselineRows.length
    ? baselineRows[baselineRows.length - 1].cumInt
    : 0;

  let bal = P;
  let cumInt = 0;
  let totalInt = 0;
  let totalPaid = 0;
  let totalPrepaid = 0;
  let month = 0;

  const newRows = [];

  while (bal > 0.005 && month < Math.max(n + 600, 1200)) {
    month++;
    const opening = bal;
    const interest = opening * rate;
    let scheduledEmi = baseEMI;

    if (strategy === 'emi' && month > 1 && month <= n) {
      scheduledEmi = pmt(bal, rate, Math.max(1, n - month + 1));
    }

    const yearIndex = Math.floor((month - 1) / 12);
    const stepUpMultiplier = Math.pow(1 + stepUpPercent / 100, yearIndex);
    const targetEmi = scheduledEmi * stepUpMultiplier;

    const payment = Math.min(targetEmi, opening + interest);
    const principal = Math.max(0, payment - interest);
    const afterEmi = Math.max(0, opening - principal);

    const plannedExtra =
      monthlyExtraInput + (month % 12 === 0 ? annualBonusInput : 0);
    const isCustom = Object.prototype.hasOwnProperty.call(
      customPrepayments,
      month
    );
    const rawExtra = isCustom ? customPrepayments[month] : plannedExtra;
    const extra = Math.min(Math.max(0, Number(rawExtra) || 0), afterEmi);

    let closing = Math.max(0, afterEmi - extra);
    if (closing < 0.005) closing = 0;

    cumInt += interest;
    totalInt += interest;
    totalPaid += payment + extra;
    totalPrepaid += extra;

    const dObj = addMonthsObj(start, month - 1);
    newRows.push({
      index: month,
      date: dObj.label,
      year: dObj.year,
      opening,
      emi: payment,
      interest,
      principal,
      extra,
      isCustom,
      closing,
      cumInt,
    });

    bal = closing;
  }

  rows = newRows;

  const saved = Math.max(0, originalInterest - totalInt);
  const monthsSavedCount = Math.max(0, baselineRows.length - rows.length);
  const yrsSaved = (monthsSavedCount / 12).toFixed(1);

  $('emi').textContent = money(baseEMI);
  $('emiSub').textContent =
    stepUpPercent > 0
      ? `Steps up ${stepUpPercent}%/yr`
      : 'Regular monthly payment';
  $('interest').textContent = money(totalInt);
  const intPct = totalPaid > 0 ? Math.round((totalInt / totalPaid) * 100) : 0;
  $('interestSub').textContent = `${intPct}% of total payment`;
  $('total').textContent = money(totalPaid);
  $('payoff').textContent = rows.length ? rows[rows.length - 1].date : '—';
  $('payoffSub').textContent = `${rows.length} of ${baselineRows.length} instalments`;

  $('prepaidTotal').textContent = money(totalPrepaid);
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
    if (saved > 0 || monthsSavedCount > 0) {
      banner.classList.add('has-savings');
      insightEl.innerHTML = `<strong>Smart Prepayment Impact:</strong> By prepaying <strong>${money(totalPrepaid)}</strong>, you save <strong>${money(saved)}</strong> in total interest and finish your loan <strong>${monthsSavedCount} months (~${yrsSaved} yrs) earlier</strong> by <strong>${finalDate}</strong>.`;
    } else {
      banner.classList.remove('has-savings');
      insightEl.innerHTML = `<strong>Baseline Summary:</strong> A <strong>${money(P)}</strong> loan at <strong>${annual}% p.a.</strong> for <strong>${years} years</strong> costs <strong>${money(baseEMI)}/mo</strong>, with <strong>${money(totalInt)}</strong> in total interest (${intPct}% of total outflow) until <strong>${finalDate}</strong>. Toggle the <strong>Recurring Prepayment Planner</strong> to see how much you can save.`;
    }
  }

  render();
  drawCharts(P, totalInt, saved, rows, baselineRows);
}

function render() {
  const q = $('filter').value.trim().toLowerCase();

  if (scheduleView === 'monthly') {
    $('scheduleHead').innerHTML = `<tr>
      <th>#</th>
      <th>EMI date</th>
      <th>Opening balance</th>
      <th>EMI</th>
      <th>Interest</th>
      <th>Principal</th>
      <th>Prepayment <span class="muted no-print">(edit)</span></th>
      <th>Closing balance</th>
      <th>Cumulative interest</th>
    </tr>`;

    $('schedule').innerHTML = rows
      .filter((r) => `${r.index} ${r.date}`.toLowerCase().includes(q))
      .map(
        (r) => `<tr>
        <td>${r.index}</td>
        <td>${r.date}</td>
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
            step="1000"
            value="${r.extra || ''}"
            placeholder="0"
            data-month="${r.index}"
          >
        </td>
        <td><b>${money(r.closing)}</b></td>
        <td>${money(r.cumInt)}</td>
      </tr>`
      )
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
      <td><b>${money(g.closing)}</b></td>
      <td>${money(g.cumInt)}</td>
    </tr>`);

    if (isOpen) {
      g.months.forEach((m) => {
        html.push(`<tr class="year-detail-row">
          <td>#${m.index}</td>
          <td>${m.date}</td>
          <td>${money(m.opening)}</td>
          <td>${money(m.emi)}</td>
          <td>${money(m.interest)}</td>
          <td>${money(m.principal)}</td>
          <td class="${m.extra > 0 ? 'positive' : ''}">${money(m.extra)}</td>
          <td><b>${money(m.closing)}</b></td>
          <td>${money(m.cumInt)}</td>
        </tr>`);
      });
    }
  });

  $('schedule').innerHTML = html.join('');
}

function drawCharts(P, int, saved, actualRs, baseRs) {
  if (charts.breakdown) charts.breakdown.destroy();
  if (charts.balance) charts.balance.destroy();

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const gridColor = isDark ? '#283548' : '#edf1f6';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  charts.breakdown = new Chart($('breakdown'), {
    type: 'bar',
    data: {
      labels: ['Principal', 'Effective Interest', 'Interest Saved'],
      datasets: [
        {
          data: [P, int, saved],
          backgroundColor: ['#2563eb', '#f59e0b', '#0f9d85'],
          borderRadius: 7,
          maxBarThickness: 58,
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

  const actualValues = [P];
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
          label: 'With Prepayments',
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
    'Opening balance',
    'EMI',
    'Interest',
    'Principal',
    'Prepayment',
    'Closing balance',
    'Cumulative interest',
  ];
  const lines = [
    head,
    ...rows.map((r) => [
      r.index,
      r.date,
      r.opening.toFixed(2),
      r.emi.toFixed(2),
      r.interest.toFixed(2),
      r.principal.toFixed(2),
      r.extra.toFixed(2),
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
  $('enablePlanner').checked = false;
  $('strategy').value = 'same';
  $('monthlyExtra').value = 0;
  $('annualBonus').value = 0;
  $('stepUp').value = 0;
  $('filter').value = '';
  customPrepayments = {};
  expandedYears.clear();
  document
    .querySelectorAll('.preset-chip')
    .forEach((b) => b.classList.toggle('active', b.dataset.preset === 'home'));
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

// Share & Print (resize charts before/after print so canvas never overflows)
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
    customPrepayments = {};
    calc();
  });
});

// Toggle Recurring Prepayment Planner
$('enablePlanner').addEventListener('change', calc);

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
['start', 'currency', 'strategy', 'monthlyExtra', 'annualBonus', 'stepUp'].forEach(
  (id) => {
    $(id).addEventListener('input', calc);
    $(id).addEventListener('change', calc);
  }
);

$('calculate').addEventListener('click', calc);
$('filter').addEventListener('input', render);
$('reset').addEventListener('click', resetLoan);
$('export').addEventListener('click', exportCSV);

// Initialize
initTheme();
loadStateFromURLOrStorage();
calc();
