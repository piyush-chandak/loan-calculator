import React, { useState } from 'react';
import { Button } from './ui';

export function Header({ theme, onToggleTheme, onShare }) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    await onShare();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <header>
      <div className="header-inner">
        <div className="brand-wrap">
          <img
            src="logo.svg"
            alt="Loan Calculator Logo"
            className="app-logo"
            width="44"
            height="44"
          />
          <div>
            <h1>Loan Calculator</h1>
            <p>
              Understand every EMI, every rupee of interest, and the impact of
              prepayments.
            </p>
          </div>
        </div>
        <div className="header-actions no-print">
          <Button
            variant="header"
            id="shareBtn"
            title="Copy shareable link"
            onClick={handleShare}
            icon={copied ? 'fa-solid fa-check' : 'fa-solid fa-link'}
          >
            <span>{copied ? 'Copied Link!' : 'Share Link'}</span>
          </Button>
          <Button
            variant="header"
            id="printBtn"
            title="Print or Save as PDF"
            onClick={() => window.print()}
            icon="fa-solid fa-file-pdf"
          >
            <span>Print / PDF</span>
          </Button>
          <Button
            variant="header-icon"
            id="themeToggle"
            aria-label="Toggle dark mode"
            title="Toggle dark mode"
            onClick={onToggleTheme}
            icon={theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon'}
          />
        </div>
      </div>
    </header>
  );
}
