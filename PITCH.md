# dibs.: pitch playbook (TETR New York Hacks)

**Format:** 3-minute pitch, which includes a demo video of up to 60 seconds, then 4 minutes of Q&A.
**Rubric:** Theme fit & impact 30% · Execution 30% · Originality 20% · Pitch & Q&A 20%.

## One-liner
**Need it? Call dibs.** A campus-only network where verified students swap what they don't use and borrow what they need for about a dollar. AI writes the listing, finds the match, and even finds 3-way swaps.

---

## 3-minute script (timed)

**0:00–0:30 · Problem (Theme fit, 30%)**
> "Last week a friend of ours had an interview at 9 a.m. and a wrinkled shirt. She bought a $25 iron she's used once. Two doors down there were three irons sitting in closets. Every student lives this: we buy things we need for a day, we have no storage, and we're broke. Group chats don't scale, and Marketplace is strangers and selling."

**0:30–1:30 · Demo video (60 sec, Execution 30%)**. Shot list below.

**1:30–2:10 · What's new (Originality, 20%)**
> "Two things nobody else does. First, you *ask* instead of search: 'my shirt is wrinkled' finds an iron *or* a steamer. Second, **Swap Circles**. Direct swaps fail because I want your book but you don't want my lamp. Our engine finds 3-way loops, so three students each get what they want, for free. That's our wedge: swaps bring people in, and $1 loans bring them back every week."

**2:10–2:40 · Business + trust**
> "Joining, listing and swapping are free. Loans are about $1, set by the lender with an AI suggestion, plus a 49¢ platform fee. Dibs Club at $1.99 a month removes it. Lenders keep 100%. A campus wallet means one card charge instead of fees eating every dollar. Trust: .edu verification, public meetup spots, both sides confirm handover and return, an overdue loan pauses your borrowing, items are capped at $50, and we don't promise insurance we haven't funded."

**2:40–3:00 · Close**
> "We built all of this today: live, on GitHub, real Claude AI with honest fallbacks. Next: pilot one Adelphi residence hall and measure time-to-match and whether lenders actually lend. Good things go around."

## 60-second demo video shot list (screen-record on a phone-sized window)
1. (0–8s) Landing → tap **Maya**. "Need it? Call dibs."
2. (8–20s) Tap *"interview tomorrow, shirt is wrinkled"* → iron + steamer cards with ✦ reasons → swipe right → **$1.00 + $0.49 = $1.49** → Send.
3. (20–35s) *Switch to Jordan* → Accept → meetup auto-suggested at a public spot → confirm on both sides → handover → **Confirm return** → toast: "earned a free month of Dibs Club".
4. (35–50s) **Swap tab** as Maya → the **3-way Swap Circle** diagram → Propose. (Hold on the diagram for 3 seconds; it's the money shot.)
5. (50–60s) **Share something** → photo of a real object → Claude drafts title, value and fee → Publish.

Before recording: **Me → Reset demo data**, and make sure the AI key is set so the green "✦ Ranked by Claude" tag shows.

---

## Judges

### David Shacklette (Skillcraft)
Public bio ([ASU+GSV](https://www.asugsvsummit.com/speakers/david-shacklette)): founding Product Manager of the **Harvard Skills Lab** (performance-based assessments of durable skills), earlier launched **Fortune's education vertical**, and has a **Stanford MS in Symbolic Systems**. Read: product-and-evidence person, education-native, knows AI.
- Talk like PMs. Name the **one metric** for the pilot (completed exchanges per active user per week) and how you'd test the riskiest assumption (*will lenders lend for $1?*) in week one.
- Show **product decisions and trade-offs**, not features: why AI ranks only pre-filtered inventory, why we label simulations, why a $1 minimum fee.
- Separate **evidence from assumptions**: "prices are hypotheses; here's how we'd validate them." He builds assessments; he'll respect measurement.
- Bonus edtech angle: textbooks and calculators are the highest-need items, and reliable access to them is an equity issue for students.

### Amex judge (senior director, as described to us; we couldn't verify the name)
- Frame Dibs Club as **membership economics**: pays for itself at about 4 loans a month, the same logic as a premium card fee.
- **Micro-payments:** card fees (~30¢ + 2.9%) would eat a $1.49 charge, so we use stored value / wallet top-ups.
- **Risk:** $50 cap, overdue lockout, deposits or authorization holds later for higher-value items.
- **Why they'd care:** students are the most valuable first-relationship segment, and a trusted campus network is a channel to them.

---

## Q&A prep (4 minutes, so keep answers to about 20 seconds)
- **"Why would someone lend for $1?"** Most lenders aren't in it for the dollar. They're clearing clutter through swaps, earning a free Dibs Club month, and building a reputation. We match by same hall or saved meetup spots to keep it a two-minute walk. It's our riskiest assumption, so it's metric #1 in the pilot.
- **"What stops theft?"** Verified .edu identity (they can't vanish), ratings, a borrowing lockout while overdue, the $50 cap, and condition logged at handover. Deposits come later for higher-value items.
- **"How do you make money?"** The 49¢ platform fee and Dibs Club. Early revenue is small on purpose; the asset is a verified, high-frequency student network. Later: campus partnerships and move-in/move-out events.
- **"Why not Marketplace or GroupMe?"** They're unverified, not local enough, built for selling, and they can't do multi-party swaps.
- **"What did you actually build today?"** The full app: AI search, AI photo listing, swipe deck, loan and swap state machines, Swap Circles, wallet and membership simulation, ratings and the overdue lockout. It's deployed, and the GitHub history shows it was built today.
- **"Is the AI real?"** Yes. Claude runs server-side for search and photo listing. If it's down, the app says so and uses keyword matching. We never fake AI.

## Metrics for the pilot
Time to match · request → completed rate · repeat borrows per user per month · lenders per 100 students · circle completion rate · Dibs Club conversion.
