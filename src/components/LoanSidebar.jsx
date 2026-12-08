import React from 'react';
import {
  Button,
  CollapsiblePlanner,
  ComboInput,
  Input,
  RangeSlider,
  Select,
} from './ui';
import { CURRENCY_OPTIONS, MAX_TRANCHES, PRESETS } from '../utils/constants';
import {
  addMonthsISO,
  compactAmount,
  formatMoney,
  getCurrencySymbol,
  pctFmt,
  round2,
} from '../utils/formatters';
import { createDefaultTranches } from '../utils/loanCalculator';

export function LoanSidebar({
  state,
  activePreset,
  onSelectPreset,
  onChangeField,
  onUpdateTranches,
  onReset,
}) {
  const sym = getCurrencySymbol(state.currency);
  const P = Math.max(0.01, Number(state.principal) || 1);
  const tranches =
    Array.isArray(state.tranches) && state.tranches.length > 0
      ? state.tranches
      : createDefaultTranches(state.principal, state.start);

  const allocated = round2(
    tranches.reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
  );
  const diff = round2(P - allocated);
  const rawPct = (allocated / P) * 100;
  const pctTotal = Math.min(100, rawPct);

  const handleAddTranche = () => {
    if (tranches.length >= MAX_TRANCHES) return;
    const remaining = round2(Math.max(0, P - allocated));
    const lastDate = tranches.length
      ? tranches[tranches.length - 1].date
      : state.start;
    onUpdateTranches([
      ...tranches,
      { date: addMonthsISO(lastDate, 2), amount: remaining },
    ]);
  };

  const handleAutoBalance = () => {
    if (tranches.length === 1) {
      onUpdateTranches([{ ...tranches[0], amount: round2(P) }]);
      return;
    }
    const sumBeforeLast = round2(
      tranches.slice(0, -1).reduce((s, t) => s + (Number(t.amount) || 0), 0)
    );
    if (sumBeforeLast < P) {
      onUpdateTranches(
        tranches.map((t, i) =>
          i === tranches.length - 1 ? { ...t, amount: round2(P - sumBeforeLast) } : t
        )
      );
    } else {
      const equalShare = round2(P / tranches.length);
      onUpdateTranches(
        tranches.map((t, i) => ({
          ...t,
          amount:
            i === tranches.length - 1
              ? round2(P - equalShare * (tranches.length - 1))
              : equalShare,
        }))
      );
    }
  };

  const handleTrancheChange = (idx, field, value) => {
    onUpdateTranches(
      tranches.map((t, i) =>
        i === idx
          ? {
              ...t,
              [field]:
                field === 'amount' ? Math.max(0, Number(value) || 0) : value,
            }
          : t
      )
    );
  };

  const handleRemoveTranche = (idx) => {
    if (tranches.length <= 1) return;
    onUpdateTranches(tranches.filter((_, i) => i !== idx));
  };

  return (
    <aside className="panel">
      <div className="panel-header">
        <h2>Loan details</h2>
        <div className="presets no-print" role="group" aria-label="Loan type presets">
          <Button
            variant="preset"
            active={activePreset === 'home'}
            onClick={() => onSelectPreset('home')}
            icon="fa-solid fa-house"
          >
            Home
          </Button>
          <Button
            variant="preset"
            active={activePreset === 'car'}
            onClick={() => onSelectPreset('car')}
            icon="fa-solid fa-car"
          >
            Car
          </Button>
          <Button
            variant="preset"
            active={activePreset === 'personal'}
            onClick={() => onSelectPreset('personal')}
            icon="fa-solid fa-user"
          >
            Personal
          </Button>
        </div>
      </div>

      <Input
        id="principal"
        label="Loan amount"
        labelHint={compactAmount(state.principal, state.currency)}
        prefix={sym}
        type="number"
        min="1"
        step="any"
        value={state.principal}
        onChange={(e) => onChangeField('principal', e.target.value)}
      >
        <RangeSlider
          id="principalSlider"
          min="50000"
          max="30000000"
          step="1000"
          value={state.principal}
          aria-label="Loan amount slider"
          onChange={(e) => onChangeField('principal', e.target.value)}
        />
      </Input>

      <div className="field-row-equal">
        <Input
          id="rate"
          label="Interest rate"
          labelHint="% p.a."
          type="number"
          min="0"
          max="60"
          step="any"
          value={state.rate}
          onChange={(e) => onChangeField('rate', e.target.value)}
        >
          <RangeSlider
            id="rateSlider"
            min="1"
            max="25"
            step="0.01"
            value={state.rate}
            aria-label="Annual interest rate slider"
            onChange={(e) => onChangeField('rate', e.target.value)}
          />
        </Input>

        <Input
          id="years"
          label="Tenure"
          labelHint="Years"
          type="number"
          min="0.08"
          max="40"
          step="any"
          value={state.years}
          onChange={(e) => onChangeField('years', e.target.value)}
        >
          <RangeSlider
            id="yearsSlider"
            min="0.5"
            max="30"
            step="0.1"
            value={state.years}
            aria-label="Loan tenure slider"
            onChange={(e) => onChangeField('years', e.target.value)}
          />
        </Input>
      </div>

      <div className="field-row">
        <Input
          id="start"
          label="First EMI date"
          type="date"
          value={state.start}
          onChange={(e) => onChangeField('start', e.target.value)}
        />
        <Select
          id="currency"
          label="Currency"
          value={state.currency}
          onChange={(e) => onChangeField('currency', e.target.value)}
          options={CURRENCY_OPTIONS}
        />
      </div>

      <CollapsiblePlanner
        id="enablePreEmi"
        icon="fa-solid fa-layer-group"
        title="Pre-EMI & Staged Disbursements"
        badge={state.enablePreEmi ? `${tranches.length}/${MAX_TRANCHES} stages` : 'Max 10'}
        enabled={state.enablePreEmi}
        onToggle={(val) => onChangeField('enablePreEmi', val)}
      >
        <Select
          id="preEmiMode"
          label="Repayment mode during disbursement"
          value={state.preEmiMode}
          onChange={(e) => onChangeField('preEmiMode', e.target.value)}
          options={[
            { value: 'preemi', label: 'Pre-EMI (Pay interest only until final stage)' },
            { value: 'full', label: 'Full EMI from 1st stage (Pro-rata on disbursed)' },
          ]}
        />

        <div className="disburse-summary">
          <div className="disburse-stat">
            <span>
              Allocated:{' '}
              <strong>
                {formatMoney(allocated, state.currency)} ({pctFmt(rawPct)})
              </strong>
            </span>
            <span
              className={
                Math.abs(diff) < 0.01
                  ? 'positive'
                  : diff > 0
                    ? 'muted'
                    : 'negative'
              }
            >
              {Math.abs(diff) < 0.01
                ? '100% Allocated'
                : diff > 0
                  ? `Unallocated: ${formatMoney(diff, state.currency)}`
                  : `Exceeds by: ${formatMoney(Math.abs(diff), state.currency)}`}
            </span>
          </div>
          <div className="disburse-progress">
            <div
              className={[
                'disburse-progress-bar',
                diff > 0.01 ? 'warning' : '',
                diff < -0.01 ? 'danger' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{ width: `${Math.max(4, pctTotal)}%` }}
            />
          </div>
        </div>

        <div className="tranche-head">
          <span>#</span>
          <span>Date</span>
          <span>Amount / %</span>
          <span className="no-print" />
        </div>
        <div className="tranche-list">
          {tranches.map((t, idx) => {
            const stagePct = ((Number(t.amount) || 0) / P) * 100;
            return (
              <div className="tranche-row" key={idx}>
                <span className="tranche-badge">#{idx + 1}</span>
                <input
                  type="date"
                  className="tranche-date"
                  value={t.date}
                  aria-label={`Disbursement stage ${idx + 1} date`}
                  onChange={(e) => handleTrancheChange(idx, 'date', e.target.value)}
                />
                <div className="tranche-amt-wrap">
                  <input
                    type="number"
                    className="tranche-amount"
                    min="0"
                    step="any"
                    value={t.amount}
                    aria-label={`Disbursement stage ${idx + 1} amount`}
                    onChange={(e) => handleTrancheChange(idx, 'amount', e.target.value)}
                  />
                  <span className="pct-tag">{pctFmt(stagePct)}</span>
                </div>
                <Button
                  variant="tranche-remove"
                  className="no-print"
                  title="Remove stage"
                  disabled={tranches.length <= 1}
                  onClick={() => handleRemoveTranche(idx)}
                  icon="fa-solid fa-xmark"
                />
              </div>
            );
          })}
        </div>

        <div className="tranche-actions no-print">
          <Button
            variant="secondary"
            size="sm"
            disabled={tranches.length >= MAX_TRANCHES}
            onClick={handleAddTranche}
            icon="fa-solid fa-plus"
          >
            Add stage ({tranches.length}/{MAX_TRANCHES})
          </Button>
          <Button
            variant="reset"
            size="sm"
            title="Distribute remaining loan balance to last stage"
            onClick={handleAutoBalance}
            icon="fa-solid fa-wand-magic-sparkles"
          >
            Auto-fill balance
          </Button>
        </div>
      </CollapsiblePlanner>

      <CollapsiblePlanner
        id="enablePlanner"
        icon="fa-solid fa-bolt"
        title="Recurring Prepayment Planner"
        enabled={state.enablePlanner}
        onToggle={(val) => onChangeField('enablePlanner', val)}
      >
        <div className="field-row-equal">
          <Input
            id="monthlyExtra"
            label="Monthly extra"
            prefix={sym}
            type="number"
            min="0"
            step="any"
            placeholder="5000"
            value={state.monthlyExtra}
            onChange={(e) => onChangeField('monthlyExtra', e.target.value)}
          />
          <Input
            id="annualBonus"
            label="Annual bonus"
            labelHint="12th mo"
            prefix={sym}
            type="number"
            min="0"
            step="any"
            placeholder="100000"
            value={state.annualBonus}
            onChange={(e) => onChangeField('annualBonus', e.target.value)}
          />
        </div>

        <div className="field-row-equal">
          <Input
            id="stepUp"
            label="Step-up EMI"
            labelHint="% / yr"
            type="number"
            min="0"
            max="50"
            step="any"
            placeholder="5"
            value={state.stepUp}
            onChange={(e) => onChangeField('stepUp', e.target.value)}
          />
          <Select
            id="strategy"
            label="After prepayment"
            value={state.strategy}
            onChange={(e) => onChangeField('strategy', e.target.value)}
            options={[
              { value: 'same', label: 'Reduce tenure' },
              { value: 'emi', label: 'Reduce EMI' },
            ]}
          />
        </div>
      </CollapsiblePlanner>

      <CollapsiblePlanner
        id="enableCharges"
        icon="fa-solid fa-building-columns"
        title="Bank & EMI Extra Charges"
        enabled={state.enableCharges}
        onToggle={(val) => onChangeField('enableCharges', val)}
      >
        <ComboInput
          id="emiChargeVal"
          label="Monthly charge on EMI"
          labelHint="Insurance / Service"
          value={state.emiChargeVal}
          onChange={(e) => onChangeField('emiChargeVal', e.target.value)}
          selectId="emiChargeType"
          selectAriaLabel="Monthly EMI charge type"
          selectValue={state.emiChargeType}
          onSelectChange={(e) => onChangeField('emiChargeType', e.target.value)}
          options={[
            { value: 'amt', label: `${sym} / mo` },
            { value: 'pct', label: '% of EMI' },
          ]}
        />

        <ComboInput
          id="upfrontFeeVal"
          label="One-time processing / login fee"
          value={state.upfrontFeeVal}
          onChange={(e) => onChangeField('upfrontFeeVal', e.target.value)}
          selectId="upfrontFeeType"
          selectAriaLabel="Upfront processing fee type"
          selectValue={state.upfrontFeeType}
          onSelectChange={(e) => onChangeField('upfrontFeeType', e.target.value)}
          options={[
            { value: 'pct', label: '% of Loan' },
            { value: 'amt', label: `${sym} Fixed` },
          ]}
        />

        <Input
          id="prepayFeePct"
          label="Prepayment penalty charge"
          labelHint="% of prepaid"
          type="number"
          min="0"
          max="10"
          step="any"
          placeholder="0"
          value={state.prepayFeePct}
          onChange={(e) => onChangeField('prepayFeePct', e.target.value)}
        />
      </CollapsiblePlanner>

      <div className="btn-group no-print">
        <Button variant="reset" id="reset" onClick={onReset} icon="fa-solid fa-rotate-left">
          Reset example
        </Button>
      </div>

      <div className="note">
        Monthly reducing-balance interest: EMI is paid first and extra
        prepayments reduce principal at the end of that month.
      </div>
    </aside>
  );
}
