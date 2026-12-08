import React, { useEffect, useRef } from 'react';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { formatMoney, formatNum } from '../utils/formatters';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Filler,
  Tooltip,
  Legend
);

export function LoanCharts({ result, currency, theme }) {
  const breakdownCanvasRef = useRef(null);
  const balanceCanvasRef = useRef(null);
  const chartsRef = useRef({ breakdown: null, balance: null });

  useEffect(() => {
    if (!result) return;

    const {
      totalScheduledPrincipal: P,
      totalInt: int,
      totalBankCharges: charges,
      saved,
      rows: actualRs,
      baselineRows: baseRs,
    } = result;

    if (chartsRef.current.breakdown) chartsRef.current.breakdown.destroy();
    if (chartsRef.current.balance) chartsRef.current.balance.destroy();

    const isDark = theme === 'dark';
    const gridColor = isDark ? '#283548' : '#edf1f6';
    const tickColor = isDark ? '#94a3b8' : '#64748b';

    if (breakdownCanvasRef.current) {
      chartsRef.current.breakdown = new Chart(breakdownCanvasRef.current, {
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
            tooltip: {
              callbacks: { label: (c) => formatMoney(c.raw, currency) },
            },
          },
          scales: {
            x: {
              ticks: { color: tickColor },
              grid: { display: false },
            },
            y: {
              beginAtZero: true,
              ticks: {
                color: tickColor,
                callback: (v) => formatNum(v, currency),
              },
              grid: { color: gridColor },
            },
          },
        },
      });
    }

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

    if (balanceCanvasRef.current) {
      chartsRef.current.balance = new Chart(balanceCanvasRef.current, {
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
                label: (c) =>
                  `${c.dataset.label}: ${formatMoney(c.raw, currency)}`,
              },
            },
          },
          scales: {
            x: {
              ticks: { color: tickColor, maxTicksLimit: 6, maxRotation: 0 },
              grid: { display: false },
            },
            y: {
              ticks: {
                color: tickColor,
                callback: (v) => formatNum(v, currency),
              },
              grid: { color: gridColor },
            },
          },
        },
      });
    }

    return () => {
      if (chartsRef.current.breakdown) chartsRef.current.breakdown.destroy();
      if (chartsRef.current.balance) chartsRef.current.balance.destroy();
    };
  }, [result, currency, theme]);

  useEffect(() => {
    const handlePrint = () => {
      if (chartsRef.current.breakdown) chartsRef.current.breakdown.resize();
      if (chartsRef.current.balance) chartsRef.current.balance.resize();
    };
    window.addEventListener('beforeprint', handlePrint);
    window.addEventListener('afterprint', handlePrint);
    return () => {
      window.removeEventListener('beforeprint', handlePrint);
      window.removeEventListener('afterprint', handlePrint);
    };
  }, []);

  return (
    <div className="charts">
      <div className="chart-card">
        <h3>Principal vs interest breakdown</h3>
        <div className="chart-wrap">
          <canvas ref={breakdownCanvasRef} />
        </div>
        <div className="legend">
          <span>
            <i className="dot dot-principal" />
            Principal
          </span>
          <span>
            <i className="dot dot-interest" />
            Interest
          </span>
          <span>
            <i className="dot dot-charges" />
            Charges
          </span>
          <span>
            <i className="dot dot-saved" />
            Saved
          </span>
        </div>
      </div>
      <div className="chart-card">
        <h3>Baseline vs prepayment balance</h3>
        <div className="chart-wrap">
          <canvas ref={balanceCanvasRef} />
        </div>
        <div className="legend">
          <span>
            <i className="dot dot-balance" />
            With Prepayments
          </span>
          <span>
            <i className="dot dot-baseline" />
            Original Baseline
          </span>
        </div>
      </div>
    </div>
  );
}
