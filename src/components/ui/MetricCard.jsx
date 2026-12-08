import React from 'react';

/**
 * Reusable KPI Metric display card.
 */
export function MetricCard({ label, value, sub, positive = false, className = '' }) {
  return (
    <div className={['metric', className].filter(Boolean).join(' ')}>
      <div className="label">{label}</div>
      <div className={['value', positive ? 'positive' : ''].filter(Boolean).join(' ')}>
        {value}
      </div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}
