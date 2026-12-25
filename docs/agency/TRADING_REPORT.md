# Paper-trading desk

**Play money. No broker, no real orders. Not financial advice.** Written by `scripts/finance/paper-desk.mjs`.

Prices up to 2026-12-23 (Yahoo Finance chart API, adjusted close). Paper accounts started 2026-12-23 with $1,000 each.

## Paper accounts

| Method | Value | Result | Worst fall | Holding | Ready for real money? |
|---|---|---|---|---|---|
| trend | $1000.00 | 0.00% | 0.00% | cash; next: US shares 10%, Oil and gas companies 10%, Water infrastructure 10% | fails the strict test on past prices; 0 of 126 days recorded; no profit yet; not better than doing nothing |
| momentum | $1000.00 | 0.00% | 0.00% | cash; next: Oil and gas companies 20%, Water infrastructure 20%, Commodity basket 20%, US shares 20% | fails the strict test on past prices; 0 of 126 days recorded; no profit yet; not better than doing nothing |
| calm | $1000.00 | 0.00% | 0.00% | cash; next: US shares 4%, Oil and gas companies 3%, Water infrastructure 4% | fails the strict test on past prices; 0 of 126 days recorded; no profit yet; not better than doing nothing |
| buy and hold (the bar to beat) | $1000.00 | 0.00% | 0.00% | equal parts of everything | comparison only |

## Test on past prices (2018-09-19 to 2026-12-23)

| Method | Per year | Worst fall | Sharpe | Profitable periods | Strict gate |
|---|---|---|---|---|---|
| trend | 9.1% | -19.1% | 0.86 | 6/10 | FAIL (0/10) |
| momentum | 7.2% | -13.3% | 0.67 | 5/10 | FAIL (0/10) |
| calm | 3.1% | -6.2% | 0.87 | 6/10 | FAIL (1/10) |
| buy and hold | 15.7% | -58.2% | 0.58 | 6/10 | FAIL (0/10) |

The strict gate is the one from the 4 December plan: at least 9 of 10 periods must each be profitable, with a profit factor of 1.6 or more and no fall over 3%. Trading costs of 0.2% are included; tax is not. Past results don't predict future ones, and these ten assets were picked knowing they still exist.

## Risk rules

No borrowing, no short selling. At most 20% in one asset, 10% in crypto, 30% in energy. A 10% fall from the top moves the account to cash for 21 trading days.
