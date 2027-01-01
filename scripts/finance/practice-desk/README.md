# Practice trading desk

**Pretend money and made-up prices. Not advice. It cannot place a real order.**

You get $1,000 of virtual cash and six invented assets. Three helpers work for you:

- **Market scanner**: is the price above its 20-day average, and rising?
- **News mood**: counts invented good and bad headlines.
- **Risk checker**: fixed rules that say yes or no to every order. It always has the last word.

## What you need

A computer (Windows, Mac or Linux) with Python 3.9 or newer. Nothing else to install, no account, no internet. A phone is not enough.

## Start it

Unzip the folder first.

**Windows**
1. Get Python from https://www.python.org/downloads/ if you don't have it.
2. Open the `practice-desk` folder. Click the address bar at the top, type `cmd`, press Enter.
3. Type `py app.py` and press Enter.

**Mac**
1. Get Python from https://www.python.org/downloads/ if you don't have it.
2. Open the Terminal app. Type `cd ` (with a space), drag the `practice-desk` folder into the window, press Enter.
3. Type `python3 app.py` and press Enter.

**Linux**: open a terminal in the folder and type `python3 app.py`.

Your browser opens the desk. If it doesn't, go to http://127.0.0.1:8316. If that number is taken: `python3 app.py --port 8400`.

## Your first practice

1. Press **Next day** a few times. Read "Research today" and the line above the numbers.
2. Press **Run 250 days**. Compare "Result after costs" with "Buy and hold", and "Worst fall" with "Hold worst fall".
3. Read "Risk checker" to see why orders were refused.
4. Press **Break the data**. Trading must stop that day. After three bad days in a row the desk locks itself.
5. Type a new market number and press **Reset**. Keep going until "Finished trades" is over 30.

| Button | What it does |
|---|---|
| Next day / Run 20 / Run 250 | moves pretend time forward |
| Pause | no trading until you press it again |
| Stop | cancels waiting orders and locks the desk until Reset |
| Break the data | makes a price missing, old or wrong, to test the safety stop |
| Reset | new start with the market number you typed |
| Close app | saves your trades in `my-practice/ledger.json` and ends the program |

## The fixed rules

At most 1% of the money at risk per trade, 20% in one asset, 10% in crypto, 80% invested, 4 positions. No buying on a bad-news day. No buying after a 3% loss in a day. A 10% fall means 21 days of rest. A missing, old or odd price means no trading at all.

Costs are included: a 0.1% fee, up to 0.2% worse price, 15% of orders a day late, 5% not filled.

## Test it

| | Windows | Mac and Linux |
|---|---|---|
| Safety tests | `py -m unittest` | `python3 -m unittest` |
| 20 markets, 500 days each | `py app.py --practice` | `python3 app.py --practice` |

Our run of those 20 markets: the desk made -2.9% on average, buy and hold +14.2%. The desk's worst fall was smaller (13.3% against 23.6%). So these rules lowered the falls and also cost money. The prices are invented, so this proves nothing about real markets.

## Credit

Idea and risk checklists: [AI Trading Desk](https://github.com/blsssdsavip/ai-trading-desk) by savipww, CC BY 4.0. The code here is our own.
