# Loan Calculator — EMI, Prepayment & Amortization Planner

An interactive React + Vite web application to calculate monthly loan EMIs, visualize principal vs. interest breakdowns, simulate recurring prepayments, step-up EMIs, Pre-EMI staged disbursements, and export full amortization schedules.

## Features

- **Real-time EMI & Amortization**: Monthly reducing-balance calculation with synchronized numeric inputs and range sliders.
- **Loan Presets & Multi-Currency**: Quick presets for Home, Car, and Personal loans with support for `INR (₹)`, `USD ($)`, `EUR (€)`, and `GBP (£)`.
- **Pre-EMI & Staged Disbursements**: Configure up to 10 disbursement tranches with either Pre-EMI (interest-only) or Full EMI (pro-rata) modes.
- **Recurring Prepayment Planner**: Simulate monthly extra payments, annual bonuses (every 12th month), annual Step-Up EMI percentages, and compare **Reduce Tenure** vs. **Reduce EMI** strategies.
- **Bank & EMI Extra Charges**: Factor in monthly EMI service/insurance charges, one-time processing fees, and prepayment penalties.
- **Interactive Charts**: Principal vs. Interest breakdown bar chart and Baseline vs. Prepayment balance curve powered by Chart.js.
- **Monthly & Yearly Schedule**: Switch between Monthly and expandable Yearly views, search by month/year, override any month's prepayment inline, and export to CSV or Print/PDF.
- **Shareable Links & Dark Mode**: Automatic `localStorage` and URL (`?q=...`) state persistence, plus light/dark theme toggle.
