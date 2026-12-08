import React from 'react';

export function KnowledgeHub() {
  return (
    <section className="knowledge-hub no-print" aria-labelledby="guideHeading">
      <div className="knowledge-header">
        <div>
          <span className="knowledge-eyebrow">
            <i className="fa-solid fa-book-open" aria-hidden="true" /> Financial
            Guide &amp; FAQ
          </span>
          <h2 id="guideHeading">
            How Loan EMI, Amortization &amp; Prepayments Work
          </h2>
        </div>
      </div>

      <div className="knowledge-grid">
        <article className="knowledge-card">
          <h3>
            <i
              className="fa-solid fa-square-root-variable"
              aria-hidden="true"
            />{' '}
            The Reducing-Balance EMI Formula
          </h3>
          <p>
            Banks calculate your Equated Monthly Instalment (EMI) on a monthly
            reducing-balance basis using the standard amortization formula:
          </p>
          <div className="formula-box">
            <code>
              EMI = [P × r × (1 + r)<sup>n</sup>] ÷ [(1 + r)<sup>n</sup> − 1]
            </code>
          </div>
          <ul className="key-list">
            <li>
              <strong>P (Principal):</strong> Initial loan amount borrowed.
            </li>
            <li>
              <strong>r (Monthly Interest Rate):</strong> Annual interest rate
              divided by <code>12 × 100</code> (e.g., 8.5% p.a. ={' '}
              <code>0.007083</code>/mo).
            </li>
            <li>
              <strong>n (Tenure in Months):</strong> Loan tenure in years
              multiplied by <code>12</code>.
            </li>
          </ul>
        </article>

        <article className="knowledge-card">
          <h3>
            <i className="fa-solid fa-scale-balanced" aria-hidden="true" />{' '}
            Reduce Tenure vs. Reduce EMI
          </h3>
          <p>
            When you make a part-prepayment, lenders typically offer two
            re-amortization choices:
          </p>
          <table className="comparison-table">
            <thead>
              <tr>
                <th>Strategy</th>
                <th>Monthly Cash Flow</th>
                <th>Total Interest Saved</th>
                <th>Best For</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>Reduce Tenure</strong> (Keep EMI same)
                </td>
                <td>Unchanged</td>
                <td className="positive">Maximum Savings</td>
                <td>Becoming debt-free years earlier</td>
              </tr>
              <tr>
                <td>
                  <strong>Reduce EMI</strong> (Keep tenure same)
                </td>
                <td>Lower future EMIs</td>
                <td>Moderate Savings</td>
                <td>Freeing up monthly budget</td>
              </tr>
            </tbody>
          </table>
        </article>
      </div>

      <div className="faq-list">
        <h3>
          <i className="fa-regular fa-circle-question" aria-hidden="true" />{' '}
          Frequently Asked Questions
        </h3>
        <div className="faq-grid">
          <details className="faq-item" open>
            <summary>
              Why is the interest portion of my EMI so high in the early years?
            </summary>
            <p>
              Because interest is charged on your outstanding principal balance
              every month (<code>Opening Balance × Monthly Rate</code>). In the
              first few years of a 15–20 year loan, the balance is near its
              peak, so a large share of your EMI goes toward interest. As
              principal reduces, the interest share drops and principal
              repayment accelerates.
            </p>
          </details>

          <details className="faq-item" open>
            <summary>
              How much can a 5% annual Step-Up EMI save on a 20-year home loan?
            </summary>
            <p>
              Increasing your monthly EMI by just{' '}
              <strong>5% each year</strong> in line with salary growth on an
              8.5%, 20-year home loan typically closes the loan in{' '}
              <strong>~12.5 years instead of 20</strong>, cutting total interest
              outflow by roughly <strong>38% to 42%</strong>.
            </p>
          </details>

          <details className="faq-item">
            <summary>
              Does paying one extra EMI every year make a big difference?
            </summary>
            <p>
              Yes. Paying just one extra EMI as an annual bonus every 12th month
              on a 20-year loan at 8.5% shaves off more than{' '}
              <strong>3.5 years (42+ months)</strong> from your repayment
              schedule and saves nearly 20% of total interest.
            </p>
          </details>

          <details className="faq-item">
            <summary>
              Can I combine recurring prepayments with one-off lump sums?
            </summary>
            <p>
              Yes. Turn on the <strong>Recurring Prepayment Planner</strong> in
              the sidebar to set automatic monthly or annual extra payments, and
              then click into any specific month in the{' '}
              <strong>Repayment schedule</strong> table to override that month
              with a custom lump-sum prepayment.
            </p>
          </details>
        </div>
      </div>
    </section>
  );
}
