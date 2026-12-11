# dibs.: team brief (where we are right now)

## Links
- **Live app:** https://dibs-campus.vercel.app (best on a phone or a narrow browser window)
- **GitHub (public, for submission):** https://github.com/HarshThakkar978/swapcampus
- **Pitch playbook:** [PITCH.md](PITCH.md) (3-min script, 60-sec video shot list, judge notes, Q&A)
- **Demo script + tech overview:** [README.md](README.md)

## What changed from the original brief
- **Name/brand:** now **dibs.** (Cherry Club palette, Plus Jakarta Sans, Dibby the capybara, "Need it? Call dibs."). "Plus" is now **Dibs Club**.
- **Swap is the headline**, through **Swap Circles**: the app finds 3-way swaps when no direct trade exists (Maya's lamp → Priya, Priya's headphones → Jordan, Jordan's textbook → Maya). This is our originality answer.
- **Pricing fix:** the original formula (2.5% × value × √days) gave about $0.18 for a 2-hour iron, which is less than our own $0.49 fee. We added a **$1 minimum**, hourly durations, and rounding to $0.25. The iron is now $1.00 + $0.49 = $1.49.
- **Campus wallet (simulated):** top up $10 once, so card fees (~30¢ each) don't eat $1 loans. Our fintech angle.

## What's built and working
- Landing + `.edu` sign-up (simulated code) + one-tap demo accounts (Maya, Jordan, Priya, Sam)
- **AI search (live, Claude Opus 5.5):** "interview tomorrow, shirt is wrinkled" → iron + steamer with reasons, ~2 seconds. Only eligible campus-cluster items are sent to the AI, so it can't invent inventory.
- **AI photo → listing (live):** title, category, value, confidence; warns when unsure; $50 cap and prohibited items enforced; fee suggested and editable.
- Swipe deck (with buttons), full **loan flow** (request → accept → auto-suggested public meetup → both confirm → handover → return → rate), **swap flow**, **Swap Circles**, Dibs Club, wallet, first-lend reward, overdue lockout, report issue.
- Payments, verification and membership are **simulated and labelled**. If the AI fails, search falls back to keyword matching, labelled as such.

## How to demo
1. Open the live link → **Me → Reset demo data** (each browser keeps its own data).
2. Tap **Maya** → tap the wrinkled-shirt chip → check the green **"✦ Ranked by Claude"** tag → swipe right on the iron → Send.
3. Use the "switch to Jordan" links in **Exchanges** to play the other side → accept → confirm meetup → handover → return → rate.
4. **Swap tab** as Maya → 3-way circle → Propose → switch to Jordan/Priya to join.
5. **Share something** → photo of a *real* object (calculator, charger) → Claude drafts the listing.

## Judging (TETR New York Hacks)
Theme fit & impact 30% · Execution 30% · Originality 20% · Pitch & Q&A 20%. **3-min pitch (includes up to 60-sec demo video) + 4-min Q&A.**
- **David Shacklette (Skillcraft):** founding PM of the Harvard Skills Lab, launched Fortune's education vertical, Stanford Symbolic Systems. Talk like PMs: one pilot metric, how we'd test "will lenders lend for $1?", evidence vs. assumptions.
- **Amex judge (senior director, name unverified):** membership economics (Dibs Club pays for itself at about 4 loans a month), micro-payments via wallet, risk controls, students as a valuable first-customer segment.

## Setup facts
- Hosting: Vercel project `swapcampus` (auto-deploys on every push to `main`). Login protection is **off**, so the site is public.
- The `ANTHROPIC_API_KEY` is set in Vercel (all environments). **Never commit it or paste it in chat.**
- Credits: about **$0.82**, roughly 40–60 AI calls. **Add $5 before rehearsing a lot.**
- Code: static `index.html` / `styles.css` / `app.js` + Vercel functions `api/search.js`, `api/listing.js`.

## To-do before the pitch
- [ ] Add API credits
- [ ] Record the 60-sec demo video (shot list in PITCH.md)
- [ ] Build the 7-slide deck (outline in PITCH.md, brand colors from the Dibs brand book)
- [ ] Rehearse the 3-min script once with a timer; split Q&A topics between us
