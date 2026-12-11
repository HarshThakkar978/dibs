/* dibs. MVP: a single-file, no-build web app.
 * All data lives in localStorage (seeded demo accounts). Payments, email verification
 * and membership are SIMULATED and labelled as such in the UI.
 * AI (search + photo-to-listing) runs server-side in /api/*.js via Claude; if the AI
 * endpoint is unavailable the app uses a clearly labelled deterministic fallback.
 */
(() => {
  "use strict";

  // ---------- Constants ----------
  const STORE_KEY = "dibs.v1";
  const PLATFORM_FEE = 49;           // cents per paid loan for non-Plus borrowers
  const PLUS_PRICE = 199;            // cents / month
  const VALUE_CAP = 5000;            // $50 item value cap in MVP
  const MIN_FEE = 100;               // $1 minimum loan fee (fixes sub-day pricing)
  const CAMPUSES = {
    adelphi: { id: "adelphi", name: "Adelphi University", short: "Adelphi", domain: "adelphi.edu", cluster: "garden-city",
      meetups: ["Ruth S. Harley University Center lobby", "Swirbul Library entrance", "Nexus Building atrium"] },
    // Illustrative second campus in the same cluster (NOT verified data):
    neighbor: { id: "neighbor", name: "Nearby Campus (illustrative)", short: "Nearby (demo)", domain: "example.edu", cluster: "garden-city",
      meetups: ["Student center lobby"] },
    // Out-of-cluster campus: its items must NEVER appear in search.
    distant: { id: "distant", name: "Distant University", short: "Distant", domain: "distant.edu", cluster: "elsewhere", meetups: ["Main gate"] },
  };
  const CATEGORIES = ["Dorm essentials", "Textbooks", "Electronics", "Other"];
  const PROHIBITED = /(weapon|gun|knife|alcohol|vape|drug|prescription|medicine|candle|hot ?plate|space heater|firework|lighter)/i;

  const COLORS = ["#A51E3A", "#6b7a2e", "#39252B", "#c2566b", "#8a5a44", "#4d7c0f"];

  function seed() {
    const users = [
      { id: "u1", name: "Maya Chen", initials: "MC", campus: "adelphi", verified: true, plus: false, rewardUsed: false, restricted: false,
        wants: ["economics textbook"], spots: [0, 1], wallet: 1000, color: COLORS[0] },
      { id: "u2", name: "Jordan Reyes", initials: "JR", campus: "adelphi", verified: true, plus: false, rewardUsed: false, restricted: false,
        wants: ["headphones"], spots: [0, 2], wallet: 0, color: COLORS[1] },
      { id: "u3", name: "Priya Shah", initials: "PS", campus: "adelphi", verified: true, plus: true, rewardUsed: true, restricted: false,
        wants: ["desk lamp"], spots: [1, 2], wallet: 500, color: COLORS[2] },
      { id: "u4", name: "Sam Okafor", initials: "SO", campus: "neighbor", verified: true, plus: false, rewardUsed: false, restricted: false,
        wants: ["kettle"], spots: [0], wallet: 0, color: COLORS[3] },
      { id: "u5", name: "Alex Kim", initials: "AK", campus: "distant", verified: true, plus: false, rewardUsed: false, restricted: false,
        wants: [], spots: [0], wallet: 0, color: COLORS[4] },
    ];
    const item = (id, owner, emoji, title, category, description, value, mode, fee, hours, extra = {}) =>
      ({ id, owner, emoji, photo: null, title, category, description, condition: "Good", value, mode, fee, hours, status: "available", aiListed: false, ...extra });
    const items = [
      item("i1", "u2", "🧺", "Steam iron", "Dorm essentials", "Compact steam iron, works great on shirts and dresses.", 2500, "borrow", 100, 2, { tags: ["wrinkled", "shirt", "clothes", "press"] }),
      item("i2", "u3", "🔌", "USB-C 65W laptop charger", "Electronics", "Fits most USB-C laptops (MacBook, Dell, Lenovo).", 3000, "borrow", 100, 4, { tags: ["laptop", "battery", "power"] }),
      item("i3", "u4", "🧮", "TI-30XS scientific calculator", "Electronics", "Allowed on most exams. Fresh batteries.", 2000, "borrow", 150, 24, { tags: ["exam", "math", "stats"] }),
      item("i4", "u2", "🫖", "Electric kettle", "Dorm essentials", "1L kettle. Check your hall rules before using.", 3000, "borrow", 200, 72, { tags: ["tea", "coffee", "noodles", "hot water"] }),
      item("i5", "u2", "📘", "Principles of Economics (Mankiw)", "Textbooks", "8th edition, light highlighting.", 4500, "swap", 0, 0, { tags: ["econ", "economics", "textbook", "book"] }),
      item("i6", "u1", "💡", "LED desk lamp", "Dorm essentials", "Adjustable arm, three brightness levels.", 2500, "swap", 0, 0, { tags: ["lamp", "light", "desk", "study"] }),
      item("i7", "u3", "🎧", "Over-ear headphones", "Electronics", "Wired, padded, great for the library.", 4000, "swap", 0, 0, { tags: ["headphones", "music", "audio"] }),
      item("i8", "u4", "♨️", "Garment steamer", "Dorm essentials", "Handheld steamer, heats in 30 seconds.", 3500, "borrow", 100, 2, { tags: ["wrinkled", "shirt", "clothes", "steam"] }),
      item("i9", "u1", "🔋", "10,000mAh power bank", "Electronics", "Charges a phone ~2x.", 2500, "borrow", 100, 6, { tags: ["phone", "battery", "charge"] }),
      // Out-of-cluster: must never surface.
      item("i10", "u5", "🧺", "Travel iron", "Dorm essentials", "Mini travel iron.", 2000, "borrow", 100, 2, { tags: ["wrinkled", "shirt"] }),
    ];
    return { users, items, exchanges: [], ratings: [], needs: [], me: null, seq: 100 };
  }

  let S = load();
  function load() {
    try { const raw = localStorage.getItem(STORE_KEY); if (raw) return JSON.parse(raw); } catch (_) {}
    return seed();
  }
  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }
  function uid(p) { S.seq += 1; return p + S.seq; }

  // ---------- Helpers ----------
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (c) => "$" + (c / 100).toFixed(2);
  const user = (id) => S.users.find((u) => u.id === id);
  const itemById = (id) => S.items.find((i) => i.id === id);
  const me = () => user(S.me);
  const clusterOf = (u) => CAMPUSES[u.campus].cluster;
  function durationLabel(h) {
    if (!h) return "";
    if (h < 24) return h + (h === 1 ? " hour" : " hours");
    const d = Math.round(h / 24); return d + (d === 1 ? " day" : " days");
  }
  function avatar(u, size = 34) {
    return `<div class="avatar" style="background:${u.color};width:${size}px;height:${size}px">${esc(u.initials)}</div>`;
  }
  function imgStyle(it) { return it.photo ? `style="background-image:url('${it.photo}')"` : ""; }
  function imgInner(it) { return it.photo ? "" : esc(it.emoji || "📦"); }
  function ratingOf(uid_) {
    const rs = S.ratings.filter((r) => r.recipient === uid_);
    if (!rs.length) return null;
    return (rs.reduce((a, r) => a + r.score, 0) / rs.length).toFixed(1);
  }
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // Transparent pricing rule: 2.5% of value x sqrt(days), $1 minimum, 20% of value cap, rounded up to $0.25.
  function suggestFee(valueCents, hours) {
    const days = Math.max(hours, 1) / 24;
    let fee = 0.025 * valueCents * Math.sqrt(days);
    fee = Math.max(MIN_FEE, fee);
    fee = Math.min(fee, Math.max(MIN_FEE, 0.2 * valueCents));
    return Math.ceil(fee / 25) * 25;
  }
  function platformFeeFor(u) { return u.plus ? 0 : PLATFORM_FEE; }

  // Eligibility: available, not mine, same campus cluster, under value cap.
  function eligibleItems(forUser) {
    return S.items.filter((it) => {
      const owner = user(it.owner);
      return it.status === "available" && it.owner !== forUser.id && clusterOf(owner) === clusterOf(forUser) && it.value <= VALUE_CAP;
    });
  }

  // ---------- Deterministic fallback search (labelled) ----------
  const SYNONYMS = {
    wrinkled: ["iron", "steamer", "wrinkled"], wrinkly: ["iron", "steamer", "wrinkled"], interview: ["iron", "steamer"], shirt: ["iron", "steamer"],
    charge: ["charger", "power", "battery"], laptop: ["charger", "laptop"], phone: ["power bank", "phone"], dead: ["charger", "power bank"],
    exam: ["calculator"], math: ["calculator"], tea: ["kettle"], coffee: ["kettle"], noodles: ["kettle"], econ: ["economics"],
    study: ["lamp", "headphones"], music: ["headphones"], dark: ["lamp"],
  };
  function localSearch(query, pool) {
    const words = query.toLowerCase().match(/[a-z]+/g) || [];
    const terms = new Set();
    words.forEach((w) => { if (w.length > 2) terms.add(w); (SYNONYMS[w] || []).forEach((s) => terms.add(s)); });
    const scored = pool.map((it) => {
      const hay = (it.title + " " + it.category + " " + it.description + " " + (it.tags || []).join(" ")).toLowerCase();
      let score = 0; terms.forEach((t) => { if (hay.includes(t)) score += t.length > 4 ? 2 : 1; });
      return { it, score };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
    return scored.slice(0, 5).map((x) => ({ id: x.it.id, reason: "Keyword match" }));
  }

  async function search(query) {
    const pool = eligibleItems(me());
    const payload = pool.map((it) => ({ id: it.id, title: it.title, category: it.category, description: it.description, mode: it.mode, tags: it.tags || [] }));
    try {
      const r = await fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, items: payload }) });
      if (!r.ok) throw new Error("ai unavailable");
      const data = await r.json();
      const valid = new Set(pool.map((i) => i.id));
      const matches = (data.matches || []).filter((m) => valid.has(m.id)); // never invent inventory
      return { source: "ai", interpretation: data.interpretation || "", matches };
    } catch (_) {
      return { source: "fallback", interpretation: "", matches: localSearch(query, pool) };
    }
  }

  // ---------- Swap Circles (the differentiator) ----------
  // Graph: X -> Y when X wants a swap item owned by Y. Find 2-cycles (direct swap) and 3-cycles (circle).
  function wantMatches(want, it) {
    const hay = (it.title + " " + it.category + " " + (it.tags || []).join(" ")).toLowerCase();
    const tokens = want.toLowerCase().match(/[a-z]+/g) || [];
    const strong = tokens.filter((t) => t.length > 3);
    return strong.length > 0 && strong.every((t) => hay.includes(t) || hay.includes(t.replace(/s$/, "")));
  }
  function swapItemsOf(uId) { return S.items.filter((i) => i.owner === uId && i.mode === "swap" && i.status === "available"); }
  function wantedFrom(x, y) {
    // items of y that x wants
    const ux = user(x);
    return swapItemsOf(y).filter((it) => ux.wants.some((w) => wantMatches(w, it)));
  }
  function findCircles(meId) {
    const u = user(meId);
    const peers = S.users.filter((p) => p.id !== meId && clusterOf(p) === clusterOf(u));
    const out = [];
    for (const y of peers) {
      const iWant = wantedFrom(meId, y.id)[0];
      if (!iWant) continue;
      const theyWant = wantedFrom(y.id, meId)[0];
      if (theyWant) out.push({ kind: "direct", legs: [{ from: y.id, to: meId, item: iWant.id }, { from: meId, to: y.id, item: theyWant.id }] });
      for (const z of peers) {
        if (z.id === y.id) continue;
        const yGetsFromZ = wantedFrom(y.id, z.id)[0];
        const zGetsFromMe = wantedFrom(z.id, meId)[0];
        if (yGetsFromZ && zGetsFromMe) out.push({ kind: "circle", legs: [
          { from: y.id, to: meId, item: iWant.id }, { from: z.id, to: y.id, item: yGetsFromZ.id }, { from: meId, to: z.id, item: zGetsFromMe.id } ] });
      }
    }
    return out;
  }

  // ---------- Meetup suggestion (deterministic) ----------
  function suggestMeetup(a, b) {
    const ua = user(a), ub = user(b);
    const campus = CAMPUSES[ua.campus];
    const shared = ua.spots.filter((s) => ub.spots.includes(s));
    const idx = shared.length ? shared[0] : ua.spots[0];
    const place = campus.meetups[idx] || campus.meetups[0];
    const t = new Date(Date.now() + 60 * 60 * 1000); // ~1h from now, rounded to :00 / :30
    t.setMinutes(t.getMinutes() < 30 ? 30 : 60, 0, 0);
    return { place, time: t.toISOString(), why: shared.length ? "A public spot you both saved" : "Public campus spot near the owner" };
  }
  const fmtTime = (iso) => new Date(iso).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });

  // ---------- Exchange state machine ----------
  const LOAN_STEPS = ["pending", "accepted", "confirmed", "active", "returned", "completed"];
  const SWAP_STEPS = ["pending", "accepted", "confirmed", "completed"];
  const LABEL = { pending: "Requested", accepted: "Meetup proposed", confirmed: "Meetup confirmed", active: "On loan", returned: "Returned", completed: "Completed",
    declined: "Declined", cancelled: "Cancelled", overdue: "Overdue" };

  function participants(ex) { return ex.type === "circle" ? ex.legs.map((l) => l.from) : [ex.requester, ex.owner]; }

  function createLoan(itemId, hours) {
    const it = itemById(itemId), b = me();
    const fee = it.fee && hours === it.hours ? it.fee : suggestFee(it.value, hours);
    const ex = { id: uid("x"), type: "loan", item: itemId, requester: b.id, owner: it.owner, hours, fee, platformFee: platformFeeFor(b),
      status: "pending", confirms: {}, createdAt: Date.now(), log: [["Requested", Date.now()]] };
    S.exchanges.unshift(ex); save(); return ex;
  }
  function createSwap(itemId, offeredId) {
    const it = itemById(itemId);
    const ex = { id: uid("x"), type: "swap", item: itemId, offered: offeredId, requester: S.me, owner: it.owner, status: "pending", confirms: {}, createdAt: Date.now(), log: [["Swap offered", Date.now()]] };
    S.exchanges.unshift(ex); save(); return ex;
  }
  function createCircle(c) {
    const ex = { id: uid("x"), type: c.kind === "direct" ? "swap" : "circle", legs: c.legs, status: "pending", accepts: { [S.me]: true }, confirms: {}, createdAt: Date.now(), log: [["Circle proposed by AI", Date.now()]] };
    if (ex.type === "swap") { // direct 2-way: map onto a normal swap
      const getLeg = c.legs.find((l) => l.to === S.me), giveLeg = c.legs.find((l) => l.from === S.me);
      Object.assign(ex, { item: getLeg.item, offered: giveLeg.item, requester: S.me, owner: getLeg.from });
      delete ex.legs; delete ex.accepts;
    }
    S.exchanges.unshift(ex); save(); return ex;
  }

  function act(exId, action) {
    const ex = S.exchanges.find((e) => e.id === exId); if (!ex) return;
    const u = me();
    const log = (m) => ex.log.push([m, Date.now()]);
    const reserve = (ids, status) => ids.forEach((id) => { const it = itemById(id); if (it) it.status = status; });
    const itemsOf = (e) => e.type === "circle" ? e.legs.map((l) => l.item) : [e.item, e.offered].filter(Boolean);

    switch (action) {
      case "accept":
        if (ex.type === "circle") {
          ex.accepts[u.id] = true; log(u.name + " joined the circle");
          if (participants(ex).every((p) => ex.accepts[p])) { ex.status = "accepted"; ex.meetup = suggestMeetup(ex.legs[0].from, ex.legs[1].from); reserve(itemsOf(ex), "reserved"); log("Everyone's in. Meetup proposed"); }
        } else {
          ex.status = "accepted"; ex.meetup = suggestMeetup(ex.requester, ex.owner); reserve(itemsOf(ex), "reserved"); log("Accepted. Meetup proposed");
          // Reserve item & decline competing pending requests for the same item (no double booking).
          S.exchanges.forEach((o) => { if (o !== ex && o.status === "pending" && o.item === ex.item) { o.status = "declined"; o.log.push(["Item reserved by another request", Date.now()]); } });
        }
        break;
      case "decline": ex.status = "declined"; log("Declined by " + u.name); break;
      case "cancel": ex.status = "cancelled"; reserve(itemsOf(ex), "available"); log("Cancelled by " + u.name); break;
      case "confirmMeetup":
        ex.confirms["m_" + u.id] = true; log(u.name + " confirmed meetup");
        if (participants(ex).every((p) => ex.confirms["m_" + p])) { ex.status = "confirmed"; log("Meetup confirmed by everyone"); }
        break;
      case "handover":
        ex.confirms["h_" + u.id] = true; log(u.name + (ex.type === "loan" ? " confirmed handover (condition: Good)" : " inspected & confirmed"));
        if (participants(ex).every((p) => ex.confirms["h_" + p])) {
          if (ex.type === "loan") {
            ex.status = "active"; ex.dueAt = Date.now() + ex.hours * 3600 * 1000;
            const b = user(ex.requester); const total = ex.fee + ex.platformFee;
            b.wallet -= total; user(ex.owner).wallet += ex.fee; ex.paid = true;
            log(`Payment simulated: ${money(total)} from wallet, ${money(ex.fee)} to lender`);
          } else {
            ex.status = "completed"; reserve(itemsOf(ex), "swapped"); log("Swap complete. Listings retired");
          }
        }
        break;
      case "overdue": ex.overdue = true; user(ex.requester).restricted = true; log("Return deadline passed. The borrower cannot borrow again until this item is returned"); break;
      case "return":
        ex.status = "completed"; ex.overdue = false; reserve([ex.item], "available");
        const b = user(ex.requester);
        b.restricted = S.exchanges.some((o) => o.id !== ex.id && o.requester === b.id && o.overdue && o.status === "active");
        log("Good things come back. Return confirmed by owner (condition: Good)");
        const owner = user(ex.owner);
        if (!owner.rewardUsed) { owner.rewardUsed = true; owner.plus = true; owner.plusFree = true; log(owner.name + " earned a free month of Dibs Club for their first lend 🍒"); toast(owner.name + " earned 1 free month of Dibs Club"); }
        break;
      case "report": ex.disputed = true; log("Issue reported by " + u.name + ". Support will follow up (AI does not adjudicate)"); break;
    }
    save(); render();
  }

  // ---------- Router / render ----------
  let tab = "home";
  let deck = { items: [], idx: 0, title: "", source: "", interpretation: "" };
  let searching = false;

  function render() {
    const app = $("#app");
    if (!S.me) { app.innerHTML = landing(); return; }
    const u = me();
    const pendingForMe = S.exchanges.filter((e) => needsMyAction(e)).length;
    app.innerHTML = `
      <div class="top">
        <div><img class="logo" src="assets/logo-peek.png" alt="dibs." /><div class="campus-pill">📍 ${esc(CAMPUSES[u.campus].short)} · Garden City cluster</div></div>
        <div class="who">
          <select class="switcher" data-change="switchUser" aria-label="Switch demo user">
            ${S.users.filter((x) => x.campus !== "distant").map((x) => `<option value="${x.id}" ${x.id === u.id ? "selected" : ""}>${esc(x.name.split(" ")[0])}${x.plus ? " 🍒" : ""}</option>`).join("")}
          </select>
          ${avatar(u)}
        </div>
      </div>
      ${u.restricted ? `<div class="banner warn">⏰ You have an overdue loan. New borrowing is paused until it's returned. Returns and reports still work.</div>` : ""}
      <main class="page page-${tab}">${({ home: homeView, discover: discoverView, swap: swapView, exchanges: exchangesView, me: meView }[tab])()}</main>
      <nav class="tabs"><div class="inner">
        ${tabBtn("home", "⌂", "Home")}${tabBtn("discover", "◎", "Discover")}${tabBtn("swap", "⇄", "Swap")}
        ${tabBtn("exchanges", "☰", "Exchanges", pendingForMe)}${tabBtn("me", "☺", "Me")}
      </div></nav>`;
    bindDeck();
  }
  function tabBtn(id, icon, label, badge) {
    return `<button class="${tab === id ? "on" : ""}" data-action="tab" data-id="${id}"><b>${icon}</b>${label}${badge ? `<span class="dot">${badge}</span>` : ""}</button>`;
  }
  function needsMyAction(e) {
    if (["declined", "cancelled", "completed"].includes(e.status)) return false;
    if (e.type === "circle") return e.status === "pending" ? participants(e).includes(S.me) && !e.accepts[S.me] : participants(e).includes(S.me) && actionNeeded(e, S.me);
    if (e.status === "pending") return e.owner === S.me;
    return participants(e).includes(S.me) && actionNeeded(e, S.me);
  }
  function actionNeeded(e, uId) {
    if (e.status === "accepted") return !e.confirms["m_" + uId];
    if (e.status === "confirmed") return !e.confirms["h_" + uId];
    if (e.status === "active") return e.owner === uId;
    return false;
  }

  function landing() {
    return `<div class="landing">
      <div class="top"><img class="logo" src="assets/logo-peek.png" alt="dibs." /><span class="campus-pill">Campus-only · Verified students</span></div>
      <div class="landing-grid"><div class="lg-a">
      <div class="hero-head"><h1>Good things go around.</h1><img class="mascot" src="assets/dibby.jpg" alt="Dibby the capybara, the dibs. mascot" /></div>
      <p class="pitch">Swap what you don't use. Borrow what you need for about a dollar, from a verified student a few minutes away. Need it? Call dibs.</p>
      <div class="benefits">
        <div class="benefit"><b>⇄</b><div><h3>Swap Circles</h3><div class="small muted">AI finds 3-way swaps when a straight trade doesn't exist. Swapping is always free.</div></div></div>
        <div class="benefit"><b>✦</b><div><h3>Ask, don't search</h3><div class="small muted">"My shirt is wrinkled and I have an interview" finds an iron or steamer nearby.</div></div></div>
        <div class="benefit"><b>✓</b><div><h3>Trust built in</h3><div class="small muted">.edu-verified, public meetup spots, ratings, return tracking. Items capped at $50.</div></div></div>
        <div class="benefit"><b>$</b><div><h3>Honest pricing</h3><div class="small muted">Borrow from $1 + $0.49 platform fee. Dibs Club ($1.99/mo) waives it. No listing required to join.</div></div></div>
      </div>
      </div><div class="lg-b">
      <h2>Join your campus</h2>
      <label class="field"><span>Campus</span><select id="j-campus"><option value="adelphi">Adelphi University · Garden City</option></select></label>
      <label class="field"><span>Student email</span><input id="j-email" type="email" placeholder="you@adelphi.edu" autocomplete="off" /></label>
      <button class="btn accent block" data-action="sendCode">Send verification code</button>
      <p class="tiny muted">Demo: verification is simulated. In production we send a one-time code to the campus email domain.</p>
      <h2>Or jump into the demo</h2>
      <div class="list">
        ${S.users.filter((u) => u.campus !== "distant").map((u) => `<button class="item-row" style="text-align:left" data-action="signin" data-id="${u.id}">${avatar(u, 44)}<div><h3>${esc(u.name)} ${u.plus ? "🍒" : ""}</h3><div class="small muted">${esc(CAMPUSES[u.campus].name)} · verified ✓</div></div></button>`).join("")}
      </div>
      </div></div>
    </div>`;
  }

  function homeView() {
    const u = me();
    return `<div class="home-grid"><div class="col-a">
      <div class="hero-head"><h1>Need it?<br/>Call dibs.</h1><img class="mascot sm" src="assets/dibby-search.jpg" alt="" /></div>
      <form class="need-box" data-submit="search">
        <input id="need" placeholder="What do you need?" value="${esc(deck.title)}" autocomplete="off" />
        <button class="btn accent" ${searching ? "disabled" : ""}>${searching ? '<span class="spinner"></span>' : "Find"}</button>
      </form>
      <div class="chips">
        ${["I have an interview tomorrow and my shirt is wrinkled", "laptop dying before my 2pm class", "need a calculator for my stats exam"].map((q) => `<button class="chip" data-action="quick" data-q="${esc(q)}">${esc(q)}</button>`).join("")}
      </div>
      </div>
      <div class="col-b">${deck.items.length || deck.searched ? resultsBlock() : `<div class="desk-empty"><img src="assets/dibby.jpg" alt="" /><h3>Ask for anything</h3><p class="small muted">Try one of the examples. Matches from verified students on your campus show up here.</p></div>`}</div>
      <div class="col-c">
      <button class="have" data-action="list"><div class="icon">📷</div><div><h3>Share something</h3><div class="small muted">Snap it. Share it. AI writes the listing and suggests a fair price in under 30 seconds.</div></div></button>
      ${(() => { const c = findCircles(u.id).find((x) => x.kind === "circle"); return c ? `<div class="hero-circle"><h3>✨ A 3-way swap is waiting for you</h3><p class="small">Nobody has a direct trade for your stuff, but a Swap Circle works.</p><button class="btn" style="background:#fff;color:#111" data-action="tab" data-id="swap">See my Swap Circle</button></div>` : ""; })()}
      </div></div>`;
  }
  function resultsBlock() {
    const src = deck.source === "ai"
      ? `<span class="tag ai">✦ Ranked by Claude</span>`
      : `<span class="tag sim">Keyword match · AI offline</span>`;
    if (!deck.items.length) {
      return `<div class="empty"><p>Nobody on your campus has listed that yet.</p><button class="btn ghost" data-action="saveNeed">Save this request</button><p class="tiny">We'll show it to lenders on your campus. We never pretend someone owns an item they haven't listed.</p></div>`;
    }
    return `<div class="spread" style="margin-top:18px"><div class="small muted">${deck.interpretation ? esc(deck.interpretation) : "Best matches on your campus"}</div>${src}</div>${deckHtml()}`;
  }

  function discoverView() {
    if (!deck.discover) { deck = { items: eligibleItems(me()).map((i) => ({ id: i.id })), idx: 0, discover: true, title: "" }; }
    return `<h1>Discover</h1><p class="muted small">Swipe right to call dibs, left to skip. Only available items from verified students in your campus cluster.</p>${deckHtml()}`;
  }

  function deckHtml() {
    const rest = deck.items.slice(deck.idx);
    if (!rest.length) return `<div class="empty">You've seen everything for now.<br/><button class="btn ghost" style="margin-top:12px" data-action="resetDeck">Start over</button></div>`;
    const cards = rest.slice(0, 2).reverse().map((m, i, arr) => {
      const it = itemById(m.id); const o = user(it.owner); const top = i === arr.length - 1;
      const r = ratingOf(o.id);
      return `<div class="card ${top ? "top" : "behind"}" data-id="${it.id}">
        <div class="stamp yes">DIBS!</div><div class="stamp no">SKIP</div>
        <div class="img" ${imgStyle(it)}>${imgInner(it)}</div>
        <div class="body">
          <div class="spread"><h3 style="font-size:20px">${esc(it.title)}</h3><strong>${it.mode === "swap" ? "Free swap" : money(it.fee)}</strong></div>
          <div class="small muted">${it.mode === "swap" ? "Permanent swap" : "for " + durationLabel(it.hours)} · ${esc(o.name.split(" ")[0])} ${r ? "★ " + r : "· new"} · ${esc(CAMPUSES[o.campus].short)}</div>
          <div class="meta"><span class="tag ${it.mode}">${it.mode === "swap" ? "⇄ Swap" : "Borrow"}</span><span class="tag">${esc(it.category)}</span><span class="tag">✓ Verified</span>${it.aiListed ? '<span class="tag ai">AI-listed</span>' : ""}</div>
          ${m.reason ? `<div class="reason">✦ ${esc(m.reason)}</div>` : ""}
        </div></div>`;
    }).join("");
    return `<div class="deck">${cards}</div>
      <div class="deck-actions"><button class="round" data-action="skip" aria-label="Skip">✕</button><button class="round yes" data-action="want" aria-label="Request">♥</button></div>
      <div class="tiny muted" style="text-align:center">${rest.length} option${rest.length > 1 ? "s" : ""} · nothing is sent until you confirm</div>`;
  }

  function bindDeck() {
    const card = document.querySelector(".card.top"); if (!card) return;
    let sx = 0, dx = 0, down = false;
    card.addEventListener("pointerdown", (e) => { down = true; sx = e.clientX; card.style.transition = "none"; card.setPointerCapture(e.pointerId); });
    card.addEventListener("pointermove", (e) => {
      if (!down) return; dx = e.clientX - sx;
      card.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
      card.querySelector(".stamp.yes").style.opacity = Math.max(0, dx / 100);
      card.querySelector(".stamp.no").style.opacity = Math.max(0, -dx / 100);
    });
    const end = () => {
      if (!down) return; down = false; card.style.transition = "";
      if (dx > 100) { card.style.transform = "translateX(600px) rotate(20deg)"; setTimeout(() => openRequest(card.dataset.id), 180); }
      else if (dx < -100) { card.style.transform = "translateX(-600px) rotate(-20deg)"; setTimeout(nextCard, 180); }
      else { card.style.transform = ""; card.querySelectorAll(".stamp").forEach((s) => (s.style.opacity = 0)); }
      dx = 0;
    };
    card.addEventListener("pointerup", end); card.addEventListener("pointercancel", end);
  }
  function nextCard() { deck.idx += 1; render(); }

  function swapView() {
    const u = me();
    const circles = findCircles(u.id);
    const mine = swapItemsOf(u.id);
    return `<div class="hero-head"><h1>Swap</h1><img class="mark" src="assets/mark-share.png" alt="Two capybaras sharing" /></div>
      <p class="muted">Direct trades rarely line up. Swap Circles fix that: if you want Jordan's book, Jordan wants Priya's headphones, and Priya wants your lamp, everyone gets what they want.</p>
      <h2>What I want</h2>
      <form class="need-box" data-submit="addWant"><input id="want" placeholder="e.g. economics textbook" autocomplete="off" /><button class="btn">Add</button></form>
      <div class="chips">${u.wants.map((w, i) => `<button class="chip" data-action="rmWant" data-i="${i}">${esc(w)} ✕</button>`).join("") || '<span class="small muted">Add things you\'d love to swap for.</span>'}</div>
      <h2>What I'll swap</h2>
      <div class="list">${mine.map(itemRow).join("") || '<div class="small muted">Nothing listed for swap yet.</div>'}</div>
      <button class="have" data-action="list"><div class="icon">＋</div><div><h3>List something to swap</h3><div class="small muted">Photo → AI listing in seconds</div></div></button>
      <h2>Your matches</h2>
      ${circles.length ? circles.slice(0, 3).map(circleHtml).join("") : `<div class="banner info">No circle yet. Add a want or list an item, and we'll keep looking across your campus cluster.</div>`}`;
  }
  function itemRow(it) {
    return `<div class="item-row"><div class="thumb" ${imgStyle(it)}>${imgInner(it)}</div><div style="flex:1"><h3>${esc(it.title)}</h3><div class="small muted">${it.mode === "swap" ? "Swap" : money(it.fee) + " / " + durationLabel(it.hours)} · value ~${money(it.value)} · ${esc(it.status)}</div></div></div>`;
  }
  function circleHtml(c) {
    const legs = c.legs;
    const nodes = legs.map((l) => { const it = itemById(l.item); const f = user(l.from), t = user(l.to);
      return `<div class="node">${avatar(f)}<div style="flex:1"><div class="small"><b>${esc(f.id === S.me ? "You" : f.name.split(" ")[0])}</b> ${f.id === S.me ? "give" : "gives"} <b>${esc(it.title)}</b></div><div class="tiny muted">to ${esc(t.id === S.me ? "you" : t.name.split(" ")[0])}</div></div><div class="thumb" ${imgStyle(it)}>${imgInner(it)}</div></div>`; }).join('<div class="arrow">↓</div>');
    const already = S.exchanges.some((e) => !["declined", "cancelled"].includes(e.status) && JSON.stringify(e.legs || []) === JSON.stringify(legs));
    return `<div class="ex" style="margin-bottom:12px"><div class="spread"><span class="tag ${c.kind === "circle" ? "ai" : "swap"}">${c.kind === "circle" ? "✦ 3-way Swap Circle" : "⇄ Direct swap"}</span><span class="tiny muted">Free · no fees</span></div>
      <div class="circle">${nodes}</div>
      ${already ? `<div class="small muted">Proposed. Check Exchanges.</div>` : `<button class="btn accent block" data-action="proposeCircle" data-c='${esc(JSON.stringify(c))}'>Propose ${c.kind === "circle" ? "circle" : "swap"}</button>`}
      <div class="tiny muted" style="margin-top:6px">Everyone must accept. Nothing changes hands until all confirm at a public meetup.</div></div>`;
  }

  function exchangesView() {
    const mine = S.exchanges.filter((e) => participants(e).includes(S.me));
    if (!mine.length) return `<h1>Exchanges</h1><div class="empty">No exchanges yet. Find something on Home or Discover.</div>`;
    const open = mine.filter((e) => !["completed", "declined", "cancelled"].includes(e.status));
    const done = mine.filter((e) => ["completed", "declined", "cancelled"].includes(e.status));
    return `<h1>Exchanges</h1>${open.length ? `<div class="list">${open.map(exHtml).join("")}</div>` : ""}${done.length ? `<h2>History</h2><div class="list">${done.map(exHtml).join("")}</div>` : ""}`;
  }

  function exHtml(e) {
    const steps = e.type === "loan" ? LOAN_STEPS : SWAP_STEPS;
    const pos = steps.indexOf(e.status);
    const cls = ["declined", "cancelled"].includes(e.status) || e.overdue ? "bad" : e.status === "completed" ? "done" : e.status === "pending" ? "pending" : "active";
    let title, sub;
    if (e.type === "circle") {
      title = "Swap Circle · " + e.legs.map((l) => user(l.from).name.split(" ")[0]).join(" → ") + " ↺";
      sub = e.legs.map((l) => `${user(l.from).name.split(" ")[0]} → ${esc(itemById(l.item).title)}`).join(" · ");
    } else {
      const it = itemById(e.item); const other = user(e.requester === S.me ? e.owner : e.requester);
      title = (e.type === "loan" ? "Borrow · " : "Swap · ") + it.title;
      sub = e.type === "loan" ? `${e.requester === S.me ? "From" : "To"} ${other.name} · ${durationLabel(e.hours)} · ${money(e.fee)} lender fee${e.platformFee ? " + " + money(e.platformFee) + " platform" : " (Dibs Club: no platform fee)"}`
        : `${e.requester === S.me ? "With" : "From"} ${other.name} · your ${esc(itemById(e.requester === S.me ? e.offered : e.item).title)} for their ${esc(itemById(e.requester === S.me ? e.item : e.offered).title)}`;
    }
    const thumbItem = itemById(e.item || e.legs[0].item);
    const rated = S.ratings.some((r) => r.ex === e.id && r.author === S.me);
    return `<div class="ex">
      <div class="spread"><span class="status ${cls}">${e.overdue ? "Overdue" : LABEL[e.status]}${e.disputed ? " · Reported" : ""}</span><span class="tiny muted">${e.type === "loan" ? "Loan" : e.type === "circle" ? "Circle" : "Swap"}</span></div>
      <div class="item-row" style="border:0;padding:8px 0 0"><div class="thumb" ${imgStyle(thumbItem)}>${imgInner(thumbItem)}</div><div><h3>${esc(title)}</h3><div class="small muted">${sub}</div></div></div>
      ${pos >= 0 ? `<div class="steps">${steps.map((_, i) => `<i class="${i <= pos ? "on" : ""}"></i>`).join("")}</div>` : ""}
      ${e.meetup && !["completed", "cancelled", "declined"].includes(e.status) ? `<div class="banner info">📍 <b>${esc(e.meetup.place)}</b> · ${fmtTime(e.meetup.time)}<div class="tiny">✦ ${esc(e.meetup.why)}. ${e.dueAt ? "Return by " + fmtTime(new Date(e.dueAt).toISOString()) : ""}</div></div>` : ""}
      ${e.type === "circle" && e.status === "pending" ? `<div class="small muted">Joined: ${participants(e).map((p) => (e.accepts[p] ? "✓ " : "… ") + user(p).name.split(" ")[0]).join(" · ")}</div>` : ""}
      <div class="actions">${exActions(e)}${e.status === "completed" && !rated ? `<button class="btn ghost" data-action="rate" data-id="${e.id}">Rate</button>` : ""}</div>
      ${otherPartyHint(e)}
    </div>`;
  }
  function exActions(e) {
    const u = S.me; const b = (a, label, cls = "") => `<button class="btn ${cls}" data-action="ex" data-a="${a}" data-id="${e.id}">${label}</button>`;
    const isOwner = e.owner === u, parts = participants(e);
    if (!parts.includes(u)) return "";
    switch (e.status) {
      case "pending":
        if (e.type === "circle") return e.accepts[u] ? b("cancel", "Withdraw", "ghost") : b("accept", "Join circle", "accent") + b("decline", "No thanks", "ghost");
        return isOwner ? b("accept", e.type === "swap" ? "Accept swap" : "Accept", "accent") + b("decline", "Decline", "ghost") : b("cancel", "Cancel request", "ghost");
      case "accepted": return (e.confirms["m_" + u] ? `<span class="small muted">Waiting for others to confirm…</span>` : b("confirmMeetup", "Confirm meetup", "accent")) + b("cancel", "Cancel", "ghost");
      case "confirmed": return e.confirms["h_" + u] ? `<span class="small muted">Waiting for the other side…</span>` : b("handover", e.type === "loan" ? "Confirm handover" : "Inspected. Complete swap", "good");
      case "active": return (isOwner ? b("return", "Confirm return", "good") : `<span class="small muted">Enjoy! Return by the deadline.</span>`) + (e.overdue ? "" : b("overdue", "⏩ Demo: pass deadline", "ghost")) + b("report", "Report issue", "bad");
      default: return "";
    }
  }
  function otherPartyHint(e) {
    if (["completed", "declined", "cancelled"].includes(e.status)) return "";
    const waiting = participants(e).filter((p) => p !== S.me && (e.status === "pending" ? (e.type === "circle" ? !e.accepts[p] : p === e.owner) : actionNeeded(e, p)));
    if (!waiting.length) return "";
    return `<div class="tiny muted" style="margin-top:8px">Demo: ${waiting.map((p) => `<a href="#" data-action="switchTo" data-id="${p}">switch to ${esc(user(p).name.split(" ")[0])}</a>`).join(" or ")} to continue</div>`;
  }

  function meView() {
    const u = me(); const r = ratingOf(u.id);
    const listings = S.items.filter((i) => i.owner === u.id);
    const lent = S.exchanges.filter((e) => e.type === "loan" && e.owner === u.id && e.status === "completed").length;
    return `<div class="profile-head">${avatar(u, 64)}<div><h2 style="margin:0">${esc(u.name)}</h2><div class="small muted">${esc(CAMPUSES[u.campus].name)} · ✓ verified · ${r ? "★ " + r : "no ratings yet"}</div></div></div>
      <div class="price"><div class="spread"><b>Campus wallet</b><b>${money(u.wallet)}</b></div><div class="tiny muted">Top up once, borrow many times. One card charge instead of a fee on every $1 loan. <span class="tag sim">Simulated</span></div>
        <button class="btn ghost" style="margin-top:10px" data-action="topup">+ Add $10</button></div>
      <div class="price"><div class="spread"><b>Dibs Club ${u.plus ? "🍒" : ""}</b><span>${money(PLUS_PRICE)}/mo</span></div>
        <div class="tiny muted">Waives the $0.49 platform fee on every loan. Lenders still get their full fee. ${u.plusFree ? "<b>Free month earned by lending.</b>" : ""}</div>
        <button class="btn ${u.plus ? "ghost" : "accent"}" style="margin-top:10px" data-action="togglePlus">${u.plus ? "Leave Dibs Club (demo)" : "Join Dibs Club (simulated)"}</button></div>
      <div class="banner good">Lend once, get a month of Dibs Club free. ${u.rewardUsed ? "✓ Earned" : "Not earned yet"} · ${lent} completed lend${lent === 1 ? "" : "s"}</div>
      <h2>My listings</h2><div class="list">${listings.map(itemRow).join("") || '<div class="small muted">No listings. That\'s fine, you can still borrow.</div>'}</div>
      <h2>Saved requests</h2><div class="list">${S.needs.filter((n) => n.user === u.id).map((n) => `<div class="item-row"><div class="thumb">🔎</div><div>${esc(n.text)}<div class="tiny muted">Open</div></div></div>`).join("") || '<div class="small muted">None</div>'}</div>
      <button class="btn ghost block" style="margin-top:28px" data-action="reset">Reset demo data</button>
      <button class="btn ghost block" style="margin-top:8px" data-action="signout">Sign out</button>`;
  }

  // ---------- Sheets ----------
  function sheet(html) {
    $("#sheet-root").innerHTML = `<div class="backdrop" data-action="closeSheet"><div class="sheet" data-stop="1"><div class="grabber"></div>${html}</div></div>`;
  }
  function closeSheet() { $("#sheet-root").innerHTML = ""; }

  function openRequest(itemId) {
    const it = itemById(itemId); const u = me(); const o = user(it.owner);
    if (it.mode === "swap") {
      const mine = swapItemsOf(u.id);
      sheet(`<h2 style="margin-top:0">Offer a swap for ${esc(it.title)}</h2>
        <p class="small muted">Permanent exchange with ${esc(o.name)}. Free, no fees. ${esc(o.name.split(" ")[0])} wants: <b>${esc(o.wants.join(", ") || "anything")}</b></p>
        ${mine.length ? `<label class="field"><span>You offer</span><select id="offer">${mine.map((m) => `<option value="${m.id}">${esc(m.title)}</option>`).join("")}</select></label>
        <button class="btn accent block" data-action="sendSwap" data-id="${it.id}">Send swap offer</button>` : `<div class="banner info">List something to swap first. Or check Swap Circles: you might not need a direct trade.</div><button class="btn accent block" data-action="list">List an item</button>`}
        <button class="btn ghost block" style="margin-top:8px" data-action="closeAndNext">Not now</button>`);
      return;
    }
    if (u.restricted) { sheet(`<h2 style="margin-top:0">Borrowing paused</h2><p>You have an overdue loan. Return it first, then you can borrow again.</p><button class="btn block" data-action="closeSheet">OK</button>`); return; }
    const opts = [it.hours, 2, 4, 24, 72, 168].filter((v, i, a) => v && a.indexOf(v) === i).sort((a, b) => a - b);
    sheet(`<h2 style="margin-top:0">Borrow ${esc(it.title)}</h2>
      <div class="small muted">from ${esc(o.name)} · ✓ verified · ${ratingOf(o.id) ? "★ " + ratingOf(o.id) : "new lender"}</div>
      <label class="field"><span>For how long?</span><select id="dur" data-change="dur" data-id="${it.id}">${opts.map((h) => `<option value="${h}" ${h === it.hours ? "selected" : ""}>${durationLabel(h)}</option>`).join("")}</select></label>
      <div id="price">${priceHtml(it, it.hours)}</div>
      <button class="btn accent block" data-action="sendLoan" data-id="${it.id}">Send request</button>
      <p class="tiny muted">Nothing is charged until handover is confirmed by both of you. Declined or cancelled requests are free. Payments are simulated in this demo.</p>
      <button class="btn ghost block" data-action="closeAndNext">Not now</button>`);
  }
  function priceHtml(it, hours) {
    const u = me(); const fee = it.fee && hours === it.hours ? it.fee : suggestFee(it.value, hours); const pf = platformFeeFor(u);
    return `<div class="price">
      <div class="spread"><span>Lender fee (${durationLabel(hours)})</span><span>${money(fee)}</span></div>
      <div class="spread"><span>Platform fee ${u.plus ? '<span class="tag ai">Dibs Club</span>' : ""}</span><span>${u.plus ? "<s>$0.49</s> $0.00" : money(pf)}</span></div>
      <div class="spread total"><span>Total</span><span>${money(fee + pf)}</span></div>
      ${u.plus ? "" : `<div class="tiny muted">Borrow 5+ times a month? Dibs Club (${money(PLUS_PRICE)}/mo) waives the platform fee. Swaps are always free.</div>`}
    </div>`;
  }

  function openListing() {
    sheet(`<h2 style="margin-top:0">Snap it. Share it.</h2>
      <label class="photo-drop" id="drop"><input type="file" accept="image/*" capture="environment" id="photo" hidden /><div>📷<br/><b>Take or upload a photo</b><br/><span class="small">AI drafts the listing. You confirm everything.</span></div></label>
      <div id="listing-form"></div>
      <button class="btn ghost block" style="margin-top:8px" data-action="manualListing">Skip AI. Fill it in myself</button>`);
    $("#photo").addEventListener("change", onPhoto);
  }
  async function onPhoto(e) {
    const file = e.target.files[0]; if (!file) return;
    const dataUrl = await downscale(file, 640);
    $("#drop").style.backgroundImage = `url('${dataUrl}')`; $("#drop").innerHTML = "";
    $("#listing-form").innerHTML = `<p class="muted"><span class="spinner"></span>Claude is looking at your photo…</p>`;
    let draft, source = "ai";
    try {
      const r = await fetch("/api/listing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image: dataUrl.split(",")[1], mediaType: "image/jpeg" }) });
      if (!r.ok) throw new Error();
      draft = await r.json();
    } catch (_) { source = "fallback"; draft = { title: "", category: "Other", description: "", estimated_value_cents: 2000, confidence: 0 }; }
    listingForm(draft, source, dataUrl);
  }
  function listingForm(d, source, photo) {
    const v = Math.min(d.estimated_value_cents || 2000, 99999);
    const lowConf = source === "ai" && d.confidence < 0.6;
    $("#listing-form").innerHTML = `
      ${source === "ai" ? `<div class="banner good">✦ Drafted by Claude${typeof d.confidence === "number" ? ` · confidence ${Math.round(d.confidence * 100)}%` : ""}. Check everything before publishing.</div>` : `<div class="banner warn">AI unavailable. Manual listing (no AI used).</div>`}
      ${lowConf ? `<div class="banner warn">Claude isn't sure about this one. Please double-check the title and value.</div>` : ""}
      ${d.prohibited ? `<div class="banner warn">⚠️ This may not be allowed: ${esc(d.prohibited_reason || "restricted item")}.</div>` : ""}
      <label class="field"><span>Title</span><input id="l-title" value="${esc(d.title)}" placeholder="e.g. Steam iron" /></label>
      <label class="field"><span>Category</span><select id="l-cat">${CATEGORIES.map((c) => `<option ${c === d.category ? "selected" : ""}>${c}</option>`).join("")}</select></label>
      <label class="field"><span>Description</span><textarea id="l-desc" rows="2">${esc(d.description)}</textarea></label>
      <div class="row"><label class="field"><span>Condition (you confirm)</span><select id="l-cond"><option>Like new</option><option selected>Good</option><option>Fair</option></select></label>
      <label class="field"><span>Est. value ($)</span><input id="l-val" type="number" min="1" step="1" value="${(v / 100).toFixed(0)}" data-input="fee" /></label></div>
      <div class="row"><label class="field"><span>Type</span><select id="l-mode" data-change="fee"><option value="borrow">Lend it</option><option value="swap">Swap it</option></select></label>
      <label class="field"><span>Max loan</span><select id="l-hours" data-change="fee">${[2, 4, 24, 72, 168].map((h) => `<option value="${h}" ${h === 24 ? "selected" : ""}>${durationLabel(h)}</option>`).join("")}</select></label></div>
      <div id="fee-box"></div>
      <input type="hidden" id="l-photo" value="${photo ? "1" : ""}" />
      <button class="btn accent block" data-action="publish">Publish listing</button>`;
    $("#listing-form")._photo = photo;
    $("#listing-form")._ai = source === "ai";
    updateFee();
  }
  function updateFee() {
    const box = $("#fee-box"); if (!box) return;
    const val = Math.round(parseFloat($("#l-val").value || "0") * 100);
    const mode = $("#l-mode").value; const hours = +$("#l-hours").value;
    if (val > VALUE_CAP) { box.innerHTML = `<div class="banner warn">Items over $50 can't be listed yet. That's our MVP trust limit.</div>`; return; }
    if (mode === "swap") { box.innerHTML = `<div class="price small">Swaps are always free. No fees for anyone.</div>`; return; }
    const fee = suggestFee(val, hours);
    box.innerHTML = `<div class="price"><div class="spread"><span>Suggested fee for ${durationLabel(hours)}</span><b>${money(fee)}</b></div>
      <label class="field" style="margin:8px 0 0"><span>Your fee ($), edit if you like</span><input id="l-fee" type="number" step="0.25" min="0.25" value="${(fee / 100).toFixed(2)}" /></label>
      <div class="tiny muted">How we price: 2.5% of value × √days, $1 minimum, never more than 20% of value. Fair, small, explainable.</div></div>`;
  }
  function publish() {
    const f = $("#listing-form");
    const title = $("#l-title").value.trim(); const val = Math.round(parseFloat($("#l-val").value || "0") * 100);
    const mode = $("#l-mode").value; const hours = +$("#l-hours").value;
    if (!title) return toast("Add a title");
    if (PROHIBITED.test(title + " " + $("#l-desc").value)) return toast("That item isn't allowed on dibs.");
    if (!(val > 0) || val > VALUE_CAP) return toast("Value must be between $1 and $50");
    const fee = mode === "swap" ? 0 : Math.round(parseFloat(($("#l-fee") || {}).value || "1") * 100);
    if (mode === "borrow" && !(fee > 0)) return toast("Enter a fee");
    S.items.unshift({ id: uid("i"), owner: S.me, emoji: "📦", photo: f._photo || null, title, category: $("#l-cat").value, description: $("#l-desc").value.trim(),
      condition: $("#l-cond").value, value: val, mode, fee, hours: mode === "swap" ? 0 : hours, status: "available", aiListed: !!f._ai, tags: [] });
    save(); closeSheet(); toast("Shared with your campus. Good things go around 🍒"); render();
  }
  function downscale(file, max) {
    return new Promise((res, rej) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.8)); };
      img.onerror = rej; img.src = url;
    });
  }

  function openRate(exId) {
    const e = S.exchanges.find((x) => x.id === exId);
    const others = participants(e).filter((p) => p !== S.me);
    sheet(`<img class="mark" src="assets/mark-share.png" alt="" style="display:block;margin:0 auto 6px" /><h2 style="margin-top:0;text-align:center">Good things go around. How did it go?</h2><p class="small muted">Rate ${others.map((p) => esc(user(p).name)).join(" & ")}. One rating per exchange.</p>
      <div class="stars" id="stars">${[1, 2, 3, 4, 5].map((n) => `<button data-action="star" data-n="${n}" class="${n <= 5 ? "on" : ""}">★</button>`).join("")}</div>
      <label class="field"><span>Comment (optional)</span><input id="r-comment" placeholder="On time, item as described" /></label>
      <button class="btn accent block" data-action="submitRating" data-id="${exId}">Submit</button>`);
    $("#stars").dataset.score = 5;
  }

  // ---------- Events ----------
  document.addEventListener("click", async (ev) => {
    const el = ev.target.closest("[data-action]");
    if (!el) return;
    if (el.dataset.action === "closeSheet" && ev.target.closest("[data-stop]") && !el.classList.contains("btn")) return;
    const a = el.dataset.action, id = el.dataset.id;
    if (el.tagName === "A") ev.preventDefault();
    switch (a) {
      case "signin": S.me = id; save(); tab = "home"; render(); break;
      case "sendCode": {
        const email = ($("#j-email").value || "").trim().toLowerCase();
        if (!email.endsWith("@adelphi.edu")) return toast("Use your @adelphi.edu email");
        const name = email.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
        const nu = { id: uid("u"), name, initials: name.split(" ").map((p) => p[0]).join("").slice(0, 2), campus: "adelphi", verified: true, plus: false, rewardUsed: false, restricted: false, wants: [], spots: [0], wallet: 0, color: COLORS[S.users.length % COLORS.length] };
        S.users.push(nu); S.me = nu.id; save(); toast("Verified (simulated). Welcome, " + name.split(" ")[0]); render(); break;
      }
      case "tab": tab = id; if (id === "discover") deck = { items: [], idx: 0 }; else if (id === "home" && deck.discover) deck = { items: [], idx: 0, title: "" }; closeSheet(); render(); window.scrollTo(0, 0); break;
      case "quick": $("#need").value = el.dataset.q; runSearch(el.dataset.q); break;
      case "skip": nextCard(); break;
      case "want": { const c = document.querySelector(".card.top"); if (c) openRequest(c.dataset.id); break; }
      case "resetDeck": deck.idx = 0; render(); break;
      case "closeSheet": closeSheet(); break;
      case "closeAndNext": closeSheet(); nextCard(); break;
      case "sendLoan": { const h = +$("#dur").value; createLoan(id, h); closeSheet(); deck.idx += 1; toast("Request sent to " + user(itemById(id).owner).name.split(" ")[0]); tab = "exchanges"; render(); break; }
      case "sendSwap": { createSwap(id, $("#offer").value); closeSheet(); toast("Swap offer sent"); tab = "exchanges"; render(); break; }
      case "saveNeed": S.needs.push({ id: uid("n"), user: S.me, text: deck.title, status: "open" }); save(); toast("Saved. Lenders on your campus will see it"); break;
      case "list": closeSheet(); openListing(); break;
      case "manualListing": listingForm({ title: "", category: "Other", description: "", estimated_value_cents: 2000 }, "fallback", null); break;
      case "publish": publish(); break;
      case "ex": act(id, el.dataset.a); break;
      case "switchTo": S.me = id; save(); toast("Now viewing as " + user(id).name); render(); break;
      case "proposeCircle": { const c = JSON.parse(el.dataset.c); createCircle(c); toast(c.kind === "circle" ? "Circle proposed to everyone" : "Swap offered"); tab = "exchanges"; render(); break; }
      case "rmWant": me().wants.splice(+el.dataset.i, 1); save(); render(); break;
      case "rate": openRate(id); break;
      case "star": { const n = +el.dataset.n; $("#stars").dataset.score = n; document.querySelectorAll("#stars button").forEach((b, i) => b.classList.toggle("on", i < n)); break; }
      case "submitRating": {
        const e = S.exchanges.find((x) => x.id === id); const score = +$("#stars").dataset.score;
        participants(e).filter((p) => p !== S.me).forEach((p) => S.ratings.push({ ex: id, author: S.me, recipient: p, score, comment: $("#r-comment").value }));
        save(); closeSheet(); toast("Thanks! Rating saved"); render(); break;
      }
      case "topup": me().wallet += 1000; save(); toast("Added $10 (simulated)"); render(); break;
      case "togglePlus": { const u = me(); u.plus = !u.plus; if (!u.plus) u.plusFree = false; save(); toast(u.plus ? "Welcome to Dibs Club (simulated). Platform fees waived" : "Left Dibs Club"); render(); break; }
      case "reset": if (confirm("Reset all demo data?")) { S = seed(); save(); deck = { items: [], idx: 0 }; tab = "home"; render(); } break;
      case "signout": S.me = null; save(); render(); break;
    }
  });
  document.addEventListener("change", (ev) => {
    const el = ev.target;
    if (el.dataset.change === "switchUser") { S.me = el.value; save(); deck = { items: [], idx: 0 }; render(); }
    if (el.dataset.change === "dur") { $("#price").innerHTML = priceHtml(itemById(el.dataset.id), +el.value); }
    if (el.dataset.change === "fee") updateFee();
  });
  document.addEventListener("input", (ev) => { if (ev.target.dataset.input === "fee") updateFee(); });
  document.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = ev.target.dataset.submit;
    if (f === "search") runSearch($("#need").value);
    if (f === "addWant") { const v = $("#want").value.trim(); if (v) { me().wants.push(v); save(); render(); } }
  });

  async function runSearch(q) {
    q = (q || "").trim(); if (!q) return;
    if (me().restricted) toast("Heads up: borrowing is paused until your overdue loan is returned");
    searching = true; deck = { items: [], idx: 0, title: q }; render();
    const res = await search(q);
    searching = false;
    deck = { items: res.matches, idx: 0, title: q, source: res.source, interpretation: res.interpretation, searched: true };
    render();
  }

  render();
})();
