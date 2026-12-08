import { MAX_TRANCHES } from './constants';
import { addMonthsISO, addMonthsObj, dateToYM, round2 } from './formatters';

export function pmt(P, r, n) {
  return r === 0 ? P / n : (P * r) / (1 - Math.pow(1 + r, -n));
}

export function createDefaultTranches(principal, start) {
  const P = Math.max(1, Number(principal) || 5000000);
  const startDate = start || '2026-12-01';
  const t1 = round2(P * 0.4);
  const t2 = round2(P * 0.35);
  const t3 = round2(P - t1 - t2);
  return [
    { date: startDate, amount: t1 },
    { date: addMonthsISO(startDate, 3), amount: t2 },
    { date: addMonthsISO(startDate, 6), amount: t3 },
  ];
}

export function computeBaselineSchedule(P, rate, n, baseEMI, start) {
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

/**
 * Pure loan calculation engine: computes baseline, prepayment schedule, KPIs, and chart inputs.
 */
export function calculateLoan(state) {
  const P = Number(state.principal);
  const annual = Number(state.rate);
  const years = Number(state.years);
  const n = Math.max(1, Math.round(years * 12));
  const start = state.start;
  const rate = annual / 1200;

  if (!(P > 0 && annual >= 0 && years > 0 && n > 0 && start)) {
    return null;
  }

  const plannerEnabled = Boolean(state.enablePlanner);
  const monthlyExtraInput = plannerEnabled
    ? Math.max(0, Number(state.monthlyExtra) || 0)
    : 0;
  const annualBonusInput = plannerEnabled
    ? Math.max(0, Number(state.annualBonus) || 0)
    : 0;
  const stepUpPercent = plannerEnabled
    ? Math.max(0, Number(state.stepUp) || 0)
    : 0;
  const strategy = plannerEnabled ? state.strategy : 'same';

  const preEmiEnabled = Boolean(state.enablePreEmi);
  const preEmiMode = state.preEmiMode || 'preemi';
  const tranches = Array.isArray(state.tranches) ? state.tranches : [];

  const chargesEnabled = Boolean(state.enableCharges);
  const emiChargeVal = chargesEnabled
    ? Math.max(0, Number(state.emiChargeVal) || 0)
    : 0;
  const emiChargeType = state.emiChargeType || 'amt';
  const upfrontFeeVal = chargesEnabled
    ? Math.max(0, Number(state.upfrontFeeVal) || 0)
    : 0;
  const upfrontFeeType = state.upfrontFeeType || 'pct';
  const prepayFeePct = chargesEnabled
    ? Math.max(0, Number(state.prepayFeePct) || 0)
    : 0;

  const customPrepayments = state.customPrepayments || {};

  // Baseline comparison
  const baseEMI = pmt(P, rate, n);
  const baselineRows = computeBaselineSchedule(P, rate, n, baseEMI, start);
  const originalInterest = baselineRows.length
    ? baselineRows[baselineRows.length - 1].cumInt
    : 0;

  // Build Tranche Schedule Map by Month Offset (0 = start month)
  const startYM = dateToYM(start);
  const disbByOffset = new Map();
  let maxDisbOffset = 0;

  if (preEmiEnabled && tranches.length > 0) {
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

  const upfrontFeeAmount =
    upfrontFeeType === 'pct'
      ? (totalScheduledPrincipal * upfrontFeeVal) / 100
      : upfrontFeeVal;

  let bal = 0;
  let cumInt = 0;
  let totalInt = 0;
  let totalPreEmiInt = 0;
  let totalPaid = upfrontFeeAmount;
  let totalPrepaid = 0;
  let totalBankCharges = upfrontFeeAmount;
  let month = 0;
  let emiMonthCounter = 0;
  let currentFullEmi = pmt(totalScheduledPrincipal, rate, n);

  const rows = [];
  const maxMonthsLimit = Math.max(n + maxDisbOffset + 600, 1200);

  while ((bal > 0.005 || month <= maxDisbOffset) && month < maxMonthsLimit) {
    const offset = month;
    month++;

    const newDisb = disbByOffset.get(offset) || 0;
    const opening = bal + newDisb;
    const interest = opening * rate;

    const isPreEmiPhase =
      preEmiEnabled && preEmiMode === 'preemi' && offset < maxDisbOffset;

    let payment = 0;
    let principal = 0;
    let phase = 'EMI';

    if (isPreEmiPhase) {
      payment = interest;
      principal = 0;
      phase = 'Pre-EMI';
      totalPreEmiInt += interest;
    } else {
      emiMonthCounter++;
      if (preEmiEnabled && preEmiMode === 'full' && newDisb > 0) {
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

    const plannedExtra = isPreEmiPhase
      ? 0
      : monthlyExtraInput + (emiMonthCounter % 12 === 0 ? annualBonusInput : 0);
    const isCustom = Object.prototype.hasOwnProperty.call(customPrepayments, month);
    const rawExtra = isCustom ? customPrepayments[month] : plannedExtra;
    const extra = Math.min(Math.max(0, Number(rawExtra) || 0), afterEmi);

    let closing = Math.max(0, afterEmi - extra);
    if (closing < 0.005) closing = 0;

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
    rows.push({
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

  return {
    rows,
    baselineRows,
    totalScheduledPrincipal,
    totalInt,
    totalPreEmiInt,
    totalPaid,
    totalPrepaid,
    totalBankCharges,
    saved,
    monthsSavedCount,
    yrsSaved,
    displayEmi,
    perMonthFee,
    maxDisbOffset,
    emiMonthCounter,
    stepUpPercent,
    preEmiEnabled,
    preEmiMode,
  };
}

export function exportScheduleCSV(rows) {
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
