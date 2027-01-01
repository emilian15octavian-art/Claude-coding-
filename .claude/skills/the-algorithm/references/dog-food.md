# DOG FOOD

Open this when Phase 0 picks DOG FOOD: a funnel, shop, booking page or sign-up URL, or "walk my funnel", "mystery shop my site", "how does this feel to a new customer", "count the clicks", "map the customer journey". If the request names no URL or starting point, ask for it in one question (with a recommended answer, such as the page a new customer lands on first) before walking anything. Eat your own dog food: walk the path a real customer takes, as a stranger would, and write down every click, field, wait and moment of doubt. The customer's entire experience is the product, from the first search to the second purchase, so this function maps all of it and ranks the friction by what it costs the customer.

Handed: a website, booking page, shop, sign-up flow or enquiry path, or the customer steps count from DELETE EVERY STEP.

## Rules

- Never invent friction. Every line in the log is something that happened, with the time it took.
- Pick one customer type per walk, named by what they want.
- Rank by cost to the customer: blocks first, then slows, then annoys.
- Ask the user for numbers you cannot see (drop-off rates, reply times). Label anything you estimate.

## Safety

- Read-only on anything live. Never pay, place an order, submit a form, book, cancel, sign up, post, comment, like, follow or send a message.
- Stop at the last screen before any payment, booking, submission or public action. Note what that screen asks for, then go back.
- Count form fields without filling them. Never type a real name, email, phone number, card number or password.
- Walk a competitor read-only too, and never sign up to anyone's service with made-up details.
- A test with a real enquiry or a real order is done by the user, with their own details, after they say yes. This function never does it.
- If a browser tool is available, use it read-only. If not, ask the user to walk the path and narrate, or to share screenshots, and log from those.
- Never print a key or password or write one into a file.

## Steps

1. Pick the path and the customer. Choose where real customers start (a search result, an ad, a social post, a referral link, a marketplace listing) and one customer type by what they want ("a homeowner with a leaking tap who wants someone today").
   Done when: the start point and the customer type are written down.

2. Start a clock and counters for clicks, fields, pages, waits, emails and decisions.
   Done when: the counters are at zero and the start time is noted.

3. Walk the path as that customer, read-only. At each step log what you tried, what happened, how long it took and what you expected. Note anything you had to guess or look up somewhere else, every dead end and every wait.
   Done when: the walk reaches the last screen before payment, booking or submission, and every step is in the log.

4. Check the follow-up. Use records: for the last 10 enquiries or orders (*default*, change it), the time from the customer's first message to the first reply, and what the reply said. If there are no records, offer the user a real test they run themselves.
   Done when: the follow-up time is known from records, or marked "not measured" with the test the user could run.

5. Walk one competitor the same way, read-only, to the same stopping point.
   Done when: there is one comparison line: clicks, fields and minutes.

6. Ask the people in the chain. Read the support inbox, chat logs or reviews (read-only), and ask the user what the front desk, support or sales staff hear most. Ask what they would change if they ran the business.
   Done when: the top complaints are listed with where each came from.

7. Map the customer's entire experience before and after purchase: find, compare, ask, buy, start, use, get help, buy again or refer, leave. For each stage note the pain, whether it decides if people buy or stay, and any need that repeats next to a one-off sale.
   Done when: every stage has a line, even if it says "no pain found".

8. Rank the friction by cost to the customer and pick one fix first.
   Done when: there is one fix with its evidence, and the rest are ranked below it.

## A short example

An online shop selling coffee gear, as an illustration. To checkout: 14 clicks, 19 fields, an account required before payment. Competitor: 7 clicks, guest checkout. Follow-up: order confirmation email in 2 minutes, but no shipping update for 4 days, and the support inbox shows "where is my order" as the top complaint. One fix first: a guest checkout. Second: a shipping update on dispatch.

## Anti-patterns

| Name | The tell | Do instead |
|---|---|---|
| Insider walk | Logged in as admin, bookmarks to the deep pages | Start where a stranger starts |
| Stopping at "buy" | Nothing logged after payment | Walk onboarding, help and the second purchase |
| Friction from memory | Log lines with no time | Log what happened as it happened |
| The live test | Submitting a form "just to see" | Stop before submit; the user runs real tests |
| A list with no order | Twenty issues, equal weight | Blocks, slows, annoys; one fix first |

## Reply shape

```
## DOG FOOD: <path> · Customer: <type> · <YYYY-MM-DD>
Clicks: <n> · Fields: <n> · Pages: <n> · Minutes: <n> · Waits: <n> · Follow-up: <time or not measured>
Competitor (<name>): clicks <n> · fields <n> · minutes <n>

## THE ONE FIX
<the friction that costs the customer most · the evidence · the change>

## FRICTION LOG
| # | Step | Tried | Happened | Time | Severity (blocks / slows / annoys) |

## HAD TO GUESS OR LOOK UP
<every point where a stranger would get stuck>

## WHAT PEOPLE IN THE CHAIN SAY
<complaint · source>

## THE CUSTOMER'S ENTIRE EXPERIENCE
| Stage | Pain | Decides if they buy or stay? | Repeat need? |

## WHAT WOULD SHARPEN THIS
<the drop-off number or second customer type that would change the ranking>

Next: <one action>
Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
```

- **Next:** DELETE EVERY STEP to cut the steps the walk found; ACCELERATE CYCLE TIME when the pain is waiting (slow replies, slow delivery); WEEKLY CADENCE to track the top fix; RADICAL RETHINK when a repeat need sits next to a one-off sale.
- **Status:** `DONE_WITH_CONCERNS` when follow-up was not measured or the walk came from screenshots; `BLOCKED` when the path needs a login or payment to see anything; `NEEDS_CONTEXT` when no start point is given.
