import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Header } from './components/Header';
import { LoanSidebar } from './components/LoanSidebar';
import { Dashboard } from './components/Dashboard';
import { RepaymentSchedule } from './components/RepaymentSchedule';
import { KnowledgeHub } from './components/KnowledgeHub';
import { Footer } from './components/Footer';
import { DEFAULT_LOAN_STATE, PRESETS, THEME_KEY } from './utils/constants';
import { calculateLoan, createDefaultTranches } from './utils/loanCalculator';
import { loadInitialState, saveStateToStorageAndURL } from './utils/statePersistence';

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) return saved;
  } catch (_) {}
  if (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

export default function App() {
  const [loanState, setLoanState] = useState(() => loadInitialState());
  const [activePreset, setActivePreset] = useState('home');
  const [theme, setTheme] = useState(() => getInitialTheme());

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
  }, [theme]);

  useEffect(() => {
    saveStateToStorageAndURL(loanState);
  }, [loanState]);

  const result = useMemo(() => calculateLoan(loanState), [loanState]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleShare = useCallback(async () => {
    saveStateToStorageAndURL(loanState);
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch (_) {
      window.prompt('Copy this shareable URL:', window.location.href);
    }
  }, [loanState]);

  const handleChangeField = useCallback((field, value) => {
    setLoanState((prev) => ({
      ...prev,
      [field]: value,
    }));
  }, []);

  const handleSelectPreset = useCallback((presetKey) => {
    const preset = PRESETS[presetKey];
    if (!preset) return;
    setActivePreset(presetKey);
    setLoanState((prev) => ({
      ...prev,
      principal: preset.principal,
      rate: preset.rate,
      years: preset.years,
      tranches: createDefaultTranches(preset.principal, prev.start),
      customPrepayments: {},
    }));
  }, []);

  const handleUpdateTranches = useCallback((tranches) => {
    setLoanState((prev) => ({
      ...prev,
      tranches,
    }));
  }, []);

  const handleCustomPrepaymentChange = useCallback((month, valStr) => {
    const trimmed = String(valStr).trim();
    setLoanState((prev) => {
      const nextCustom = { ...(prev.customPrepayments || {}) };
      if (trimmed === '') {
        delete nextCustom[month];
      } else {
        nextCustom[month] = Math.max(0, Number(trimmed) || 0);
      }
      return {
        ...prev,
        customPrepayments: nextCustom,
      };
    });
  }, []);

  const handleClearCustomPrepayments = useCallback(() => {
    setLoanState((prev) => ({
      ...prev,
      customPrepayments: {},
    }));
  }, []);

  const handleReset = useCallback(() => {
    setActivePreset('home');
    setLoanState({
      ...DEFAULT_LOAN_STATE,
      tranches: createDefaultTranches(
        DEFAULT_LOAN_STATE.principal,
        DEFAULT_LOAN_STATE.start
      ),
    });
  }, []);

  return (
    <>
      <Header
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onShare={handleShare}
      />

      <main>
        <div className="layout">
          <LoanSidebar
            state={loanState}
            activePreset={activePreset}
            onSelectPreset={handleSelectPreset}
            onChangeField={handleChangeField}
            onUpdateTranches={handleUpdateTranches}
            onReset={handleReset}
          />

          <Dashboard
            result={result}
            rate={loanState.rate}
            years={loanState.years}
            currency={loanState.currency}
            theme={theme}
          />
        </div>

        <RepaymentSchedule
          rows={result?.rows || []}
          currency={loanState.currency}
          preEmiEnabled={loanState.enablePreEmi}
          customPrepayments={loanState.customPrepayments}
          onCustomPrepaymentChange={handleCustomPrepaymentChange}
          onClearCustomPrepayments={handleClearCustomPrepayments}
        />

        <KnowledgeHub />
      </main>

      <Footer />
    </>
  );
}
