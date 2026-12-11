# dibs. (working name for SwapCampus)

**Live demo: https://dibs-campus.vercel.app** (open on a phone or a narrow browser window)

**Good things go around.** dibs. is an AI-powered, campus-only network where verified students **swap** things they no longer use and **borrow** everyday essentials for about a dollar from someone a few minutes away.

> Hackathon MVP. Payments, email verification and membership are **simulated** and labelled that way in the app. AI features call Claude when an API key is set. Otherwise the app falls back to labelled, deterministic matching and never presents mock output as AI.

## Why it's different

| Problem | What we do |
|---|---|
| Direct swaps rarely line up: I want your book, but you don't want my lamp | **Swap Circles.** A matching engine finds 3-way loops (Maya → Jordan → Priya → Maya) so everyone gets something they want. Free, always. |
| Searching a group chat for "anyone have an iron?" | **Ask, don't search.** Claude turns "my shirt is wrinkled and I have an interview" into iron *or* garment steamer, ranked, from eligible campus inventory only. |
| Listing is a chore | **Photo → listing in under 30 seconds.** Claude drafts title, category, description and value; the student confirms condition and price. |
| $1 loans get eaten by card fees | **Campus wallet.** Top up once, borrow many times: one card charge instead of one per $1 loan. |
| Trusting strangers | `.edu` verification, public meetup spots only, two-sided handover/return confirmation, ratings after completion, overdue → borrowing paused, $50 item cap. |

## Business model

- Registration, browsing, listing, AI discovery and **swapping are free**.
- Borrowing: lender sets the fee (AI suggests one); non-Plus borrowers pay a **$0.49 platform fee** per completed loan.
- **Dibs Club ($1.99/mo)** waives the platform fee. Lender fees are never waived.
- First completed lend earns **one free month of Dibs Club**. We reward contribution, not listings.
- Pricing rule (transparent, editable): `fee = 2.5% × value × √days`, **$1 minimum**, max 20% of value, rounded up to $0.25.

All prices are working assumptions to validate, not commitments.

## Demo script (≈3 min)

1. **Landing → "Maya Chen"** (demo sign-in; real sign-up accepts `@adelphi.edu` with a simulated code).
2. Home: tap *"I have an interview tomorrow and my shirt is wrinkled"* → Claude returns an **iron** and a **steamer** with reasons. The out-of-cluster travel iron never appears.
3. Swipe right on the iron → see **$1.00 + $0.49 = $1.49** → Send request.
4. Tap *switch to Jordan* → **Accept** → meetup auto-suggested at a public spot both saved → both confirm → both confirm handover (payment simulated from wallet).
5. As Jordan, **Confirm return** → Jordan earns a free month of Plus → both rate.
6. **Swap tab (as Maya):** no direct trade exists, but a **3-way Swap Circle** does: Jordan's econ textbook → Maya, Priya's headphones → Jordan, Maya's lamp → Priya. Propose → switch to Jordan and Priya to join.
7. **"I have something"** → upload a photo → Claude drafts the listing and a fair fee; the $50 cap is enforced.

## Tech

- Static, no-build front end (`index.html`, `styles.css`, `app.js`), mobile-first, state in `localStorage` with seeded demo accounts.
- Vercel serverless functions: `api/search.js` (semantic matching) and `api/listing.js` (photo → listing), using the official `@anthropic-ai/sdk` with `claude-opus-5-5`. The API key stays server-side.
- Guardrails: campus-cluster, availability and value-cap filtering **before** ranking; any item id the model returns that wasn't in the eligible set is dropped; integer cents everywhere; all model output validated and clamped.

### Run / deploy

```bash
# Local UI only (AI calls fall back to labelled keyword matching)
python3 -m http.server 8765
```

Deploy on Vercel (import this repo, no build settings needed), then add the environment variable `ANTHROPIC_API_KEY` to turn on the AI features.

## Roadmap

Real `.edu` code verification, server-side database and authorization, real payments (Stripe Connect with wallet top-ups), push notifications for saved requests, refundable deposits for higher-value items, multi-campus clusters (Hofstra, Molloy, Nassau CC) after verification.
