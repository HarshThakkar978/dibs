# SwapCampus: pitch notes

## One-liner
**Your campus is your inventory.** Students swap what they don't use and borrow what they need for about $1, from a verified student a few minutes away. AI does the listing, matching and coordinating.

## The wedge: Swap Circles
Swapping has always failed on one problem: *I want your thing, but you don't want mine.* Our engine finds **3-way loops** across a campus (Maya's lamp → Priya, Priya's headphones → Jordan, Jordan's textbook → Maya). Three people, zero money, everyone wins. Facebook Marketplace and GroupMe can't do this because they don't know what people *want*. We do.

Borrowing ($1 loans) is the everyday habit that keeps students opening the app. Swapping is the reason they tell friends.

## Deck outline (7 slides)
1. **Problem.** Students buy things they need for a day (an iron, a calculator, a charger) while the dorm next door has three idle ones. Group chats don't scale and you can't trust a stranger on Marketplace.
2. **Solution.** Campus-only, `.edu`-verified. *Ask* ("my shirt is wrinkled, interview tomorrow") → swipe → meet at a public spot.
3. **Differentiator: Swap Circles.** Show the 3-way diagram.
4. **Live demo.** See the README demo script.
5. **Business model.** Free to join, list and swap. $0.49 platform fee per loan, or Plus at $1.99/mo with no platform fees. Lenders keep 100% of their fee. Campus wallet top-ups cut card fees on $1 transactions. First lend earns a free month of Plus.
6. **Trust & safety.** Verified students, public meetup spots, two-sided handover/return, ratings, overdue → borrowing paused, $50 item cap, no protection promises until we've validated them.
7. **Go-to-market.** Adelphi first → the Garden City cluster (Hofstra, Molloy, Nassau CC) → move-in/move-out weeks as launch moments. Ask: pilot with one residence hall.

## Tailoring to the judges
*(Public info about the judges was thin. Confirm names and roles before relying on these.)*

**Payments / fintech judge (senior director at Amex, as described to us)**
- Lead with **membership economics**: Plus is a membership that waives fees, like a card annual fee that pays for itself. Breakeven is about 4 loans a month.
- Show you understand **micro-payment costs**: card fees (~30¢ + 2.9%) would eat a $1.49 charge, so we use a **stored-value campus wallet** (top up $10 once). It's simulated in the MVP.
- **Trust and risk**: $50 cap now, refundable deposits or card holds for higher-value items later, and we don't promise insurance before it's funded and legal.
- **Customer acquisition angle**: students are the hardest, most valuable first-relationship segment. A trusted campus marketplace is a channel to them.

**Skills / learning judge (Skillcraft)**
- Emphasize **AI that removes real effort**, not a chatbot bolted on: photo → listing, plain-language needs → matches, Swap Circles.
- Show **engineering judgment**: eligibility filtering happens *before* AI ranking; model output is validated so the AI can't invent inventory; every simulated piece is labelled; a deterministic fallback keeps the demo alive.
- Shipped in a few hours by two people. Show the repo, README and clean structure.

## Likely questions and answers
- **"Why would a lender walk across campus for $1?"** Most lenders aren't in it for the dollar. They're clearing clutter (swaps), earning free Plus, and building a reputation. We match within the same hall or nearby spots first. We'll measure lender response time from week one.
- **"What if something isn't returned?"** Verified identity, ratings, borrowing paused while a loan is overdue, $50 cap, condition logged at handover. Deposits come later for higher-value items.
- **"How do you make money?"** Platform fees on loans plus Plus memberships. Honestly, early revenue is small. The asset is a verified, high-frequency student network. Next we'd validate willingness to pay and repeat usage.
- **"Why not Facebook Marketplace?"** It's not verified, it's not local enough, it's built for selling, and it can't do multi-party swaps.

## Metrics we'd track
Time to match · request → completed rate · repeat borrow rate · active lenders per 100 students · circle completion rate · Plus conversion.
