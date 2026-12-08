import React, { useMemo, useState } from 'react';
import { Button, SearchInput } from './ui';
import { compactAmount, formatMoney, round2 } from '../utils/formatters';
import { exportScheduleCSV } from '../utils/loanCalculator';

export function RepaymentSchedule({
  rows = [],
  currency,
  preEmiEnabled,
  customPrepayments,
  onCustomPrepaymentChange,
  onClearCustomPrepayments,
}) {
  const [view, setView] = useState('monthly');
  const [filter, setFilter] = useState('');
  const [expandedYears, setExpandedYears] = useState(() => new Set());

  const q = filter.trim().toLowerCase();
  const hasAnyCharges = rows.some((r) => (r.charges || 0) > 0);
  const hasCustom = Object.keys(customPrepayments || {}).length > 0;
  const m = (val) => formatMoney(val, currency);

  const filteredMonthlyRows = useMemo(
    () =>
      rows.filter((r) =>
        `${r.index} ${r.date} ${r.phase}`.toLowerCase().includes(q)
      ),
    [rows, q]
  );

  const yearGroups = useMemo(() => {
    const map = new Map();
    rows.forEach((r) => {
      if (!map.has(r.year)) {
        map.set(r.year, {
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
      const g = map.get(r.year);
      g.months.push(r);
      g.emi += r.emi;
      g.interest += r.interest;
      g.principal += r.principal;
      g.extra += r.extra;
      g.charges += r.charges || 0;
      g.closing = r.closing;
      g.cumInt = r.cumInt;
    });

    const list = [];
    map.forEach((g) => {
      if (
        !q ||
        String(g.year).includes(q) ||
        g.months.some((mo) => mo.date.toLowerCase().includes(q))
      ) {
        list.push(g);
      }
    });
    return list;
  }, [rows, q]);

  const toggleYear = (year) => {
    setExpandedYears((prev) => {
      const next = new Set(prev);
      if (next.has(year)) {
        next.delete(year);
      } else {
        next.add(year);
      }
      return next;
    });
  };

  return (
    <section className="section">
      <div className="section-head">
        <div>
          <h2>Repayment schedule</h2>
          <p>
            Switch between monthly and yearly summaries, or override any month's
            prepayment directly in the table.
          </p>
        </div>
        <div className="table-tools no-print">
          <div
            className="view-toggle"
            role="tablist"
            aria-label="Schedule view toggle"
          >
            <Button
              variant="toggle"
              active={view === 'monthly'}
              onClick={() => setView('monthly')}
              icon="fa-regular fa-calendar"
            >
              Monthly
            </Button>
            <Button
              variant="toggle"
              active={view === 'yearly'}
              onClick={() => setView('yearly')}
              icon="fa-solid fa-layer-group"
            >
              Yearly
            </Button>
          </div>
          <SearchInput
            id="filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search month / year"
          />
          {hasCustom && (
            <Button
              variant="secondary"
              title="Clear manual table edits"
              onClick={onClearCustomPrepayments}
              icon="fa-solid fa-eraser"
            >
              Clear edits
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={() => exportScheduleCSV(rows)}
            icon="fa-solid fa-file-csv"
          >
            Export CSV
          </Button>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            {view === 'monthly' ? (
              <tr>
                <th>#</th>
                <th>EMI date</th>
                <th>Opening balance</th>
                <th>Instalment / EMI</th>
                <th>Interest</th>
                <th>Principal</th>
                <th>
                  Prepayment <span className="muted no-print">(edit)</span>
                </th>
                {hasAnyCharges && <th>Bank charges</th>}
                <th>Closing balance</th>
                <th>Cumulative interest</th>
              </tr>
            ) : (
              <tr>
                <th>Year</th>
                <th>Instalments</th>
                <th>Opening balance</th>
                <th>Total EMI</th>
                <th>Interest paid</th>
                <th>Principal paid</th>
                <th>Prepayments</th>
                {hasAnyCharges && <th>Bank charges</th>}
                <th>Closing balance</th>
                <th>Cumulative interest</th>
              </tr>
            )}
          </thead>
          <tbody>
            {view === 'monthly'
              ? filteredMonthlyRows.map((r) => (
                  <tr key={r.index}>
                    <td>{r.index}</td>
                    <td>
                      {r.date}
                      {r.phase === 'Pre-EMI' ? (
                        <span className="phase-pill phase-pre">Pre-EMI</span>
                      ) : preEmiEnabled && r.disbursed > 0 ? (
                        <span className="phase-pill phase-disb">
                          +{compactAmount(r.disbursed, currency)}
                        </span>
                      ) : null}
                    </td>
                    <td>{m(r.opening)}</td>
                    <td>{m(r.emi)}</td>
                    <td>{m(r.interest)}</td>
                    <td>{m(r.principal)}</td>
                    <td>
                      <input
                        aria-label={`Prepayment for instalment ${r.index}`}
                        className={r.isCustom ? 'custom-edited' : undefined}
                        type="number"
                        min="0"
                        step="any"
                        value={r.extra ? round2(r.extra) : ''}
                        placeholder="0"
                        onChange={(e) =>
                          onCustomPrepaymentChange(r.index, e.target.value)
                        }
                      />
                    </td>
                    {hasAnyCharges && <td>{m(r.charges)}</td>}
                    <td>
                      <b>{m(r.closing)}</b>
                    </td>
                    <td>{m(r.cumInt)}</td>
                  </tr>
                ))
              : yearGroups.map((g) => {
                  const isOpen = expandedYears.has(g.year) || Boolean(q);
                  return (
                    <React.Fragment key={g.year}>
                      <tr
                        className="year-row"
                        title="Click to expand months"
                        onClick={() => toggleYear(g.year)}
                      >
                        <td>
                          <span className="year-toggle-icon">
                            <i
                              className={`fa-solid ${
                                isOpen ? 'fa-chevron-down' : 'fa-chevron-right'
                              }`}
                            />
                          </span>
                          {g.year}
                        </td>
                        <td>{g.months.length} mos</td>
                        <td>{m(g.opening)}</td>
                        <td>{m(g.emi)}</td>
                        <td>{m(g.interest)}</td>
                        <td>{m(g.principal)}</td>
                        <td className={g.extra > 0 ? 'positive' : undefined}>
                          {m(g.extra)}
                        </td>
                        {hasAnyCharges && <td>{m(g.charges)}</td>}
                        <td>
                          <b>{m(g.closing)}</b>
                        </td>
                        <td>{m(g.cumInt)}</td>
                      </tr>
                      {isOpen &&
                        g.months.map((mo) => (
                          <tr className="year-detail-row" key={mo.index}>
                            <td>#{mo.index}</td>
                            <td>
                              {mo.date}
                              {mo.phase === 'Pre-EMI' && (
                                <span className="phase-pill phase-pre">
                                  Pre-EMI
                                </span>
                              )}
                            </td>
                            <td>{m(mo.opening)}</td>
                            <td>{m(mo.emi)}</td>
                            <td>{m(mo.interest)}</td>
                            <td>{m(mo.principal)}</td>
                            <td
                              className={mo.extra > 0 ? 'positive' : undefined}
                            >
                              {m(mo.extra)}
                            </td>
                            {hasAnyCharges && <td>{m(mo.charges)}</td>}
                            <td>
                              <b>{m(mo.closing)}</b>
                            </td>
                            <td>{m(mo.cumInt)}</td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
          </tbody>
        </table>
      </div>

      <div className="note">
        Prepayment is optional and can be enabled via the recurring planner or
        overridden independently for any month in Monthly view. It is capped at
        the outstanding principal after that month's regular EMI.
      </div>
    </section>
  );
}
