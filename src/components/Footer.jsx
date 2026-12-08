import React from 'react';

export function Footer() {
  return (
    <footer>
      <div className="footer-inner">
        <div className="footer-brand">
          <span className="footer-logo">
            <img
              src="logo.svg"
              alt="Loan Calculator"
              className="footer-logo-img"
              width="22"
              height="22"
            />{' '}
            Loan Calculator
          </span>
          <span className="footer-sep">•</span>
          <span className="footer-tagline">
            EMI, Prepayment &amp; Amortization Planner
          </span>
        </div>
        <div className="footer-credit">
          <span className="credit-pill">
            <i className="fa-solid fa-code" aria-hidden="true" /> Crafted with{' '}
            <i className="fa-solid fa-heart heart" aria-hidden="true" /> by{' '}
            <a
              href="https://piyush-chandak.github.io"
              target="_blank"
              rel="noopener noreferrer"
              className="developer"
            >
              Piyush
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
