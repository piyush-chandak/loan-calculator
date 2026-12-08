import React from 'react';
import { MetricCard } from './ui';
import { LoanCharts } from './LoanCharts';
import { formatMoney, pctFmt, round2 } from '../utils/formatters';

export function Dashboard({ result, rate, years, currency, theme }) {
  if (!result) {
    return (
      <div className="dashboard">
        <div className="insight-banner">
          <i className="fa-solid fa-circle-info" aria-hidden="true" />
          <span>Enter valid loan details to calculate your schedule.</span>
        </div>
      </div>
    );
  }

  const {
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
  } = result;

  const m = (val) => formatMoney(val, currency);

  let emiSub = 'Regular monthly payment';
  if (perMonthFee > 0) {
    emiSub = `${m(displayEmi)} EMI + ${m(perMonthFee)} fee`;
  } else if (preEmiEnabled && maxDisbOffset > 0 && preEmiMode === 'preemi') {
    emiSub = `After ${maxDisbOffset} Pre-EMI mos`;
  } else if (stepUpPercent > 0) {
    emiSub = `Steps up ${stepUpPercent}%/yr`;
  }

  const intPct = totalPaid > 0 ? round2((totalInt / totalPaid) * 100) : 0;
  const interestSub =
    totalPreEmiInt > 0
      ? `Incl. ${m(totalPreEmiInt)} Pre-EMI int`
      : `${pctFmt(intPct)} of total payment`;

  const finalDate = rows.length ? rows[rows.length - 1].date : '—';
  const payoffSub =
    totalPreEmiInt > 0
      ? `${maxDisbOffset} Pre-EMI + ${emiMonthCounter} EMI mos`
      : `${rows.length} of ${baselineRows.length} instalments`;

  const extraCostsSub =
    totalBankCharges > 0 || totalPreEmiInt > 0
      ? `${m(totalPreEmiInt)} Pre-EMI • ${m(totalBankCharges)} fees`
      : 'Pre-EMI int + bank fees';

  const monthsSavedSub =
    monthsSavedCount >= 12
      ? `~${yrsSaved} years faster payoff`
      : 'Months saved vs baseline';

  const hasSavings = saved > 0 || monthsSavedCount > 0;

  return (
    <div className="dashboard">
      <div className="results">
        <MetricCard
          label="Starting Monthly EMI"
          value={m(displayEmi + perMonthFee)}
          sub={emiSub}
        />
        <MetricCard
          label="Total interest"
          value={m(totalInt)}
          sub={interestSub}
        />
        <MetricCard
          label="Total payment"
          value={m(totalPaid)}
          sub="Principal + interest"
        />
        <MetricCard label="Loan payoff" value={finalDate} sub={payoffSub} />
      </div>

      <div className="results results-secondary">
        <MetricCard
          label="Total prepayments"
          value={m(totalPrepaid)}
          sub="Extra principal paid"
        />
        <MetricCard
          label="Pre-EMI & bank charges"
          value={m(totalPreEmiInt + totalBankCharges)}
          sub={extraCostsSub}
        />
        <MetricCard
          label="Interest saved"
          value={m(saved)}
          sub="Compared with baseline"
          positive
        />
        <MetricCard
          label="Tenure reduced"
          value={`${monthsSavedCount} mos`}
          sub={monthsSavedSub}
          positive
        />
      </div>

      <div
        className={`insight-banner ${hasSavings ? 'has-savings' : ''}`}
        aria-live="polite"
      >
        <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
        <span>
          {hasSavings ? (
            <>
              <strong>Smart Prepayment Impact:</strong> By prepaying{' '}
              <strong>{m(totalPrepaid)}</strong>, you save{' '}
              <strong>{m(saved)}</strong> in interest and cut{' '}
              <strong>
                {monthsSavedCount} EMI months (~{yrsSaved} yrs)
              </strong>
              , finishing by <strong>{finalDate}</strong>.
            </>
          ) : (
            <>
              <strong>Loan Summary:</strong> A{' '}
              <strong>{m(totalScheduledPrincipal)}</strong> loan at{' '}
              <strong>{rate}% p.a.</strong> for <strong>{years} years</strong>{' '}
              has a full monthly outflow of{' '}
              <strong>{m(displayEmi + perMonthFee)}/mo</strong> and{' '}
              <strong>{m(totalInt)}</strong> in total interest until{' '}
              <strong>{finalDate}</strong>.
            </>
          )}
          {(totalPreEmiInt > 0 || totalBankCharges > 0) && (
            <>
              {' '}
              Includes{' '}
              {totalPreEmiInt > 0 && (
                <>
                  <strong>{m(totalPreEmiInt)}</strong> in Pre-EMI interest
                  across <strong>{maxDisbOffset} staged months</strong>
                </>
              )}
              {totalPreEmiInt > 0 && totalBankCharges > 0 && ' and '}
              {totalBankCharges > 0 && (
                <>
                  <strong>{m(totalBankCharges)}</strong> in bank charges
                </>
              )}
              .
            </>
          )}
        </span>
      </div>

      <LoanCharts result={result} currency={currency} theme={theme} />
    </div>
  );
}
