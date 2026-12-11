/* dibs. MVP: a single-file, no-build web app.
 * All data lives in localStorage (seeded demo accounts). Payments, email verification
 * and membership are SIMULATED and labelled as such in the UI.
 * AI (search + photo-to-listing) runs server-side in /api/*.js via Claude; if the AI
 * endpoint is unavailable the app uses a clearly labelled deterministic fallback.
 */
(() => {
  "use strict";

  // ---------- Constants ----------
  const STORE_KEY = "dibs.v2";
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
      item("i1", "u2", "🧺", "Steam iron", "Dorm essentials", "Compact steam iron, works great on shirts and dresses.", 2500, "borrow", 100, 2, { photo: "assets/steam-iron.jpg", tags: ["wrinkled", "shirt", "clothes", "press"] }),
      item("i2", "u3", "🔌", "USB-C 65W laptop charger", "Electronics", "Fits most USB-C laptops (MacBook, Dell, Lenovo).", 3000, "borrow", 100, 4, { photo: "assets/usb-c-charger.jpg", tags: ["laptop", "battery", "power"] }),
      item("i3", "u4", "🧮", "TI-30XS scientific calculator", "Electronics", "Allowed on most exams. Fresh batteries.", 2000, "borrow", 150, 24, { photo: "assets/calculator.jpg", tags: ["exam", "math", "stats"] }),
      item("i4", "u2", "🫖", "Electric kettle", "Dorm essentials", "1L kettle. Check your hall rules before using.", 3000, "borrow", 200, 72, { photo: "assets/kettle.jpg", tags: ["tea", "coffee", "noodles", "hot water"] }),
      item("i5", "u2", "📘", "Principles of Economics (Mankiw)", "Textbooks", "8th edition, light highlighting.", 4500, "swap", 0, 0, { photo: "assets/economics-textbook.jpg", tags: ["econ", "economics", "textbook", "book"] }),
      item("i6", "u1", "💡", "LED desk lamp", "Dorm essentials", "Adjustable arm, three brightness levels.", 2500, "swap", 0, 0, { photo: "assets/desk-lamp.jpg", tags: ["lamp", "light", "desk", "study"] }),
      item("i7", "u3", "🎧", "Over-ear headphones", "Electronics", "Wired, padded, great for the library.", 4000, "swap", 0, 0, { photo: "assets/headphones.jpg", tags: ["headphones", "music", "audio"] }),
      item("i8", "u4", "♨️", "Garment steamer", "Dorm essentials", "Handheld steamer, heats in 30 seconds.", 3500, "borrow", 100, 2, { photo: "assets/garment-steamer.jpg", tags: ["wrinkled", "shirt", "clothes", "steam"] }),
      item("i9", "u1", "🔋", "10,000mAh power bank", "Electronics", "Charges a phone ~2x.", 2500, "borrow", 100, 6, { tags: ["phone", "battery", "charge"] }),
      // Out-of-cluster: must never surface.
      item("i10", "u5", "🧺", "Travel iron", "Dorm essentials", "Mini travel iron.", 2000, "borrow", 100, 2, { photo: "assets/steam-iron.jpg", tags: ["wrinkled", "shirt"] }),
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
  function imgStyle() { return ""; }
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
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 10000);
      const r = await fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, items: payload }), signal: ctl.signal });
      clearTimeout(timer);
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
  let discoverCat = "";

  // ---------- Icons (line style, 24px grid) ----------
  const ICON = {
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    compass: '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36z"/>',
    swap: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    down: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    sparkle: '<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
    shirt: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
    plug: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
    calculator: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M8 6h8"/><path d="M16 14v4"/><path d="M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01"/>',
    cup: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2M10 2v2M14 2v2"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    lamp: '<path d="M8 2h8l4 10H4L8 2Z"/><path d="M12 12v6"/><path d="M8 22v-2a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2H8Z"/>',
    headphones: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
    battery: '<rect width="16" height="10" x="2" y="7" rx="2"/><path d="M22 11v2"/><path d="M6 11v2"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  };
  const ico = (n, size = 20, cls = "") => `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n] || ICON.box}</svg>`;
  const ITEM_ICON = { i1: "shirt", i2: "plug", i3: "calculator", i4: "cup", i5: "book", i6: "lamp", i7: "headphones", i8: "shirt", i9: "battery", i10: "shirt" };
  const CAT_ICON = { "Dorm essentials": "lamp", Textbooks: "book", Electronics: "plug", Other: "box" };
  function itemIcon(it) { return ITEM_ICON[it.id] || CAT_ICON[it.category] || "box"; }
  function media(it, size) { return ico(itemIcon(it), size, "item-ico") + (it.photo ? `<img class="ph" src="${esc(it.photo)}${it.photo.startsWith("assets/") ? "?v=3" : ""}" alt="${esc(it.title)}" loading="lazy" onerror="this.remove()" />` : ""); }
  const first = (u) => u.name.split(" ")[0];

  function render() {
    const app = $("#app");
    if (!S.me) { app.innerHTML = landing(); return; }
    const u = me();
    const pendingForMe = S.exchanges.filter((e) => needsMyAction(e)).length;
    app.innerHTML = `
      <header class="top">
        <img class="logo" src="assets/logo-peek.png" alt="dibs." />
        <div class="who">
          <span class="campus-pill">${ico("pin", 14)} ${esc(CAMPUSES[u.campus].short)}</span>
          <label class="switch" title="Switch demo student">${avatar(u, 32)}<span class="switch-name">${esc(first(u))} ${ico("down", 14)}</span>
            <select class="switcher" data-change="switchUser" aria-label="Switch demo user">
              ${S.users.filter((x) => x.campus !== "distant").map((x) => `<option value="${x.id}" ${x.id === u.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}
            </select>
          </label>
        </div>
      </header>
      ${u.restricted ? `<div class="banner warn">Borrowing is paused until your overdue item is returned.</div>` : ""}
      <main class="page page-${tab}">${({ home: homeView, discover: discoverView, swap: swapView, exchanges: exchangesView, me: meView }[tab])()}</main>
      <nav class="tabs"><div class="inner">
        ${tabBtn("home", "home", "Home")}${tabBtn("discover", "compass", "Discover")}${tabBtn("swap", "swap", "Swap")}
        ${tabBtn("exchanges", "inbox", "Activity", pendingForMe)}${tabBtn("me", "user", "Profile")}
      </div></nav>`;
    bindDeck();
  }
  function tabBtn(id, icon, label, badge) {
    return `<button class="${tab === id ? "on" : ""}" data-action="tab" data-id="${id}">${ico(icon, 22)}<span>${label}</span>${badge ? `<span class="dot">${badge}</span>` : ""}</button>`;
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
      <header class="top"><img class="logo" src="assets/logo-peek.png" alt="dibs." /><span class="campus-pill">${ico("pin", 14)} Adelphi University</span></header>
      <div class="landing-grid"><section class="lg-a">
        <img class="hero-line" src="assets/dibby-line.png" alt="" />
        <h1 class="display">Good things<br/>go around.</h1>
        <p class="lede">Borrow what you need for about $1. Swap what you don't, free. Only with verified students on your campus.</p>
        <ul class="points">
          <li>${ico("search", 18)} Ask in plain words</li>
          <li>${ico("swap", 18)} 3-way Swap Circles</li>
          <li>${ico("check", 18)} Verified students, public meetups</li>
        </ul>
      </section>
      <section class="lg-b">
        <h2>Get started</h2>
        <label class="field"><span>Student email</span><input id="j-email" type="email" placeholder="you@adelphi.edu" autocomplete="off" /></label>
        <button class="btn accent block" data-action="sendCode">Continue</button>
        <p class="fine">Verified .edu sign-up is simulated in this demo.</p>
        <div class="divider"><span>or try a demo account</span></div>
        <div class="demo-users">
          ${S.users.filter((u) => u.campus !== "distant").map((u) => `<button class="demo-user" data-action="signin" data-id="${u.id}">${avatar(u, 36)}<span>${esc(first(u))}</span></button>`).join("")}
        </div>
        <p class="fine center"><button class="link" data-action="reset">Reset demo data</button></p>
      </section></div>
    </div>`;
  }

  function homeView() {
    const u = me();
    const circle = findCircles(u.id).find((x) => x.kind === "circle");
    return `<div class="home-grid"><div class="col-a">
      <h1>What do you need?</h1>
      <form class="search" data-submit="search">
        ${ico("search", 20)}
        <input id="need" placeholder="Try “wrinkled shirt, interview tomorrow”" value="${esc(deck.title)}" autocomplete="off" />
        <button class="btn accent" ${searching ? "disabled" : ""}>${searching ? '<span class="spinner"></span>' : "Search"}</button>
      </form>
      <div class="chips">
        ${[["Interview tomorrow, wrinkled shirt", "I have an interview tomorrow and my shirt is wrinkled"], ["Laptop about to die", "laptop dying before my 2pm class"], ["Calculator for an exam", "need a calculator for my stats exam"]].map(([l, q]) => `<button class="chip" data-action="quick" data-q="${esc(q)}">${esc(l)}</button>`).join("")}
      </div>
      </div>
      <div class="col-b">${deck.items.length || deck.searched ? resultsBlock() : `<div class="desk-empty"><img src="assets/dibby-line.png" alt="" /><p>Matches from students near you show up here.</p></div>`}</div>
      <div class="col-c">
        <div class="quick">
          <button class="quick-btn" data-action="list">${ico("camera", 20)}<span><b>Share an item</b><small>Photo to listing in seconds</small></span></button>
          ${circle ? `<button class="quick-btn accent" data-action="tab" data-id="swap">${ico("swap", 20)}<span><b>Swap Circle found</b><small>A 3-way trade gets you what you want</small></span>${ico("arrow", 18)}</button>` : ""}
        </div>
        <div class="section-head"><h2>Near you</h2><button class="link" data-action="tab" data-id="discover">See all</button></div>
        <div class="tiles">${eligibleItems(u).slice().sort((x, y) => (y.photo ? 1 : 0) - (x.photo ? 1 : 0)).slice(0, 6).map((it) => `<button class="tile" data-action="open" data-id="${it.id}"><div class="tile-img ${it.mode}">${media(it, 40)}</div><div class="tile-body"><b>${esc(it.title)}</b><span>${it.mode === "swap" ? "Swap · free" : money(it.fee) + " · " + durationLabel(it.hours)}</span></div></button>`).join("")}</div>
      </div></div>`;
  }
  function resultsBlock() {
    if (!deck.items.length) {
      return `<div class="empty"><img src="assets/dibby-line.png" alt="" class="empty-ico" /><p><b>Nothing listed for that yet</b></p><button class="btn ghost" data-action="saveNeed">Save request</button></div>`;
    }
    const n = deck.items.length;
    return `<div class="results-head"><span>${n} match${n > 1 ? "es" : ""}${deck.interpretation ? ` · <span class="muted">${esc(deck.interpretation)}</span>` : ""}</span>${deck.source === "ai" ? `<span class="tag ai">${ico("sparkle", 12)} AI</span>` : `<span class="tag sim" title="AI unavailable, using keyword matching">Keyword match</span>`}</div>${deckHtml()}`;
  }

  function discoverView() {
    if (!deck.discover) { deck = { items: eligibleItems(me()).filter((i) => !discoverCat || i.category === discoverCat).map((i) => ({ id: i.id })), idx: 0, discover: true, title: "" }; }
    return `<h1>Discover</h1><div class="chips">${["All", "Dorm essentials", "Textbooks", "Electronics"].map((c) => `<button class="chip ${(discoverCat || "All") === c ? "on" : ""}" data-action="cat" data-c="${c}">${c}</button>`).join("")}</div>${deckHtml()}`;
  }

  function deckHtml() {
    const rest = deck.items.slice(deck.idx);
    if (!rest.length) return `<div class="empty"><p>You're all caught up.</p><button class="btn ghost" data-action="resetDeck">Start over</button></div>`;
    const cards = rest.slice(0, 2).reverse().map((m, i, arr) => {
      const it = itemById(m.id); const o = user(it.owner); const top = i === arr.length - 1;
      const r = ratingOf(o.id);
      return `<div class="card ${top ? "top" : "behind"} ${it.mode}" data-id="${it.id}">
        <div class="stamp yes">DIBS</div><div class="stamp no">SKIP</div>
        <div class="img" ${imgStyle(it)}>${media(it, 96)}<span class="pill-mode ${it.mode}">${it.mode === "swap" ? "Swap" : "Borrow"}</span></div>
        <div class="body">
          <div class="spread"><h3>${esc(it.title)}</h3><strong class="price-tag">${it.mode === "swap" ? "Free" : money(it.fee)}</strong></div>
          <div class="meta-line">${it.mode === "swap" ? "Keep it" : durationLabel(it.hours)} · ${esc(it.condition || "Good")} · ${esc(first(o))} ${r ? `${ico("star", 12, "star")} ${r}` : ""} · ${esc(CAMPUSES[o.campus].short)}</div>
          ${m.reason ? `<div class="reason">${ico("sparkle", 13)} ${esc(m.reason)}</div>` : ""}
        </div></div>`;
    }).join("");
    return `<div class="deck">${cards}</div>
      <div class="deck-actions"><button class="round-wrap" data-action="skip"><span class="round">${ico("x", 22)}</span>Skip</button><button class="round-wrap" data-action="want"><span class="round yes">${ico("heart", 22)}</span>Call dibs</button></div>`;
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
    return `<div class="page-head"><div><h1>Swap</h1><p class="sub">Always free. When no direct trade exists, we find a 3-way one.</p></div><img class="mark" src="assets/mark-share.png" alt="" /></div>
      <h2>Matches</h2>
      ${circles.length ? circles.slice(0, 3).map(circleHtml).join("") : `<div class="empty small"><p>No matches yet. Add what you want below.</p></div>`}
      <div class="two-col">
        <section><h2>Looking for</h2>
          <div class="chips">${u.wants.map((w, i) => `<button class="chip on" data-action="rmWant" data-i="${i}">${esc(w)} ${ico("x", 12)}</button>`).join("")}</div>
          <form class="search slim" data-submit="addWant"><input id="want" placeholder="Add an item" autocomplete="off" /><button class="btn ghost">Add</button></form>
        </section>
        <section><h2>Offering</h2>
          <div class="list">${mine.map(itemRow).join("")}</div>
          <button class="add-row" data-action="list">${ico("plus", 18)} Add an item</button>
        </section>
      </div>`;
  }
  function itemRow(it) {
    return `<div class="item-row"><div class="thumb" ${imgStyle(it)}>${media(it, 24)}</div><div class="grow"><h3>${esc(it.title)}</h3><div class="meta-line">${it.mode === "swap" ? "Swap" : money(it.fee) + " · " + durationLabel(it.hours)}${it.status !== "available" ? " · " + esc(it.status) : ""}</div></div></div>`;
  }
  function circleHtml(c) {
    const legs = c.legs;
    const nodes = legs.map((l) => { const it = itemById(l.item); const f = user(l.from), t = user(l.to);
      return `<div class="node">${avatar(f, 32)}<div class="grow"><div class="small"><b>${esc(f.id === S.me ? "You" : first(f))}</b> → ${esc(t.id === S.me ? "you" : first(t))}</div><div class="meta-line">${esc(it.title)}</div></div><div class="thumb sm" ${imgStyle(it)}>${media(it, 18)}</div></div>`; }).join("");
    const already = S.exchanges.some((e) => !["declined", "cancelled"].includes(e.status) && JSON.stringify(e.legs || []) === JSON.stringify(legs));
    return `<div class="circle-card"><div class="spread"><span class="tag ${c.kind === "circle" ? "ai" : "swap"}">${c.kind === "circle" ? "3-way Swap Circle" : "Direct swap"}</span><span class="meta-line">Free</span></div>
      <div class="circle">${nodes}</div>
      ${already ? `<div class="meta-line">Proposed · see Activity</div>` : `<button class="btn accent block" data-action="proposeCircle" data-c='${esc(JSON.stringify(c))}'>Propose ${c.kind === "circle" ? "circle" : "swap"}</button>`}</div>`;
  }

  function exchangesView() {
    const mine = S.exchanges.filter((e) => participants(e).includes(S.me));
    if (!mine.length) return `<h1>Activity</h1><div class="empty"><img src="assets/dibby-line.png" alt="" class="empty-ico" /><p>No requests or swaps yet.</p></div>`;
    const open = mine.filter((e) => !["completed", "declined", "cancelled"].includes(e.status));
    const done = mine.filter((e) => ["completed", "declined", "cancelled"].includes(e.status));
    return `<h1>Activity</h1>${open.length ? `<div class="list">${open.map(exHtml).join("")}</div>` : ""}${done.length ? `<h2>Past</h2><div class="list">${done.map(exHtml).join("")}</div>` : ""}`;
  }

  function exHtml(e) {
    const steps = e.type === "loan" ? LOAN_STEPS : SWAP_STEPS;
    const pos = steps.indexOf(e.status);
    const cls = ["declined", "cancelled"].includes(e.status) || e.overdue ? "bad" : e.status === "completed" ? "done" : e.status === "pending" ? "pending" : "active";
    let title, sub;
    if (e.type === "circle") {
      title = "Swap Circle";
      sub = e.legs.map((l) => first(user(l.from))).join(" → ") + " → " + first(user(e.legs[0].from));
    } else {
      const it = itemById(e.item); const other = user(e.requester === S.me ? e.owner : e.requester);
      title = it.title;
      sub = e.type === "loan" ? `${e.requester === S.me ? "From" : "To"} ${esc(first(other))} · ${durationLabel(e.hours)} · ${money(e.fee + e.platformFee)}`
        : `Swap with ${esc(first(other))} for your ${esc(itemById(e.requester === S.me ? e.offered : e.item).title)}`;
    }
    const thumbItem = itemById(e.item || e.legs[0].item);
    const rated = S.ratings.some((r) => r.ex === e.id && r.author === S.me);
    return `<div class="ex">
      <div class="ex-top"><div class="thumb" ${imgStyle(thumbItem)}>${media(thumbItem, 22)}</div><div class="grow"><h3>${esc(title)}</h3><div class="meta-line">${sub}</div></div><span class="status ${cls}">${e.overdue ? "Overdue" : LABEL[e.status]}</span></div>
      ${pos >= 0 && !["completed"].includes(e.status) ? `<div class="steps">${steps.map((_, i) => `<i class="${i <= pos ? "on" : ""}"></i>`).join("")}</div>` : ""}
      ${e.meetup && !["completed", "cancelled", "declined"].includes(e.status) ? `<div class="meet">${ico("pin", 16)}<div><b>${esc(e.meetup.place)}</b><div class="meta-line">${fmtTime(e.meetup.time)}${e.dueAt ? " · return by " + fmtTime(new Date(e.dueAt).toISOString()) : ""}</div></div></div>` : ""}
      ${e.type === "circle" && e.status === "pending" ? `<div class="meta-line">${participants(e).map((p) => (e.accepts[p] ? "✓ " : "· ") + first(user(p))).join("  ")}</div>` : ""}
      ${e.disputed ? `<div class="meta-line bad-text">Issue reported. Support will follow up.</div>` : ""}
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
        if (e.type === "circle") return e.accepts[u] ? b("cancel", "Withdraw", "ghost") : b("accept", "Join", "accent") + b("decline", "Decline", "ghost");
        return isOwner ? b("accept", "Accept", "accent") + b("decline", "Decline", "ghost") : b("cancel", "Cancel", "ghost");
      case "accepted": return (e.confirms["m_" + u] ? `<span class="meta-line">Waiting for confirmation</span>` : b("confirmMeetup", "Confirm meetup", "accent")) + b("cancel", "Cancel", "ghost");
      case "confirmed": return e.confirms["h_" + u] ? `<span class="meta-line">Waiting for the other side</span>` : b("handover", e.type === "loan" ? "Confirm handover" : "Complete swap", "accent");
      case "active": return (isOwner ? b("return", "Confirm return", "accent") : "") + b("report", "Report", "ghost") + (e.overdue ? "" : `<button class="link" data-action="ex" data-a="overdue" data-id="${e.id}">Demo: pass deadline</button>`);
      default: return "";
    }
  }
  function otherPartyHint(e) {
    if (["completed", "declined", "cancelled"].includes(e.status)) return "";
    const waiting = participants(e).filter((p) => p !== S.me && (e.status === "pending" ? (e.type === "circle" ? !e.accepts[p] : p === e.owner) : actionNeeded(e, p)));
    if (!waiting.length) return "";
    return `<div class="demo-hint">Demo · ${waiting.map((p) => `<a href="#" data-action="switchTo" data-id="${p}">continue as ${esc(first(user(p)))}</a>`).join(" or ")}</div>`;
  }

  function meView() {
    const u = me(); const r = ratingOf(u.id);
    const listings = S.items.filter((i) => i.owner === u.id);
    const needs = S.needs.filter((n) => n.user === u.id);
    return `<div class="profile-head">${avatar(u, 56)}<div><h2>${esc(u.name)}</h2><div class="meta-line">${esc(CAMPUSES[u.campus].name)} · Verified${r ? ` · ${ico("star", 12, "star")} ${r}` : ""}</div></div></div>
      <div class="stat-grid">
        <div class="stat"><div class="meta-line">${ico("wallet", 16)} Wallet <span class="tag sim">Demo</span></div><div class="big">${money(u.wallet)}</div><button class="btn ghost" data-action="topup">Add $10</button></div>
        <div class="stat"><div class="meta-line">Dibs Club · ${money(PLUS_PRICE)}/mo</div><div class="big">${u.plus ? "Member" : "No platform fees"}</div><button class="btn ${u.plus ? "ghost" : "accent"}" data-action="togglePlus">${u.plus ? "Leave" : "Join"}</button></div>
      </div>
      ${u.rewardUsed ? "" : `<p class="note">Lend something once and get a month of Dibs Club free.</p>`}
      <h2>Listings</h2><div class="list">${listings.map(itemRow).join("") || '<div class="meta-line">Nothing listed yet.</div>'}</div>
      ${needs.length ? `<h2>Saved requests</h2><div class="list">${needs.map((n) => `<div class="item-row"><div class="thumb">${ico("search", 20)}</div><div class="grow">${esc(n.text)}</div></div>`).join("")}</div>` : ""}
      <div class="settings">
        <button class="link" data-action="reset">Reset demo data</button>
        <button class="link" data-action="signout">Sign out</button>
      </div>`;
  }

  // ---------- Sheets ----------
  function sheet(html) {
    $("#sheet-root").innerHTML = `<div class="backdrop" data-action="closeSheet"><div class="sheet" data-stop="1" role="dialog" aria-modal="true"><div class="grabber"></div><button class="sheet-x" data-action="closeSheet" aria-label="Close">${ico("x", 18)}</button>${html}</div></div>`;
  }
  function closeSheet() { $("#sheet-root").innerHTML = ""; }

  function openRequest(itemId) {
    const it = itemById(itemId); const u = me(); const o = user(it.owner);
    if (it.mode === "swap") {
      const mine = swapItemsOf(u.id);
      sheet(`<h2 class="sheet-title">Swap for ${esc(it.title)}</h2>
        <p class="meta-line">With ${esc(first(o))} · free${o.wants.length ? ` · they're looking for ${esc(o.wants.join(", "))}` : ""}</p>
        ${mine.length ? `<label class="field"><span>You offer</span><select id="offer">${mine.map((m) => `<option value="${m.id}">${esc(m.title)}</option>`).join("")}</select></label>
        <button class="btn accent block" data-action="sendSwap" data-id="${it.id}">Send swap offer</button>` : `<p class="meta-line">Add something to offer first.</p><button class="btn accent block" data-action="list">Add an item</button>`}
        <button class="btn ghost block" data-action="closeAndNext">Not now</button>`);
      return;
    }
    if (u.restricted) { sheet(`<h2 class="sheet-title">Borrowing paused</h2><p>Return your overdue item to borrow again.</p><button class="btn block" data-action="closeSheet">OK</button>`); return; }
    const opts = [it.hours, 2, 4, 24, 72, 168].filter((v, i, a) => v && a.indexOf(v) === i).sort((a, b) => a - b);
    sheet(`<div class="sheet-item"><div class="thumb" ${imgStyle(it)}>${media(it, 24)}</div><div><h2 class="sheet-title">${esc(it.title)}</h2><div class="meta-line">${esc(o.name)} · Verified${ratingOf(o.id) ? " · ★ " + ratingOf(o.id) : ""}</div></div></div>
      <label class="field"><span>Duration</span><select id="dur" data-change="dur" data-id="${it.id}">${opts.map((h) => `<option value="${h}" ${h === it.hours ? "selected" : ""}>${durationLabel(h)}</option>`).join("")}</select></label>
      <div id="price">${priceHtml(it, it.hours)}</div>
      <button class="btn accent block" data-action="sendLoan" data-id="${it.id}">Request</button>
      <p class="fine center">You're only charged at handover.</p>`);
  }
  function priceHtml(it, hours) {
    const u = me(); const fee = it.fee && hours === it.hours ? it.fee : suggestFee(it.value, hours); const pf = platformFeeFor(u);
    return `<div class="price">
      <div class="spread"><span>Lender fee</span><span>${money(fee)}</span></div>
      <div class="spread"><span>Service fee${u.plus ? " · Dibs Club" : ""}</span><span>${u.plus ? "<s>$0.49</s> $0.00" : money(pf)}</span></div>
      <div class="spread total"><span>Total</span><span>${money(fee + pf)}</span></div>
    </div>`;
  }

  function openListing() {
    sheet(`<h2 class="sheet-title">Share an item</h2>
      <label class="photo-drop" id="drop"><input type="file" accept="image/*" capture="environment" id="photo" hidden /><div>${ico("camera", 28)}<br/><b>Add a photo</b><br/><span class="meta-line">We'll draft the listing for you</span></div></label>
      <div id="listing-form"></div>
      <div class="sheet-foot"><button class="link" data-action="manualListing">Enter details manually</button><button class="link" data-action="closeSheet">Cancel</button></div>`);
    $("#photo").addEventListener("change", onPhoto);
  }
  async function onPhoto(e) {
    const file = e.target.files[0]; if (!file) return;
    let dataUrl;
    try { dataUrl = await downscale(file, 640); } catch (_) { toast("Couldn't read that photo. Try a JPG or PNG."); return; }
    $("#drop").style.backgroundImage = `url('${dataUrl}')`; $("#drop").innerHTML = "";
    $("#listing-form").innerHTML = `<p class="meta-line center"><span class="spinner"></span>Drafting your listing…</p>`;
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
      ${source === "ai" ? `<div class="note ai-note">${ico("sparkle", 14)} Drafted by AI. Review before posting.</div>` : (photo ? `<div class="note">AI unavailable. Enter details manually.</div>` : "")}
      ${lowConf ? `<div class="banner warn">Not sure what this is. Please check the title and value.</div>` : ""}
      ${d.prohibited ? `<div class="banner warn">This item may not be allowed${d.prohibited_reason ? ": " + esc(d.prohibited_reason) : ""}.</div>` : ""}
      <label class="field"><span>Title</span><input id="l-title" value="${esc(d.title)}" placeholder="e.g. Steam iron" /></label>
      <label class="field"><span>Category</span><select id="l-cat">${CATEGORIES.map((c) => `<option ${c === d.category ? "selected" : ""}>${c}</option>`).join("")}</select></label>
      <label class="field"><span>Description</span><textarea id="l-desc" rows="2">${esc(d.description)}</textarea></label>
      <div class="row"><label class="field"><span>Condition</span><select id="l-cond"><option>Like new</option><option selected>Good</option><option>Fair</option></select></label>
      <label class="field"><span>Value ($)</span><input id="l-val" type="number" min="1" step="1" value="${(v / 100).toFixed(0)}" data-input="fee" /></label></div>
      <div class="row"><label class="field"><span>Type</span><select id="l-mode" data-change="fee"><option value="borrow">Lend it</option><option value="swap">Swap it</option></select></label>
      <label class="field"><span>Max loan</span><select id="l-hours" data-change="fee">${[2, 4, 24, 72, 168].map((h) => `<option value="${h}" ${h === 24 ? "selected" : ""}>${durationLabel(h)}</option>`).join("")}</select></label></div>
      <div id="fee-box"></div>
      <input type="hidden" id="l-photo" value="${photo ? "1" : ""}" />
      <button class="btn accent block" data-action="publish">Post</button>`;
    $("#listing-form")._photo = photo;
    $("#listing-form")._ai = source === "ai";
    updateFee();
  }
  function updateFee() {
    const box = $("#fee-box"); if (!box) return;
    const val = Math.round(parseFloat($("#l-val").value || "0") * 100);
    const mode = $("#l-mode").value; const hours = +$("#l-hours").value;
    if (val > VALUE_CAP) { box.innerHTML = `<div class="banner warn">Items over $50 can't be listed yet.</div>`; return; }
    if (mode === "swap") { box.innerHTML = `<div class="note">Swaps are free.</div>`; return; }
    const fee = suggestFee(val, hours);
    box.innerHTML = `<label class="field"><span>Fee ($) <em class="hint" title="2.5% of value × √days, $1 minimum, max 20% of value">Suggested ${money(fee)}</em></span><input id="l-fee" type="number" step="0.25" min="0.25" value="${(fee / 100).toFixed(2)}" /></label>`;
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
    save(); closeSheet(); toast("Posted"); render();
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
    sheet(`<img class="mark center-block" src="assets/mark-share.png" alt="" /><h2 class="sheet-title center">Rate ${others.map((p) => esc(first(user(p)))).join(" & ")}</h2>
      <div class="stars" id="stars">${[1, 2, 3, 4, 5].map((n) => `<button data-action="star" data-n="${n}" class="${n <= 5 ? "on" : ""}">★</button>`).join("")}</div>
      <label class="field"><span>Comment</span><input id="r-comment" placeholder="Optional" /></label>
      <button class="btn accent block" data-action="submitRating" data-id="${exId}">Submit</button>`);
    $("#stars").dataset.score = 5;
  }

  // ---------- Events ----------
  document.addEventListener("click", async (ev) => {
    const el = ev.target.closest("[data-action]");
    if (!el) return;
    if (el.dataset.action === "closeSheet" && el.classList.contains("backdrop") && ev.target !== el) return;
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
      case "cat": discoverCat = el.dataset.c === "All" ? "" : el.dataset.c; deck = { items: [], idx: 0 }; render(); break;
      case "open": openRequest(id); break;
      case "want": { const c = document.querySelector(".card.top"); if (c) openRequest(c.dataset.id); break; }
      case "resetDeck": deck.idx = 0; render(); break;
      case "closeSheet": closeSheet(); break;
      case "closeAndNext": closeSheet(); nextCard(); break;
      case "sendLoan": { const h = +$("#dur").value; createLoan(id, h); closeSheet(); deck.idx += 1; toast("Request sent"); tab = "exchanges"; render(); break; }
      case "sendSwap": { createSwap(id, $("#offer").value); closeSheet(); toast("Swap offer sent"); tab = "exchanges"; render(); break; }
      case "saveNeed": S.needs.push({ id: uid("n"), user: S.me, text: deck.title, status: "open" }); save(); toast("Request saved"); break;
      case "list": closeSheet(); openListing(); break;
      case "manualListing": listingForm({ title: "", category: "Other", description: "", estimated_value_cents: 2000 }, "fallback", null); break;
      case "publish": publish(); break;
      case "ex": act(id, el.dataset.a); break;
      case "switchTo": S.me = id; save(); toast("Switched to " + first(user(id))); render(); break;
      case "proposeCircle": { const c = JSON.parse(el.dataset.c); createCircle(c); toast(c.kind === "circle" ? "Circle proposed to everyone" : "Swap offered"); tab = "exchanges"; render(); break; }
      case "rmWant": me().wants.splice(+el.dataset.i, 1); save(); render(); break;
      case "rate": openRate(id); break;
      case "star": { const n = +el.dataset.n; $("#stars").dataset.score = n; document.querySelectorAll("#stars button").forEach((b, i) => b.classList.toggle("on", i < n)); break; }
      case "submitRating": {
        const e = S.exchanges.find((x) => x.id === id); const score = +$("#stars").dataset.score;
        participants(e).filter((p) => p !== S.me).forEach((p) => S.ratings.push({ ex: id, author: S.me, recipient: p, score, comment: $("#r-comment").value }));
        save(); closeSheet(); toast("Thanks for rating"); render(); break;
      }
      case "topup": me().wallet += 1000; save(); toast("Added $10 (simulated)"); render(); break;
      case "togglePlus": { const u = me(); u.plus = !u.plus; if (!u.plus) u.plusFree = false; save(); toast(u.plus ? "Welcome to Dibs Club (simulated). Platform fees waived" : "Left Dibs Club"); render(); break; }
      case "reset": sheet(`<h2 class="sheet-title">Reset demo?</h2><p class="meta-line">Clears wallets, activity and new listings, and restores the demo students.</p><div class="row" style="margin-top:14px"><button class="btn ghost" data-action="closeSheet">Cancel</button><button class="btn accent" data-action="doReset">Reset</button></div>`); break;
      case "doReset": { const keep = S.me; S = seed(); S.me = keep && S.users.some((x) => x.id === keep) ? keep : null; save(); deck = { items: [], idx: 0 }; tab = "home"; closeSheet(); render(); toast("Demo reset"); break; }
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
