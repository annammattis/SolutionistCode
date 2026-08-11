import { useState, useEffect, useRef } from "react";
import Papa from "papaparse";
//
// SOLUTIONIST · Production-to-distribution commodity platform
// Cultivation batches → lab testing → packaged inventory →
// anonymous market lots → negotiation → acceptance → Metrc
// manifest → transit → intake → settlement, with end-to-end
// batch traceability. Members-only, walled profiles.
// All state persists via window.storage (key: canex-v3)
//
const T = {
  ink: "#F4F6F8",
  panel: "#FFFFFF",
  panel2: "#EEF1F5",
  line: "#DCE1E8",
  amber: "#166E4F",
  up: "#15803D",
  down: "#C2261F",
  warn: "#B45309",
  text: "#161B22",
  mut: "#525C69",
  mut2: "#828C9A",
  paper: "#FDFCF8",
  paperInk: "#161B22",
};
const mono = "'IBM Plex Mono', ui-monospace, Menlo, monospace";
const disp = "'Inter', system-ui, sans-serif";
const KEY = "solutionist-v1";
const LEGACY_KEY = "canex-v4";
const PROD_STAGES = [
  "Vegetative",
  "Flowering",
  "Harvest & Dry",
  "Lab Testing",
  "Packaged",
];
// State regulatory profiles — every trade is governed by the rules
// of the state where the product sits. No cross-border matching.
const RULES = {
  NY: {
    regulator: "NY Office of Cannabis Management (OCM)",
    tts: "Metrc",
    ttsLong: "Metrc (NY official seed-to-sale system)",
    cite: "9 NYCRR Ch. II adult-use regulations · Metrc integration mandatory for all licensees (since Dec 17, 2025)",
    testing:
      "COA from an OCM-permitted laboratory — labs report testing data directly to Metrc",
    transport:
      "Transport by a licensed distributor or licensee with distribution authorization",
  },
  NJ: {
    regulator: "NJ Cannabis Regulatory Commission (CRC)",
    tts: "Metrc",
    ttsLong: "Metrc (NJ official track-and-trace)",
    cite: "N.J.A.C. 17:30 personal-use cannabis rules",
    testing:
      "COA from a CRC-licensed testing laboratory required before transfer",
    transport:
      "Transport by a licensed Class 4 distributor or permitted carrier",
  },
};
const rulesFor = (state) => RULES[state] || RULES.NY;
const CATS = ["Flower", "Fresh Frozen", "Trim", "Biomass"];
const EXT_CATS = ["Crude Oil", "Distillate", "Live Resin", "Isolate"];
const ALL_CATS = [...CATS, ...EXT_CATS];
const PAY_TERMS = ["COD", "Net 15", "Net 30", "50% deposit / 50% on intake"];
const TIERS = {
  Standard: {
    price: 499,
    desc: "List & trade · 10 active lots · standard settlement",
  },
  Pro: {
    price: 1499,
    desc: "Unlimited lots · priority matching · API export · dedicated desk",
  },
};
const STATUSES = [
  "offer",
  "accepted",
  "manifested",
  "transit",
  "received",
  "closed",
];
const SHORT = {
  offer: "OFFER",
  accepted: "ACCEPTED",
  manifested: "MANIFESTED",
  transit: "TRANSIT",
  received: "RECEIVED",
  closed: "CLOSED",
};
const STATUS_LABEL = {
  offer: "OFFER / NEGOTIATION",
  accepted: "ACCEPTED — PREP",
  manifested: "MANIFESTED",
  transit: "IN TRANSIT",
  received: "RECEIVED",
  closed: "CLOSED",
  rejected: "REJECTED",
};
const fmt0 = (n) => Number(n).toLocaleString("en-US");
const fmt = (n, d = 2) =>
  Number(n).toLocaleString("en-US", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
const ts = () =>
  new Date().toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
const uid = (p) =>
  p + "-" + Math.random().toString(36).slice(2, 7).toUpperCase();
const metrcTag = () =>
  "1A4FF0100000220" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0");
const manifestNum = () => String(Math.floor(1e9 + Math.random() * 9e9));
const ROLE_TAG = {
  cultivator: "CULT",
  processor: "PROC",
  buyer: "BUY",
  distributor: "DIST",
};
const handleFor = (role, state) =>
  `${state}-${ROLE_TAG[role] || "MBR"}-${Math.floor(
    1000 + Math.random() * 9000
  )}`;
function makePackages(lbs) {
  const pkgs = [];
  let rem = lbs;
  while (rem > 0) {
    const net = Math.min(100, rem);
    pkgs.push({ tag: metrcTag(), net, gross: +(net * 1.02 + 1.5).toFixed(1) });
    rem -= net;
  }
  return pkgs;
}
// ── Seed world: three pre-registered members + live lots + one deal ──
const A1 = {
  id: "AC-CULT1",
  handle: "NY-CULT-7741",
  role: "cultivator",
  name: "Hudson Valley Organics LLC",
  lic: "OCM-CULT-23-000114",
  state: "NY",
  premises: "412 Route 9W, Kingston NY",
  tier: "Pro",
  joined: "Feb 2026",
  stats: { trades: 31, lbs: 8420, fillRate: 98 },
  payments: {
    methods: [
      {
        id: "PM-A1B",
        type: "ach",
        label: "M&T Business Checking",
        last4: "4417",
        verified: true,
      },
      {
        id: "PM-A1C",
        type: "crypto",
        label: "USDC Wallet",
        last4: "0x9f…e2A1",
        verified: true,
      },
    ],
    defaultId: "PM-A1B",
    payoutId: "PM-A1B",
  },
};
const A2 = {
  id: "AC-BUY1",
  handle: "NY-BUY-2208",
  role: "buyer",
  name: "Solutionist Distribution LLC",
  lic: "OCM-DIST-24-000388",
  state: "NY",
  premises: "88 Atlantic Ave, Brooklyn NY",
  tier: "Pro",
  joined: "Jan 2026",
  stats: { trades: 47, lbs: 15200, fillRate: 96 },
  payments: {
    methods: [
      {
        id: "PM-A2B",
        type: "ach",
        label: "Chase Operating Acct",
        last4: "8830",
        verified: true,
      },
      {
        id: "PM-A2A",
        type: "applepay",
        label: "Apple Pay — Business",
        last4: "",
        verified: true,
      },
    ],
    defaultId: "PM-A2B",
    payoutId: "PM-A2B",
  },
};
const A3 = {
  id: "AC-BUY2",
  handle: "NY-PROC-5519",
  role: "processor",
  name: "Empire Extracts Mfg Corp",
  lic: "OCM-PROC-23-000071",
  state: "NY",
  premises: "31 Mill St, Hudson NY",
  tier: "Standard",
  joined: "Apr 2026",
  stats: { trades: 12, lbs: 6100, fillRate: 92 },
  payments: {
    methods: [
      {
        id: "PM-A3B",
        type: "ach",
        label: "Valley Bank Checking",
        last4: "2291",
        verified: true,
      },
    ],
    defaultId: "PM-A3B",
    payoutId: "PM-A3B",
  },
};
const A4 = {
  id: "AC-HAUL1",
  handle: "NY-DIST-3307",
  role: "distributor",
  name: "Empire State Logistics LLC",
  lic: "OCM-DIST-24-000412",
  state: "NY",
  premises: "9 Freight Way, Albany NY",
  tier: "Standard",
  joined: "May 2026",
  stats: { trades: 0, lbs: 4100, fillRate: 100 },
  payments: {
    methods: [
      {
        id: "PM-A4B",
        type: "ach",
        label: "Citizens Fleet Acct",
        last4: "5512",
        verified: true,
      },
    ],
    defaultId: "PM-A4B",
    payoutId: "PM-A4B",
  },
};
const SEED_BATCHES = [
  {
    id: "B-26-041",
    ownerId: A1.id,
    product: "Indoor Flower — Grade A",
    cat: "Flower",
    grade: "≥27% THC · hand-trim",
    started: "Apr 12",
    stage: 1,
    estLbs: 260,
    lbs: 0,
    coa: "—",
    coaId: "—",
    converted: null,
    room: "Flower Rm 3",
    log: [
      { at: "Apr 12 08:00", ev: "Batch started — 420 plants, Flower Rm 3" },
      { at: "May 18 09:10", ev: "Flipped to flowering, 12/12 cycle" },
    ],
  },
  {
    id: "B-26-038",
    ownerId: A1.id,
    product: "Greenhouse Flower",
    cat: "Flower",
    grade: "Mixed-light · machine-trim",
    started: "Mar 02",
    stage: 3,
    estLbs: 450,
    lbs: 412,
    coa: "Pending lab",
    coaId: "—",
    converted: null,
    room: "GH-2",
    log: [
      { at: "Mar 02 07:30", ev: "Batch started — GH-2, 800 plants" },
      { at: "May 26 06:00", ev: "Harvested — wet weight in, hang-dry started" },
      {
        at: "Jun 06 10:15",
        ev: "Dry/cure complete — 412 lb actual yield (vs 450 est)",
      },
      { at: "Jun 08 11:00", ev: "Samples pulled & submitted to licensed lab" },
    ],
  },
  {
    id: "B-26-0511",
    ownerId: A1.id,
    product: "Indoor Flower — Grade B",
    cat: "Flower",
    grade: "20–24% THC · machine-trim",
    started: "Feb 20",
    stage: 4,
    estLbs: 360,
    lbs: 340,
    coa: "Passed",
    coaId: "LAB-NY-88407",
    converted: "LOT-A102",
    room: "Flower Rm 1",
    log: [
      { at: "Feb 20 08:00", ev: "Batch started — Flower Rm 1" },
      { at: "May 11 06:30", ev: "Harvested — hang-dry started" },
      { at: "May 24 14:00", ev: "Cure complete — 340 lb actual yield" },
      {
        at: "May 29 16:20",
        ev: "COA passed — LAB-NY-88407 (potency 22.4%, all screens clear)",
      },
      {
        at: "Jun 02 09:00",
        ev: "Packaged & Metrc-tagged · listed on market as LOT-A102",
      },
    ],
  },
];
const SEED_LOTS = [
  {
    id: "LOT-A101",
    ownerId: A1.id,
    batchRef: null,
    product: "Indoor Flower — Grade A",
    cat: "Flower",
    grade: "≥27% THC · hand-trim",
    batch: "HVO-26-0518-A",
    harvest: "May 2026",
    lbs: 220,
    ask: 2450,
    minLbs: 25,
    coa: "Passed",
    coaId: "LAB-NY-88421",
    payTerms: "Net 15",
    listed: "Jun 02",
  },
  {
    id: "LOT-A102",
    ownerId: A1.id,
    batchRef: "B-26-0511",
    product: "Indoor Flower — Grade B",
    cat: "Flower",
    grade: "20–24% THC · machine-trim",
    batch: "HVO-26-0511-B",
    harvest: "May 2026",
    lbs: 340,
    ask: 1590,
    minLbs: 50,
    coa: "Passed",
    coaId: "LAB-NY-88407",
    payTerms: "Net 15",
    listed: "Jun 02",
  },
  {
    id: "LOT-A103",
    ownerId: A1.id,
    batchRef: null,
    product: "Fresh Frozen — Whole Plant",
    cat: "Fresh Frozen",
    grade: "−20°C chain · live resin grade",
    batch: "HVO-26-0530-F",
    harvest: "May 2026",
    lbs: 800,
    ask: 305,
    minLbs: 100,
    coa: "Passed",
    coaId: "LAB-NY-88433",
    payTerms: "COD",
    listed: "Jun 05",
  },
  {
    id: "LOT-A104",
    ownerId: A1.id,
    batchRef: null,
    product: "Trim — Bucked",
    cat: "Trim",
    grade: "≤8% THC · extraction",
    batch: "HVO-26-0511-T",
    harvest: "May 2026",
    lbs: 1200,
    ask: 132,
    minLbs: 200,
    coa: "Pending lab",
    coaId: "—",
    payTerms: "Net 30",
    listed: "Jun 07",
  },
];
const SEED_DEALS = [
  {
    id: "DL-7KQ2M",
    lotId: "LOT-A102",
    sellerId: A1.id,
    buyerId: A3.id,
    snap: {
      product: "Indoor Flower — Grade B",
      batch: "HVO-26-0511-B",
      cat: "Flower",
    },
    status: "offer",
    thread: [
      {
        by: "buyer",
        price: 1480,
        lbs: 200,
        window: "Jun 16–18",
        payTerms: "Net 30",
        note: "Standing monthly order if quality holds.",
        at: "Jun 08 14:22",
      },
      {
        by: "seller",
        price: 1545,
        lbs: 200,
        window: "Jun 16–18",
        payTerms: "Net 15",
        note: "Volume works. Net 15 at this price.",
        at: "Jun 08 16:40",
      },
    ],
    manifest: null,
    prep: { weighed: false, coaAttached: false, transporterBooked: false },
    transporter: { name: "", lic: "", driver: "", vehicle: "", depart: "" },
    intake: {
      manifestVerified: false,
      sealsIntact: false,
      receivedLbs: "",
      signed: false,
    },
    log: [
      {
        at: "Jun 08 14:22",
        ev: "Offer received from NY-PROC-5519 — 200 lb @ $1,480 (Net 30)",
      },
      {
        at: "Jun 08 16:40",
        ev: "Counter sent by NY-CULT-7741 — $1,545 (Net 15)",
      },
    ],
  },
];
const SEED_PRINTS = [
  {
    id: "PR-001",
    at: "May 14 11:02",
    seq: 1,
    cat: "Flower",
    code: "IFL-A",
    product: "Indoor Flower — Grade A",
    state: "NY",
    lbs: 50,
    price: 2410,
    sellerId: A1.id,
    buyerId: A2.id,
  },
  {
    id: "PR-002",
    at: "May 16 15:40",
    seq: 2,
    cat: "Biomass",
    code: "BIO",
    product: "Biomass — Extraction",
    state: "NY",
    lbs: 400,
    price: 86,
    sellerId: A1.id,
    buyerId: A3.id,
  },
  {
    id: "PR-003",
    at: "May 19 10:15",
    seq: 3,
    cat: "Flower",
    code: "IFL-B",
    product: "Indoor Flower — Grade B",
    state: "NY",
    lbs: 120,
    price: 1570,
    sellerId: A1.id,
    buyerId: A3.id,
  },
  {
    id: "PR-004",
    at: "May 21 13:22",
    seq: 4,
    cat: "Fresh Frozen",
    code: "FFZ",
    product: "Fresh Frozen — Whole Plant",
    state: "NY",
    lbs: 200,
    price: 298,
    sellerId: A1.id,
    buyerId: A2.id,
  },
  {
    id: "PR-005",
    at: "May 23 09:48",
    seq: 5,
    cat: "Flower",
    code: "IFL-A",
    product: "Indoor Flower — Grade A",
    state: "NY",
    lbs: 75,
    price: 2438,
    sellerId: A1.id,
    buyerId: A2.id,
  },
  {
    id: "PR-006",
    at: "May 27 16:05",
    seq: 6,
    cat: "Trim",
    code: "TRM",
    product: "Trim — Bucked",
    state: "NY",
    lbs: 300,
    price: 131,
    sellerId: A1.id,
    buyerId: A3.id,
  },
  {
    id: "PR-007",
    at: "May 29 12:30",
    seq: 7,
    cat: "Flower",
    code: "IFL-B",
    product: "Indoor Flower — Grade B",
    state: "NY",
    lbs: 90,
    price: 1585,
    sellerId: A1.id,
    buyerId: A2.id,
  },
  {
    id: "PR-008",
    at: "Jun 02 14:11",
    seq: 8,
    cat: "Fresh Frozen",
    code: "FFZ",
    product: "Fresh Frozen — Whole Plant",
    state: "NY",
    lbs: 350,
    price: 304,
    sellerId: A1.id,
    buyerId: A3.id,
  },
  {
    id: "PR-009",
    at: "Jun 04 10:55",
    seq: 9,
    cat: "Flower",
    code: "IFL-A",
    product: "Indoor Flower — Grade A",
    state: "NY",
    lbs: 60,
    price: 2452,
    sellerId: A1.id,
    buyerId: A3.id,
  },
  {
    id: "PR-010",
    at: "Jun 06 15:20",
    seq: 10,
    cat: "Biomass",
    code: "BIO",
    product: "Biomass — Extraction",
    state: "NY",
    lbs: 600,
    price: 84,
    sellerId: A1.id,
    buyerId: A2.id,
  },
  {
    id: "PR-011",
    at: "Jun 09 11:42",
    seq: 11,
    cat: "Flower",
    code: "IFL-B",
    product: "Indoor Flower — Grade B",
    state: "NY",
    lbs: 150,
    price: 1602,
    sellerId: A1.id,
    buyerId: A2.id,
  },
  {
    id: "PR-012",
    at: "Jun 10 16:08",
    seq: 12,
    cat: "Trim",
    code: "TRM",
    product: "Trim — Bucked",
    state: "NY",
    lbs: 250,
    price: 134,
    sellerId: A1.id,
    buyerId: A3.id,
  },
];
const SEED_DEAL2 = {
  id: "DL-9XT4P",
  lotId: "LOT-A103",
  sellerId: A1.id,
  buyerId: A2.id,
  snap: {
    product: "Fresh Frozen — Whole Plant",
    batch: "HVO-26-0530-F",
    cat: "Fresh Frozen",
  },
  status: "accepted",
  thread: [
    {
      by: "buyer",
      price: 300,
      lbs: 300,
      window: "Jun 15–17",
      payTerms: "COD",
      note: "",
      at: "Jun 09 10:05",
    },
  ],
  manifest: null,
  prep: { weighed: true, coaAttached: true, transporterBooked: false },
  transporter: { name: "", lic: "", driver: "", vehicle: "", depart: "" },
  intake: {
    manifestVerified: false,
    sealsIntact: false,
    receivedLbs: "",
    signed: false,
  },
  log: [
    {
      at: "Jun 09 10:05",
      ev: "Offer submitted by NY-BUY-2208 — 300 lb @ $300.00 (COD)",
    },
    {
      at: "Jun 09 11:30",
      ev: "Terms accepted by NY-CULT-7741 — 300 lb @ $300.00/lb, COD, deliver Jun 15–17. Identities disclosed for compliance docs. Escrow opened: $90,000",
    },
    {
      at: "Jun 09 14:00",
      ev: "Funded order posted to the Load Board — pickup Jun 15–17, carrier rate $850",
    },
  ],
};
SEED_DEALS.push(SEED_DEAL2);
const SEED_LOADS = [
  {
    id: "LD-0144",
    dealId: "DL-9XT4P",
    postedAt: "Jun 09 14:00",
    state: "NY",
    originArea: "Kingston, NY",
    destArea: "Brooklyn, NY",
    product: "Fresh Frozen — Whole Plant",
    lbs: 300,
    window: "Jun 15–17",
    rate: 850,
    status: "open",
    carrierId: null,
    driver: "",
    vehicle: "",
  },
];
const SEED_SPECS = [
  {
    id: "SP-201",
    ownerId: A2.id,
    side: "buy",
    cat: "Flower",
    tier: "Indoor — Grade A",
    thcMin: 25,
    priceLimit: 2400,
    lbs: 500,
    state: "NY",
    coaReq: true,
    window: "Jun 20–30",
    recurring: "Monthly",
    active: true,
    created: "Jun 07",
  },
  {
    id: "SP-202",
    ownerId: A3.id,
    side: "buy",
    cat: "Trim",
    tier: "Any",
    thcMin: 0,
    priceLimit: 140,
    lbs: 1000,
    state: "NY",
    coaReq: true,
    window: "Jun 15–25",
    recurring: "Weekly",
    active: true,
    created: "Jun 08",
  },
  {
    id: "SP-203",
    ownerId: A3.id,
    side: "buy",
    cat: "Biomass",
    tier: "Any",
    thcMin: 0,
    priceLimit: 90,
    lbs: 2000,
    state: "NY",
    coaReq: false,
    window: "Flexible",
    recurring: "Monthly",
    active: true,
    created: "Jun 08",
  },
  {
    id: "SP-101",
    ownerId: A1.id,
    side: "sell",
    cat: "Fresh Frozen",
    tier: "Any",
    thcMin: 0,
    priceLimit: 295,
    lbs: 500,
    state: "NY",
    coaReq: true,
    window: "Jul 2026",
    recurring: "Monthly",
    active: true,
    created: "Jun 09",
  },
];
const SEED_FUTURES = [
  {
    id: "FX-310",
    ownerId: A1.id,
    side: "sell",
    cat: "Flower",
    tier: "Indoor — Grade A",
    lbs: 200,
    price: 2350,
    month: "Sep 2026",
    state: "NY",
    status: "open",
    created: "Jun 06",
  },
  {
    id: "FX-311",
    ownerId: A3.id,
    side: "buy",
    cat: "Biomass",
    tier: "Any",
    lbs: 1000,
    price: 80,
    month: "Aug 2026",
    state: "NY",
    status: "open",
    created: "Jun 08",
  },
];
const SEED_AGENT = {
  epochs: 3,
  samples: 12,
  accuracy: 87.4,
  window: 3,
  lastRun: "Jun 10 09:00",
  lastEpochMs: Date.now() - 5 * 3600 * 1000, // last self-test 5h ago
  history: [
    { at: "Jun 09 08:00", epochs: 1, accuracy: 84.1, samples: 10 },
    { at: "Jun 09 16:00", epochs: 2, accuracy: 86.0, samples: 11 },
    { at: "Jun 10 09:00", epochs: 3, accuracy: 87.4, samples: 12 },
  ],
};
const FRESH = {
  accounts: [A1, A2, A3, A4],
  sessionId: null,
  batches: SEED_BATCHES,
  lots: SEED_LOTS,
  deals: SEED_DEALS,
  prints: SEED_PRINTS,
  loads: SEED_LOADS,
  specs: SEED_SPECS,
  futures: SEED_FUTURES,
  contracts: [],
  agent: SEED_AGENT,
  ui: { introSeen: {} },
};
async function loadState() {
  try {
    const r = await window.storage.get(KEY);
    if (r && r.value) return JSON.parse(r.value);
  } catch (e) {
    /* not yet saved under new key */
  }
  try {
    const r = await window.storage.get(LEGACY_KEY);
    if (r && r.value) return JSON.parse(r.value);
  } catch (e) {
    /* no legacy data */
  }
  return null;
}
async function persist(s) {
  try {
    await window.storage.set(KEY, JSON.stringify(s));
  } catch (e) {
    console.error("save failed", e);
  }
}
//
export default function Solutionist() {
  const [data, setData] = useState(FRESH);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState("MARKET");
  const [openDeal, setOpenDeal] = useState(null);
  const [manifestView, setManifestView] = useState(null);
  const [offerOn, setOfferOn] = useState(null);
  const [dealFilter, setDealFilter] = useState("ALL");
  const [isMobile, setIsMobile] = useState(false);
  const saveTimer = useRef(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const trainRef = useRef(null);
  useEffect(() => {
    const id = setInterval(() => {
      const a = dataRef.current.agent;
      if (
        a &&
        Date.now() - (a.lastEpochMs || 0) > 8 * 3600 * 1000 &&
        trainRef.current
      )
        trainRef.current();
    }, 30000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 700px)");
    const upd = () => setIsMobile(mq.matches);
    upd();
    mq.addEventListener("change", upd);
    return () => mq.removeEventListener("change", upd);
  }, []);
  useEffect(() => {
    (async () => {
      const s = await loadState();
      if (s && s.accounts && s.batches)
        setData({
          ...s,
          accounts: s.accounts.map((a) =>
            a.payments
              ? a
              : {
                  ...a,
                  payments: { methods: [], defaultId: null, payoutId: null },
                }
          ),
          prints: s.prints || SEED_PRINTS,
          loads: s.loads || SEED_LOADS,
          specs: s.specs || SEED_SPECS,
          futures: s.futures || SEED_FUTURES,
          contracts: s.contracts || [],
          agent: s.agent
            ? {
                ...SEED_AGENT,
                ...s.agent,
                history: s.agent.history || SEED_AGENT.history,
                lastEpochMs:
                  s.agent.lastEpochMs || Date.now() - 5 * 3600 * 1000,
              }
            : SEED_AGENT,
          ui: s.ui || { introSeen: {} },
        });
      setLoaded(true);
    })();
  }, []);
  function commit(next) {
    setData(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persist(next), 400);
  }
  const me = data.accounts.find((a) => a.id === data.sessionId) || null;
  const acct = (id) => data.accounts.find((a) => a.id === id) || {};
  const mutDeal = (id, fn) =>
    commit({
      ...data,
      deals: data.deals.map((d) => (d.id === id ? fn(d) : d)),
    });
  const log = (d, ev) => ({ ...d, log: [...d.log, { at: ts(), ev }] });
  const cur = (d) => d.thread[d.thread.length - 1];
  // ── Membership ──
  function register(f) {
    const a = {
      id: uid("AC"),
      handle: handleFor(f.role, f.state),
      role: f.role,
      name: f.name,
      lic: f.lic,
      state: f.state,
      premises: f.premises,
      tier: f.tier,
      joined: "Jun 2026",
      stats: { trades: 0, lbs: 0, fillRate: 100 },
    };
    commit({ ...data, accounts: [...data.accounts, a], sessionId: a.id });
    setTab("PORTAL");
  }
  const signIn = (id) => {
    acct(id);
    commit({ ...data, sessionId: id });
    setTab("PORTAL");
  };
  const signOut = () => commit({ ...data, sessionId: null });
  const resetAll = () => {
    commit(FRESH);
    setOpenDeal(null);
    setManifestView(null);
  };
  // ── Payments / wallet ──
  const mutMe = (fn) =>
    commit({
      ...data,
      accounts: data.accounts.map((a) => (a.id === me.id ? fn(a) : a)),
    });
  function addMethod(m) {
    const pm = { id: uid("PM"), verified: m.type !== "ach", ...m };
    mutMe((a) => {
      const methods = [...a.payments.methods, pm];
      return {
        ...a,
        payments: {
          ...a.payments,
          methods,
          defaultId: a.payments.defaultId || pm.id,
          payoutId: a.payments.payoutId || pm.id,
        },
      };
    });
  }
  const verifyMethod = (id) =>
    mutMe((a) => ({
      ...a,
      payments: {
        ...a.payments,
        methods: a.payments.methods.map((m) =>
          m.id === id ? { ...m, verified: true } : m
        ),
      },
    }));
  const removeMethod = (id) =>
    mutMe((a) => ({
      ...a,
      payments: {
        ...a.payments,
        methods: a.payments.methods.filter((m) => m.id !== id),
        defaultId: a.payments.defaultId === id ? null : a.payments.defaultId,
        payoutId: a.payments.payoutId === id ? null : a.payments.payoutId,
      },
    }));
  const setDefaultMethod = (id) =>
    mutMe((a) => ({ ...a, payments: { ...a.payments, defaultId: id } }));
  const setPayoutMethod = (id) =>
    mutMe((a) => ({ ...a, payments: { ...a.payments, payoutId: id } }));
  // ── Criteria specs ──
  function addSpec(f) {
    commit({
      ...data,
      specs: [
        {
          id: uid("SP"),
          ownerId: me.id,
          state: me.state,
          active: true,
          created: ts().split(" ").slice(0, 2).join(" "),
          ...f,
        },
        ...data.specs,
      ],
    });
  }
  const toggleSpec = (id) =>
    commit({
      ...data,
      specs: data.specs.map((x) =>
        x.id === id ? { ...x, active: !x.active } : x
      ),
    });
  const removeSpec = (id) =>
    commit({ ...data, specs: data.specs.filter((x) => x.id !== id) });
  const repriceLot = (id, ask) =>
    commit({
      ...data,
      lots: data.lots.map((l) =>
        l.id === id ? { ...l, ask: Math.round(ask * 100) / 100 } : l
      ),
    });
  const updateSpec = (id, patch) =>
    commit({
      ...data,
      specs: data.specs.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    });
  function runAgentAction(a) {
    if (a.type === "reprice") repriceLot(a.lotId, a.ask);
    else if (a.type === "offer") makeOffer(a.lot, a.f);
    else if (a.type === "spec") updateSpec(a.id, a.patch);
    else if (a.type === "jump") jump(a.tab, a.deal);
  }
  // ── Futures: post + automatic cross-matching by the agent ──
  function postFuture(f) {
    const fx = {
      id: uid("FX"),
      ownerId: me.id,
      state: me.state,
      status: "open",
      created: ts().split(" ").slice(0, 2).join(" "),
      ...f,
    };
    let futures = [...data.futures];
    let contracts = [...data.contracts];
    const opp = futures.find(
      (o) =>
        o.status === "open" &&
        o.side !== fx.side &&
        o.cat === fx.cat &&
        o.month === fx.month &&
        o.state === fx.state &&
        o.ownerId !== fx.ownerId &&
        (o.tier === "Any" || fx.tier === "Any" || o.tier === fx.tier) &&
        (fx.side === "buy" ? fx.price >= o.price : o.price >= fx.price)
    );
    if (opp) {
      const lbs = Math.min(fx.lbs, opp.lbs);
      const price = Math.round(((fx.price + opp.price) / 2) * 100) / 100;
      const buySide = fx.side === "buy" ? fx : opp;
      const sellSide = fx.side === "sell" ? fx : opp;
      contracts = [
        {
          id: uid("FC"),
          cat: fx.cat,
          tier: fx.tier === "Any" ? opp.tier : fx.tier,
          lbs,
          price,
          month: fx.month,
          state: fx.state,
          buyerId: buySide.ownerId,
          sellerId: sellSide.ownerId,
          status: "open",
          dealId: null,
          matchedAt: ts(),
        },
        ...contracts,
      ];
      futures = futures.map((o) =>
        o.id === opp.id
          ? o.lbs - lbs > 0
            ? { ...o, lbs: o.lbs - lbs }
            : { ...o, status: "matched", lbs: 0 }
          : o
      );
      if (fx.lbs - lbs > 0)
        futures = [{ ...fx, lbs: fx.lbs - lbs }, ...futures];
    } else {
      futures = [fx, ...futures];
    }
    commit({ ...data, futures, contracts });
  }
  const cancelFuture = (id) =>
    commit({
      ...data,
      futures: data.futures.filter((x) => x.id !== id || x.ownerId !== me.id),
    });
  function deliverContract(c) {
    const deal = {
      id: uid("DL"),
      lotId: null,
      sellerId: c.sellerId,
      buyerId: c.buyerId,
      snap: {
        product: `${c.tier !== "Any" ? c.tier + " " : ""}${c.cat} — Futures ${
          c.id
        }`,
        batch: c.id,
        cat: c.cat,
      },
      status: "accepted",
      thread: [
        {
          by: "buyer",
          price: c.price,
          lbs: c.lbs,
          window: c.month,
          payTerms: "COD",
          note: `Physical delivery of futures contract ${c.id} at locked price`,
          at: ts(),
        },
      ],
      manifest: null,
      prep: { weighed: false, coaAttached: false, transporterBooked: false },
      transporter: { name: "", lic: "", driver: "", vehicle: "", depart: "" },
      intake: {
        manifestVerified: false,
        sealsIntact: false,
        receivedLbs: "",
        signed: false,
      },
      log: [
        {
          at: c.matchedAt,
          ev: `Futures contract ${c.id} matched by Agent — ${fmt0(c.lbs)} lb
${c.cat} @ $${fmt(c.price)}/lb for ${c.month} delivery`,
        },
        {
          at: ts(),
          ev: `Delivery initiated at locked price. Escrow opened: $${fmt0(
            Math.round(c.lbs * c.price)
          )}. Standard fulfillment pipeline engaged.`,
        },
      ],
    };
    commit({
      ...data,
      deals: [deal, ...data.deals],
      contracts: data.contracts.map((x) =>
        x.id === c.id ? { ...x, status: "delivering", dealId: deal.id } : x
      ),
    });
    setTab("DIST");
    setOpenDeal(deal.id);
  }
  // ── Agent calibration: backtest the engine against the settled tape ──
  function trainAgent() {
    const res = backtestEngine(data.prints);
    const epochs = (data.agent.epochs || 0) + 1;
    const entry = {
      at: ts(),
      epochs,
      accuracy: res.accuracy,
      samples: res.samples,
    };
    commit({
      ...data,
      agent: {
        ...data.agent,
        epochs,
        samples: res.samples,
        accuracy: res.accuracy,
        window: res.window,
        lastRun: ts(),
        lastEpochMs: Date.now(),
        history: [...(data.agent.history || []), entry].slice(-10),
      },
    });
  }
  trainRef.current = trainAgent;
  // ── Load board (carrier transport marketplace) ──
  function postLoad(deal, f) {
    const t = cur(deal);
    const seller = acct(deal.sellerId);
    const buyer = acct(deal.buyerId);
    const ld = {
      id: uid("LD"),
      dealId: deal.id,
      postedAt: ts(),
      state: seller.state || "NY",
      originArea:
        (seller.premises || "").split(",").slice(-2).join(",").trim() ||
        seller.state,
      destArea:
        (buyer.premises || "").split(",").slice(-2).join(",").trim() ||
        buyer.state,
      product: deal.snap.product,
      lbs: t.lbs,
      window: f.window,
      rate: Math.max(0, +f.rate || 0),
      status: "open",
      carrierId: null,
      driver: "",
      vehicle: "",
    };
    const deals = data.deals.map((d) =>
      d.id === deal.id
        ? log(
            d,
            `Funded order posted to the Load Board — pickup ${
              f.window
            }, carrier rate
$${fmt0(ld.rate)}`
          )
        : d
    );
    commit({ ...data, deals, loads: [ld, ...data.loads] });
  }
  function claimLoad(load, f) {
    const deal = data.deals.find((d) => d.id === load.dealId);
    if (!deal) return;
    const loads = data.loads.map((l) =>
      l.id === load.id
        ? {
            ...l,
            status: "claimed",
            carrierId: me.id,
            driver: f.driver,
            vehicle: f.vehicle,
            claimedAt: ts(),
          }
        : l
    );
    const deals = data.deals.map((d) =>
      d.id === deal.id
        ? log(
            {
              ...d,
              prep: { ...d.prep, transporterBooked: true },
              transporter: {
                name: me.name,
                lic: me.lic,
                driver: f.driver,
                vehicle: f.vehicle,
                depart: load.window,
              },
            },
            `Load ${load.id} claimed by carrier ${me.handle} (${me.name}, ${me.lic}) — driver
${f.driver}, vehicle ${f.vehicle}`
          )
        : d
    );
    commit({ ...data, loads, deals });
  }
  // ── Production batches ──
  function startBatch(f) {
    const b = {
      id: "B-26-" + String(Math.floor(100 + Math.random() * 900)),
      ownerId: me.id,
      product: f.product,
      cat: f.cat,
      grade: f.grade,
      room: f.room || "—",
      started: ts().split(" ").slice(0, 2).join(" "),
      stage: 0,
      estLbs: Math.max(1, +f.estLbs || 0),
      lbs: 0,
      coa: "—",
      coaId: "—",
      converted: null,
      log: [
        {
          at: ts(),
          ev: `Batch started — ${f.room || "grow room"} · est yield ${fmt0(
            f.estLbs
          )} lb`,
        },
      ],
    };
    commit({ ...data, batches: [b, ...data.batches] });
  }
  const mutBatch = (id, fn) =>
    commit({
      ...data,
      batches: data.batches.map((b) => (b.id === id ? fn(b) : b)),
    });
  const blog = (b, ev) => ({ ...b, log: [...b.log, { at: ts(), ev }] });
  function advanceBatch(b) {
    if (b.stage >= 4) return;
    const next = b.stage + 1;
    if (next === 3 && !(b.lbs > 0)) return; // need actual yield before lab
    if (next === 4 && b.coa !== "Passed") return; // COA gates packaging
    mutBatch(b.id, (x) => {
      let y = { ...x, stage: next };
      if (next === 2) y = { ...y, lbs: y.lbs || Math.round(y.estLbs * 0.92) };
      const ev =
        next === 1
          ? "Flipped to flowering"
          : next === 2
          ? `Harvested — dry/cure started (yield recorded ${fmt0(
              y.lbs
            )} lb, editable until
lab)`
          : next === 3
          ? "Dry/cure complete — samples pulled & submitted to licensed lab"
          : "Packaged & tagged in state track-and-trace — ready to list on market";
      return blog(y, ev);
    });
  }
  const setYield = (b, v) =>
    mutBatch(b.id, (x) => ({ ...x, lbs: Math.max(0, parseFloat(v) || 0) }));
  function recordCoa(b, pass) {
    mutBatch(b.id, (x) =>
      blog(
        {
          ...x,
          coa: pass ? "Passed" : "Failed",
          coaId: pass
            ? "LAB-" +
              x.ownerId.slice(-1) +
              "Y-" +
              Math.floor(88000 + Math.random() * 999)
            : "—",
        },
        pass
          ? `COA passed — all screens clear`
          : "COA failed — batch quarantined; remediate & resubmit"
      )
    );
  }
  const retest = (b) =>
    mutBatch(b.id, (x) =>
      blog(
        { ...x, coa: "Pending lab" },
        "Remediated — samples resubmitted to lab"
      )
    );
  function listBatch(b, f) {
    const lot = {
      id: uid("LOT"),
      ownerId: me.id,
      batchRef: b.id,
      product: b.product,
      cat: b.cat,
      grade: b.grade,
      batch: b.id,
      harvest: "Jun 2026",
      lbs: Math.max(1, +f.lbs || b.lbs),
      ask: Math.max(0.01, +f.ask || 0),
      minLbs: Math.max(1, +f.minLbs || 1),
      coa: "Passed",
      coaId: b.coaId,
      payTerms: PAY_TERMS.includes(f.terms) ? f.terms : "Net 15",
      listed: ts().split(" ").slice(0, 2).join(" "),
    };
    const batches = data.batches.map((x) =>
      x.id === b.id
        ? blog(
            { ...x, converted: lot.id },
            `Listed on market as ${lot.id} — ${fmt0(lot.lbs)} lb @
$${fmt(lot.ask)}/lb ask`
          )
        : x
    );
    commit({ ...data, batches, lots: [lot, ...data.lots] });
  }
  // ── Lots ──
  function publishLots(rows) {
    const lots = rows
      .map((r) => ({
        id: uid("LOT"),
        ownerId: me.id,
        product: r.product,
        cat: ALL_CATS.includes(r.category) ? r.category : "Flower",
        grade: r.grade || "—",
        batch: r.batch || uid("B"),
        harvest: r.harvest || "—",
        lbs: Math.max(1, parseFloat(r.lbs) || 0),
        ask: Math.max(0.01, parseFloat(r.ask) || 0),
        minLbs: Math.max(1, parseFloat(r.min_lbs || r.minLbs) || 1),
        coa: (r.coa || "").toLowerCase().startsWith("pass")
          ? "Passed"
          : "Pending lab",
        coaId: r.coa_id || r.coaId || "—",
        payTerms: PAY_TERMS.includes(r.terms) ? r.terms : "Net 15",
        listed: ts().split(" ").slice(0, 2).join(" "),
      }))
      .filter((l) => l.lbs > 0 && l.ask > 0 && l.product);
    commit({ ...data, lots: [...lots, ...data.lots] });
    return lots.length;
  }
  const delist = (id) =>
    commit({ ...data, lots: data.lots.filter((l) => l.id !== id) });
  // ── Deal lifecycle ──
  function makeOffer(lot, f) {
    const entry = { by: "buyer", ...f, at: ts() };
    const deal = {
      id: uid("DL"),
      lotId: lot.id,
      sellerId: lot.ownerId,
      buyerId: me.id,
      snap: { product: lot.product, batch: lot.batch, cat: lot.cat },
      status: "offer",
      thread: [entry],
      manifest: null,
      prep: { weighed: false, coaAttached: false, transporterBooked: false },
      transporter: { name: "", lic: "", driver: "", vehicle: "", depart: "" },
      intake: {
        manifestVerified: false,
        sealsIntact: false,
        receivedLbs: "",
        signed: false,
      },
      log: [
        {
          at: ts(),
          ev: `Offer submitted by ${me.handle} — ${fmt0(f.lbs)} lb @ $${fmt(
            f.price
          )}
(${f.payTerms})`,
        },
      ],
    };
    commit({ ...data, deals: [deal, ...data.deals] });
    setOfferOn(null);
    setTab("DEALS");
    setOpenDeal(deal.id);
  }
  const counter = (deal, f, by) =>
    mutDeal(deal.id, (d) =>
      log(
        { ...d, thread: [...d.thread, { by, ...f, at: ts() }] },
        `Counter by ${
          by === "seller" ? acct(d.sellerId).handle : acct(d.buyerId).handle
        } —
${fmt0(f.lbs)} lb @ $${fmt(f.price)} (${f.payTerms})`
      )
    );
  function accept(deal, by) {
    const t = cur(deal);
    const lots = data.lots.map((l) =>
      l.id === deal.lotId ? { ...l, lbs: Math.max(0, l.lbs - t.lbs) } : l
    );
    const deals = data.deals.map((d) =>
      d.id === deal.id
        ? log(
            { ...d, status: "accepted" },
            `Terms accepted by ${
              by === "seller" ? acct(d.sellerId).handle : acct(d.buyerId).handle
            } — ${fmt0(t.lbs)} lb @ $${fmt(t.price)}/lb,
${t.payTerms}, deliver ${
              t.window
            }. Identities disclosed for compliance docs. Escrow opened:
$${fmt0(Math.round(t.lbs * t.price))}${(() => {
              const b = acct(deal.buyerId);
              const m =
                b.payments &&
                b.payments.methods.find((x) => x.id === b.payments.defaultId);
              return m
                ? " — funded via " + m.label + (m.last4 ? " ••" + m.last4 : "")
                : "";
            })()}`
          )
        : d
    );
    commit({ ...data, lots, deals });
  }
  const rejectDeal = (deal, by) =>
    mutDeal(deal.id, (d) =>
      log(
        { ...d, status: "rejected" },
        `Offer rejected by ${
          by === "seller" ? acct(d.sellerId).handle : acct(d.buyerId).handle
        }`
      )
    );
  function generateManifest(deal) {
    const t = cur(deal);
    const lot = data.lots.find((l) => l.id === deal.lotId);
    mutDeal(deal.id, (d) =>
      log(
        {
          ...d,
          status: "manifested",
          manifest: {
            num: manifestNum(),
            createdAt: ts(),
            packages: makePackages(t.lbs),
            origin: acct(d.sellerId),
            dest: acct(d.buyerId),
            transporter: d.transporter,
            coaId: (lot && lot.coaId) || "On file",
          },
        },
        `${
          rulesFor(acct(d.sellerId).state).tts
        } transfer manifest generated — packages tagged,
COA attached`
      )
    );
  }
  const dispatch_ = (deal) =>
    mutDeal(deal.id, (d) =>
      log(
        { ...d, status: "transit" },
        `Custody to ${d.transporter.name} —
manifest ${d.manifest.num} departed ${d.transporter.depart || "now"}`
      )
    );
  const confirmReceipt = (deal) =>
    mutDeal(deal.id, (d) => {
      const t = cur(d);
      const rec = parseFloat(d.intake.receivedLbs) || t.lbs;
      const v = ((rec - t.lbs) / t.lbs) * 100;
      return log(
        { ...d, status: "received" },
        `Intake complete — received ${fmt(rec, 1)} lb vs
${fmt0(t.lbs)} manifested (${v >= 0 ? "+" : ""}${fmt(v)}%). Transfer accepted in
${rulesFor(acct(d.sellerId).state).tts}.`
      );
    });
  function closeDeal(deal) {
    const t = cur(deal);
    const rec = parseFloat(deal.intake.receivedLbs) || t.lbs;
    const amt = Math.round(rec * t.price);
    const accounts = data.accounts.map((a) =>
      a.id === deal.sellerId || a.id === deal.buyerId
        ? {
            ...a,
            stats: {
              ...a.stats,
              trades: a.stats.trades + 1,
              lbs: a.stats.lbs + Math.round(rec),
            },
          }
        : a
    );
    const deals = data.deals.map((d) =>
      d.id === deal.id
        ? log(
            { ...d, status: "closed" },
            `Escrow released: $${fmt0(amt)} to
${acct(deal.sellerId).handle} (${t.payTerms})${(() => {
              const sl = acct(deal.sellerId);
              const m =
                sl.payments &&
                sl.payments.methods.find((x) => x.id === sl.payments.payoutId);
              return m
                ? " — paid out to " + m.label + (m.last4 ? " ••" + m.last4 : "")
                : "";
            })()}. Sale closed, audit record sealed. Trade printed to the tape.`
          )
        : d
    );
    const code = deal.snap.product.match(/Grade A/)
      ? "IFL-A"
      : deal.snap.product.match(/Grade B/)
      ? "IFL-B"
      : deal.snap.cat === "Fresh Frozen"
      ? "FFZ"
      : deal.snap.cat === "Trim"
      ? "TRM"
      : deal.snap.cat === "Biomass"
      ? "BIO"
      : deal.snap.cat === "Crude Oil"
      ? "CRD"
      : deal.snap.cat === "Distillate"
      ? "DST"
      : deal.snap.cat === "Live Resin"
      ? "LVR"
      : deal.snap.cat === "Isolate"
      ? "ISO"
      : "FLW";
    const print = {
      id: uid("PR"),
      at: ts(),
      seq:
        (data.prints.length ? data.prints[data.prints.length - 1].seq : 0) + 1,
      cat: deal.snap.cat,
      code,
      product: deal.snap.product,
      state: acct(deal.sellerId).state || "NY",
      lbs: Math.round(rec),
      price: t.price,
      sellerId: deal.sellerId,
      buyerId: deal.buyerId,
    };
    commit({
      ...data,
      accounts,
      deals,
      prints: [...data.prints, print].slice(-200),
    });
  }
  if (!loaded)
    return (
      <div
        style={{
          minHeight: "100vh",
          background: T.ink,
          color: T.mut,
          display: "grid",
          placeItems: "center",
          fontFamily: disp,
        }}
      >
        Loading…
      </div>
    );
  // ─────────── GATE: registration / sign-in ───────────
  if (!me)
    return (
      <Gate
        accounts={data.accounts}
        onSignIn={signIn}
        onRegister={register}
        onReset={resetAll}
      />
    );
  const myDeals = data.deals.filter(
    (d) => d.sellerId === me.id || d.buyerId === me.id
  );
  const iAmSeller = (d) => d.sellerId === me.id;
  const needsMe = (d) =>
    d.status === "offer" && cur(d).by !== (iAmSeller(d) ? "seller" : "buyer");
  const distDeals = myDeals.filter((d) =>
    ["accepted", "manifested", "transit", "received"].includes(d.status)
  );
  const dealAttn = myDeals.filter(needsMe).length;
  const distAttn = distDeals.filter(
    (d) =>
      (iAmSeller(d) && ["accepted", "manifested"].includes(d.status)) ||
      (!iAmSeller(d) && ["transit", "received"].includes(d.status))
  ).length;
  const introSeen =
    (data.ui && data.ui.introSeen && data.ui.introSeen[me.id]) || false;
  const dismissIntro = () =>
    commit({
      ...data,
      ui: {
        ...data.ui,
        introSeen: { ...(data.ui ? data.ui.introSeen : {}), [me.id]: true },
      },
    });
  const jump = (t, dealId) => {
    setTab(t);
    if (dealId) setOpenDeal(dealId);
  };
  const tabs =
    me.role === "cultivator"
      ? [
          ["PORTAL", "My Portal"],
          ["PRODUCTION", "Production"],
          ["INVENTORY", "Inventory"],
          ["MARKET", "Market Board"],
          ["AGENT", "Agent"],
          ["FUTURES", "Futures"],
          ["DEALS", "Deals"],
          ["DIST", "Distribution"],
          ["WALLET", "Wallet"],
          ["TRACE", "Trace"],
          ["PROFILE", "Profile"],
        ]
      : me.role === "processor"
      ? [
          ["PORTAL", "My Portal"],
          ["INVENTORY", "Extract Listings"],
          ["MARKET", "Market Board"],
          ["AGENT", "Agent"],
          ["FUTURES", "Futures"],
          ["DEALS", "Deals"],
          ["DIST", "Distribution"],
          ["WALLET", "Wallet"],
          ["TRACE", "Trace"],
          ["PROFILE", "Profile"],
        ]
      : me.role === "distributor"
      ? [
          ["PORTAL", "My Portal"],
          ["LOADS", "Load Board"],
          ["HAULS", "My Hauls"],
          ["WALLET", "Wallet"],
          ["PROFILE", "Profile"],
        ]
      : [
          ["PORTAL", "My Portal"],
          ["MARKET", "Market Board"],
          ["AGENT", "Agent"],
          ["FUTURES", "Futures"],
          ["DEALS", "Deals"],
          ["DIST", "Distribution"],
          ["WALLET", "Wallet"],
          ["TRACE", "Trace"],
          ["PROFILE", "Profile"],
        ];
  const mDeal = manifestView
    ? data.deals.find((d) => d.id === manifestView)
    : null;
  return (
    <div
      style={{
        minHeight: "100vh",
        background: T.ink,
        color: T.text,
        fontFamily: disp,
        fontSize: 14,
      }}
    >
      <style>{CSS}</style>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "12px 16px",
          borderBottom: `1px solid ${T.line}`,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div
            style={{ fontWeight: 800, letterSpacing: "0.07em", fontSize: 17 }}
          >
            SOLUTION<span style={{ color: T.amber }}>IST</span>
          </div>
          <div style={{ color: T.mut, fontSize: 10, letterSpacing: "0.07em" }}>
            MEMBERS-ONLY CANNABIS COMMODITY MARKET
          </div>
        </div>
        <div
          style={{
            fontFamily: mono,
            fontSize: 11,
            color: T.mut,
            display: "flex",
            gap: 10,
            alignItems: "center",
          }}
        >
          <span style={{ color: T.amber, fontWeight: 600 }}>{me.handle}</span>
          <span
            style={{ ...pillS, color: me.tier === "Pro" ? T.amber : T.mut }}
          >
            {me.tier.toUpperCase()} SEAT
          </span>
          <span style={{ color: T.up }}>LICENSE ✓</span>
        </div>
        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            gap: 10,
            alignItems: "center",
            fontFamily: mono,
            fontSize: 10.5,
          }}
        >
          <span style={{ color: T.mut }}>
            {rulesFor(me.state).tts.toUpperCase()}{" "}
            <span style={{ color: T.up }}>● SYNCED</span>
          </span>
          <button onClick={signOut} style={btnTiny}>
            SWITCH MEMBER
          </button>
          <button onClick={resetAll} style={btnTiny}>
            RESET
          </button>
        </div>
      </div>
      <TapeTicker prints={data.prints} />
      <MarketPulse lots={data.lots} />
      <DashStrip
        me={me}
        batches={data.batches}
        lots={data.lots}
        deals={data.deals}
        loads={data.loads}
        cur={cur}
      />
      <GuideBanner
        me={me}
        batches={data.batches}
        lots={data.lots}
        deals={data.deals}
        loads={data.loads}
        specs={data.specs}
        prints={data.prints}
        futures={data.futures}
        agent={data.agent}
        cur={cur}
        jump={jump}
      />
      {!isMobile && (
        <div
          style={{
            display: "flex",
            gap: 2,
            padding: "8px 16px 0",
            borderBottom: `1px
solid ${T.line}`,
            flexWrap: "wrap",
          }}
        >
          {tabs.map(([k, l]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              style={{
                background: tab === k ? T.panel : "transparent",
                color: tab === k ? T.amber : T.mut,
                border: `1px solid ${tab === k ? T.line : "transparent"}`,
                borderBottom: "none",
                padding: "8px 16px",
                fontWeight: 600,
                fontSize: 12,
                letterSpacing: "0.05em",
                borderRadius: "6px 6px 0 0",
              }}
            >
              {l}
              {k === "DEALS" && dealAttn > 0 && <Badge n={dealAttn} />}
              {k === "DIST" && distAttn > 0 && <Badge n={distAttn} />}
            </button>
          ))}
        </div>
      )}
      {tab === "PORTAL" && (
        <>
          <PortalView
            me={me}
            prints={data.prints}
            deals={data.deals}
            lots={data.lots}
            batches={data.batches}
            acct={acct}
            cur={cur}
            jump={jump}
          />
          {me.role !== "distributor" && (
            <div style={{ padding: "0 12px 12px" }}>
              <AgentFeed
                me={me}
                lots={data.lots}
                prints={data.prints}
                specs={data.specs}
                futures={data.futures}
                agent={data.agent}
                acct={acct}
                onAction={runAgentAction}
                compact
              />
              <div style={{ height: 12 }} />
              <NewsDesk
                prints={data.prints}
                specs={data.specs}
                lots={data.lots}
                futures={data.futures}
                contracts={data.contracts}
                agent={data.agent}
                compact
              />
            </div>
          )}
        </>
      )}
      {tab === "PRODUCTION" && me.role === "cultivator" && (
        <>
          <HowTo
            title="HOW PRODUCTION WORKS"
            steps={[
              "Start a batch when plants go in — give it a product name, room, and estimated yield.",
              "Advance the batch as it moves: flowering, then harvest & dry (record your actual dry yield here).",
              "Submit to the lab. Packaging stays locked until you record a passing COA — that is your quality gate.",
              "Once packaged, hit LIST ON MARKET. The batch becomes an anonymous lot and its full history travels with it.",
            ]}
          />
          <ProductionView
            batches={data.batches.filter((b) => b.ownerId === me.id)}
            onStart={startBatch}
            onAdvance={advanceBatch}
            onYield={setYield}
            onCoa={recordCoa}
            onRetest={retest}
            onList={listBatch}
          />
        </>
      )}
      {tab === "TRACE" && (
        <>
          <HowTo
            title="HOW TRACE WORKS"
            steps={[
              me.role === "cultivator"
                ? "Pick any batch to see its complete story — grow room to lab to market to delivery to settlement."
                : "Pick any order to trace it back through delivery, the manifest, the negotiation, and the production batch it came from.",
              "Every event is timestamped and sealed into the audit record automatically — you never have to assemble paperwork for a regulator or partner.",
              "Use this view for recalls, audits, disputes, or simply proving provenance to your own customers.",
            ]}
          />
          <TraceView
            me={me}
            batches={data.batches}
            lots={data.lots}
            deals={data.deals}
            acct={acct}
          />
        </>
      )}
      {tab === "INVENTORY" && ["cultivator", "processor"].includes(me.role) && (
        <>
          <HowTo
            title="HOW INVENTORY WORKS"
            steps={[
              "Already have product on the shelf? Upload a CSV straight from your seed-to-sale export, paste rows, or add a single lot manually.",
              "Review the parsed preview, then publish — each row becomes an anonymous lot on the market board under your handle.",
              "Lots created from Production batches appear here too, with their full grow history attached.",
              "Float (available lbs) decreases automatically as deals are accepted; delist any lot at any time.",
            ]}
          />
          <InventoryView
            me={me}
            lots={data.lots.filter((l) => l.ownerId === me.id)}
            deals={data.deals}
            onPublish={publishLots}
            onDelist={delist}
          />
        </>
      )}
      {tab === "MARKET" && (
        <>
          <HowTo
            title="HOW THE BOARD WORKS"
            steps={[
              "Every row is a real lot from a verified licensee — shown by handle only, with COA status and the seller's settlement record.",
              me.role === "buyer"
                ? "Hit OFFER on any lot to open a ticket: set your quantity, price, delivery window, and payment terms. Offers are non-binding until both sides accept."
                : "Your own lots appear marked YOU. Buyers' offers on them land in your Deals tab with a notification badge.",
              "The pulse strip up top shows average ask and total pounds floating per category — your live read on the market.",
              "Out-of-state lots are blocked automatically; the platform only ever matches lawful intrastate transfers.",
            ]}
          />
          <MarketBoard
            me={me}
            lots={data.lots}
            prints={data.prints}
            acct={acct}
            offerOn={offerOn}
            setOfferOn={setOfferOn}
            makeOffer={makeOffer}
          />
        </>
      )}
      {tab === "DEALS" && (
        <div
          style={{
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[
              ["ALL", "All"],
              ["NEEDS_ME", "Needs my response"],
              ["ACTIVE", "In fulfillment"],
              ["CLOSED", "Closed"],
            ].map(([k, l]) => (
              <Chip
                key={k}
                active={dealFilter === k}
                onClick={() => setDealFilter(k)}
              >
                {l}
              </Chip>
            ))}
          </div>
          <HowTo
            bare
            title="HOW DEALS WORK"
            steps={[
              "Each card is one negotiation. The amber RESPONSE NEEDED badge means the ball is in your court.",
              "Open a card to see the full thread. You can ACCEPT the current terms, COUNTER with new price/quantity/terms, or REJECT.",
              "Acceptance is the commitment point: identities are disclosed for compliance documents, escrow opens for the full value, and the order moves to Distribution.",
              "Every message and decision is logged to the chain of custody — there is never a dispute about who agreed to what.",
            ]}
          />
          {myDeals.length === 0 && (
            <Empty>
              No deals yet.{" "}
              {me.role === "buyer"
                ? "Hit the Market Board and lift an offer."
                : "Offers on your lots will land here."}
            </Empty>
          )}
          {myDeals
            .filter((d) =>
              dealFilter === "ALL"
                ? true
                : dealFilter === "NEEDS_ME"
                ? needsMe(d)
                : dealFilter === "ACTIVE"
                ? ["accepted", "manifested", "transit", "received"].includes(
                    d.status
                  )
                : d.status === "closed"
            )
            .map((d) => (
              <DealCard
                key={d.id}
                deal={d}
                me={me}
                acct={acct}
                open={openDeal === d.id}
                onToggle={() => setOpenDeal(openDeal === d.id ? null : d.id)}
                needsMe={needsMe(d)}
                cur={cur}
                mode="deal"
                lots={data.lots}
                loads={data.loads}
                prints={data.prints}
                agent={data.agent}
                actions={{
                  counter,
                  accept,
                  rejectDeal,
                  generateManifest,
                  dispatch_,
                  confirmReceipt,
                  closeDeal,
                  mutDeal,
                  setManifestView,
                  postLoad,
                }}
              />
            ))}
        </div>
      )}
      {tab === "DIST" && (
        <div
          style={{
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <FlowMap />
          <HowTo
            bare
            title="HOW DISTRIBUTION WORKS"
            steps={[
              "Accepted orders land here. Sellers: complete the three prep checks and enter transporter details — that unlocks the Metrc transfer manifest.",
              "Generate the manifest, verify the driver and vehicle at pickup, then DISPATCH to hand custody to the transporter.",
              "Buyers: when the truck arrives, run the four-step intake — match the manifest, check seals and tags, weigh on your licensed scale, sign.",
              "Accepting the transfer in Metrc triggers settlement: release escrow and the sale closes with a sealed audit record.",
            ]}
          />
          {distDeals.length === 0 && (
            <Empty>
              No orders in fulfillment. Accepted deals appear here for delivery
              prep, transit, and intake.
            </Empty>
          )}
          {distDeals.map((d) => (
            <DealCard
              key={d.id}
              deal={d}
              me={me}
              acct={acct}
              open={openDeal === d.id}
              onToggle={() => setOpenDeal(openDeal === d.id ? null : d.id)}
              needsMe={false}
              cur={cur}
              mode="dist"
              lots={data.lots}
              loads={data.loads}
              prints={data.prints}
              agent={data.agent}
              actions={{
                counter,
                accept,
                rejectDeal,
                generateManifest,
                dispatch_,
                confirmReceipt,
                closeDeal,
                mutDeal,
                setManifestView,
                postLoad,
              }}
            />
          ))}
        </div>
      )}
      {tab === "AGENT" && me.role !== "distributor" && (
        <AgentView
          me={me}
          specs={data.specs}
          lots={data.lots}
          prints={data.prints}
          futures={data.futures}
          contracts={data.contracts}
          acct={acct}
          agent={data.agent}
          onAddSpec={addSpec}
          onToggle={toggleSpec}
          onRemove={removeSpec}
          onTrain={trainAgent}
          onSendOffer={(lot, f) => makeOffer(lot, f)}
          onAction={runAgentAction}
          jump={jump}
        />
      )}
      {tab === "FUTURES" && me.role !== "distributor" && (
        <FuturesView
          me={me}
          futures={data.futures}
          contracts={data.contracts}
          prints={data.prints}
          acct={acct}
          onPost={postFuture}
          onCancel={cancelFuture}
          onDeliver={deliverContract}
        />
      )}
      {tab === "WALLET" && (
        <WalletView
          me={me}
          deals={data.deals}
          prints={data.prints}
          acct={acct}
          cur={cur}
          onAdd={addMethod}
          onVerify={verifyMethod}
          onRemove={removeMethod}
          onDefault={setDefaultMethod}
          onPayout={setPayoutMethod}
        />
      )}
      {tab === "LOADS" && me.role === "distributor" && (
        <LoadBoard me={me} loads={data.loads} acct={acct} onClaim={claimLoad} />
      )}
      {tab === "HAULS" && me.role === "distributor" && (
        <HaulsView me={me} loads={data.loads} deals={data.deals} acct={acct} />
      )}
      {tab === "PROFILE" && <ProfileView me={me} />}
      {!introSeen && <Onboarding me={me} onDone={dismissIntro} />}
      {mDeal && mDeal.manifest && (
        <ManifestDoc deal={mDeal} onClose={() => setManifestView(null)} />
      )}
      {isMobile && <div style={{ height: 66 }} />}
      {isMobile && (
        <BottomNav
          tabs={tabs}
          tab={tab}
          setTab={setTab}
          attn={{ DEALS: dealAttn, DIST: distAttn }}
        />
      )}
      <div
        style={{
          padding: "8px 16px",
          borderTop: `1px solid ${T.line}`,
          color: T.mut2,
          fontSize: 10.5,
          fontFamily: mono,
        }}
      >
        SOLUTIONIST members market · Walled profiles — identities disclosed only
        on acceptance, as required for Metrc transfer documents · Metrc is the
        official system in both NY (OCM) and NJ (CRC) · Intrastate only · State
        persists to your workspace
      </div>
    </div>
  );
}
// ─────────── Gate: sign in / register / membership ───────────
function Gate({ accounts, onSignIn, onRegister, onReset }) {
  const [mode, setMode] = useState("signin");
  const [f, setF] = useState({
    role: "cultivator",
    name: "",
    lic: "",
    state: "NY",
    premises: "",
    tier: "Standard",
  });
  const s = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ok = f.name.trim() && f.lic.trim() && f.premises.trim();
  return (
    <div
      style={{
        minHeight: "100vh",
        background: T.ink,
        color: T.text,
        fontFamily: disp,
        display: "grid",
        placeItems: "center",
        padding: 16,
      }}
    >
      <style>{CSS}</style>
      <div style={{ width: "min(560px, 100%)" }}>
        <div style={{ textAlign: "center", marginBottom: 18 }}>
          <div
            style={{ fontWeight: 800, letterSpacing: "0.1em", fontSize: 26 }}
          >
            SOLUTION<span style={{ color: T.amber }}>IST</span>
          </div>
          <div
            style={{
              color: T.mut,
              fontSize: 11,
              letterSpacing: "0.08em",
              marginTop: 4,
            }}
          >
            MEMBERS-ONLY COMMODITY MARKET · LICENSED CANNABIS PLANT MATERIAL
          </div>
        </div>
        <div
          style={{
            display: "flex",
            border: `1px solid ${T.line}`,
            borderRadius: 8,
            overflow: "hidden",
            marginBottom: 14,
          }}
        >
          {[
            ["signin", "MEMBER SIGN-IN"],
            ["register", "APPLY FOR SEAT"],
          ].map(([k, l]) => (
            <button
              key={k}
              onClick={() => setMode(k)}
              style={{
                flex: 1,
                padding: "10px 0",
                border: "none",
                fontWeight: 700,
                fontSize: 11.5,
                letterSpacing: "0.07em",
                background: mode === k ? T.amber : "transparent",
                color: mode === k ? "#FFFFFF" : T.mut,
              }}
            >
              {l}
            </button>
          ))}
        </div>
        {mode === "signin" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {accounts.map((a) => (
              <button
                key={a.id}
                onClick={() => onSignIn(a.id)}
                className="row"
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                  textAlign: "left",
                  background: T.panel,
                  border: `1px solid ${T.line}`,
                  borderRadius: 8,
                  padding: "12px 14px",
                  color: T.text,
                }}
              >
                <span
                  style={{
                    fontFamily: mono,
                    color: T.amber,
                    fontWeight: 600,
                    fontSize: 13,
                  }}
                >
                  {a.handle}
                </span>
                <span style={{ color: T.mut, fontSize: 11 }}>
                  {
                    {
                      cultivator: "Cultivator",
                      processor: "Processor",
                      buyer: "Buyer",
                      distributor: "Carrier",
                    }[a.role]
                  }{" "}
                  seat · {a.state}
                </span>
                <span
                  style={{
                    ...pillS,
                    marginLeft: "auto",
                    color: a.tier === "Pro" ? T.amber : T.mut,
                  }}
                >
                  {a.tier.toUpperCase()}
                </span>
                <span style={{ fontFamily: mono, fontSize: 10.5, color: T.up }}>
                  ✓
                </span>
              </button>
            ))}
            <div
              style={{
                color: T.mut2,
                fontSize: 10.5,
                textAlign: "center",
                marginTop: 6,
              }}
            >
              Walled access — only verified, paid license holders can enter the
              market.
              <button onClick={onReset} style={{ ...btnTiny, marginLeft: 10 }}>
                RESET PLATFORM DATA
              </button>
            </div>
          </div>
        ) : (
          <div
            style={{
              background: T.panel,
              border: `1px solid ${T.line}`,
              borderRadius: 8,
              padding: 16,
            }}
          >
            <div style={miniHead}>SEAT APPLICATION — LICENSE REQUIRED</div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
              }}
            >
              <label style={lbl}>
                Seat type
                <select style={inp} value={f.role} onChange={s("role")}>
                  <option value="cultivator">
                    Cultivator — grow & sell plant material
                  </option>
                  <option value="processor">
                    Processor — buy for extraction · list extracts
                  </option>
                  <option value="buyer">
                    Buyer — wholesale / retail purchasing
                  </option>
                  <option value="distributor">
                    Carrier — claim transport loads
                  </option>
                </select>
              </label>
              <label style={lbl}>
                State
                <select style={inp} value={f.state} onChange={s("state")}>
                  <option>NY</option>
                  <option>NJ</option>
                </select>
              </label>
              <label style={{ ...lbl, gridColumn: "1 / -1" }}>
                Legal business name (never shown on market)
                <input
                  style={inp}
                  value={f.name}
                  onChange={s("name")}
                  placeholder="Entity name
on your license"
                />
              </label>
              <label style={lbl}>
                License number
                <input
                  style={inp}
                  value={f.lic}
                  onChange={s("lic")}
                  placeholder={f.state === "NY" ? "OCM-…" : "CRC-…"}
                />
              </label>
              <label style={lbl}>
                Licensed premises
                <input
                  style={inp}
                  value={f.premises}
                  onChange={s("premises")}
                  placeholder="Street,
city"
                />
              </label>
            </div>
            <div style={{ ...miniHead, marginTop: 14 }}>MEMBERSHIP</div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
              }}
            >
              {Object.entries(TIERS).map(([k, v]) => (
                <button
                  key={k}
                  onClick={() => setF({ ...f, tier: k })}
                  style={{
                    textAlign: "left",
                    borderRadius: 8,
                    padding: 12,
                    background: "transparent",
                    border: `1px solid ${f.tier === k ? T.amber : T.line}`,
                    color: T.text,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontWeight: 700,
                    }}
                  >
                    <span>{k}</span>
                    <span style={{ fontFamily: mono, color: T.amber }}>
                      ${v.price}/mo
                    </span>
                  </div>
                  <div
                    style={{
                      color: T.mut,
                      fontSize: 10.5,
                      marginTop: 4,
                      lineHeight: 1.5,
                    }}
                  >
                    {v.desc}
                  </div>
                </button>
              ))}
            </div>
            <button
              disabled={!ok}
              onClick={() => onRegister(f)}
              style={{
                ...btnSolid(T.amber),
                width: "100%",
                marginTop: 14,
                opacity: ok ? 1 : 0.4,
              }}
            >
              VERIFY LICENSE · ACTIVATE {f.tier.toUpperCase()} SEAT
            </button>
            <div
              style={{
                color: T.mut2,
                fontSize: 10,
                marginTop: 8,
                lineHeight: 1.55,
              }}
            >
              On activation you receive an anonymous market handle. Your legal
              identity stays walled and is disclosed to a counterparty only when
              a deal is accepted — the minimum required to issue the Metrc
              transfer manifest for your state.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
// ─────────── Market pulse strip (category indices) ───────────
function MarketPulse({ lots }) {
  const idx = ALL_CATS.map((c) => {
    const ls = lots.filter((l) => l.cat === c && l.lbs > 0);
    if (!ls.length) return null;
    return {
      c,
      avg: ls.reduce((a, l) => a + l.ask, 0) / ls.length,
      lbs: ls.reduce((a, l) => a + l.lbs, 0),
    };
  }).filter(Boolean);
  return (
    <div
      style={{
        display: "flex",
        gap: 26,
        padding: "7px 16px",
        borderBottom: `1px solid ${T.line}`,
        background: "#EEF1F5",
        fontFamily: mono,
        fontSize: 11,
        overflowX: "auto",
        whiteSpace: "nowrap",
      }}
    >
      {idx.map((i) => (
        <span key={i.c}>
          <span style={{ color: T.amber, fontWeight: 600 }}>
            {i.c.toUpperCase()}
          </span>{" "}
          <span>${fmt(i.avg)}</span>
          <span style={{ color: T.mut2 }}>
            {" "}
            avg/lb · {fmt0(i.lbs)} lb floating
          </span>
        </span>
      ))}
    </div>
  );
}
// ─────────── Inventory upload + my lots (cultivator) ───────────
const CSV_TEMPLATE = `product,category,grade,batch,harvest,lbs,ask,min_lbs,coa,coa_id,terms
Indoor Flower — Grade A,Flower,>=27% THC hand-trim,HVO-26-0610-A,Jun 2026,180,2425,25,Passed,LAB-NY-88460,Net 15
Greenhouse Flower,Flower,Mixed-light machine-trim,HVO-26-0604-G,Jun 2026,400,975,50,Passed,LAB-NY-88455,Net 30`;
function InventoryView({ me, lots, deals, onPublish, onDelist }) {
  const [paste, setPaste] = useState("");
  const [preview, setPreview] = useState(null);
  const [msg, setMsg] = useState("");
  const [manual, setManual] = useState(false);
  const fileRef = useRef(null);
  function parseText(text) {
    const res = Papa.parse(text.trim(), {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase(),
    });
    const rows = (res.data || []).filter((r) => r.product);
    setPreview(rows.length ? rows : null);
    setMsg(
      rows.length
        ? `${rows.length} lot${rows.length !== 1 ? "s" : ""} parsed — review and
publish.`
        : "No valid rows found. Check the header line matches the template."
    );
  }
  function onFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      setPaste(String(rd.result));
      parseText(String(rd.result));
    };
    rd.readAsText(file);
    e.target.value = "";
  }
  function publish() {
    const n = onPublish(preview);
    setPreview(null);
    setPaste("");
    setMsg(`${n} lot${n !== 1 ? "s" : ""} published to the market board.`);
  }
  return (
    <div style={{ padding: 12, display: "grid", gap: 12 }}>
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 8,
          padding: 14,
        }}
      >
        <div style={miniHead}>UPLOAD INVENTORY → MARKET LOTS</div>
        <div
          style={{
            color: T.mut,
            fontSize: 11.5,
            lineHeight: 1.6,
            marginBottom: 10,
          }}
        >
          Drop a CSV export from your seed-to-sale system or paste rows below.
          Columns:{" "}
          <span style={{ fontFamily: mono, color: T.mut2 }}>
            product, category, grade, batch, harvest, lbs, ask, min_lbs, coa,
            coa_id, terms
          </span>
          . Each row becomes an anonymous lot under your handle{" "}
          <span style={{ color: T.amber, fontFamily: mono }}>{me.handle}</span>.
        </div>
        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            marginBottom: 10,
          }}
        >
          <button
            style={btnAmber}
            onClick={() => fileRef.current && fileRef.current.click()}
          >
            UPLOAD CSV FILE
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt"
            onChange={onFile}
            style={{ display: "none" }}
          />
          <button
            style={btnGhost(T.mut)}
            onClick={() => {
              setPaste(CSV_TEMPLATE);
              parseText(CSV_TEMPLATE);
            }}
          >
            LOAD TEMPLATE
          </button>
          <button style={btnGhost(T.mut)} onClick={() => setManual(!manual)}>
            {manual ? "HIDE MANUAL FORM" : "ADD SINGLE LOT MANUALLY"}
          </button>
        </div>
        <textarea
          rows={5}
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          onBlur={() => paste.trim() && parseText(paste)}
          placeholder={CSV_TEMPLATE}
          style={{ ...inp, width: "100%", resize: "vertical", fontSize: 11 }}
        />
        {msg && (
          <div
            style={{
              color: T.amber,
              fontSize: 11.5,
              marginTop: 8,
              fontFamily: mono,
            }}
          >
            {msg}
          </div>
        )}
        {preview && (
          <div style={{ marginTop: 10 }}>
            <div
              style={{
                overflowX: "auto",
                border: `1px solid ${T.line}`,
                borderRadius: 6,
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontFamily: mono,
                  fontSize: 10.5,
                  minWidth: 720,
                }}
              >
                <thead>
                  <tr style={{ color: T.mut2, textAlign: "left" }}>
                    {[
                      "PRODUCT",
                      "CAT",
                      "BATCH",
                      "LBS",
                      "ASK",
                      "MIN",
                      "COA",
                      "TERMS",
                    ].map((h) => (
                      <th key={h} style={tdS}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.map((r, i) => (
                    <tr key={i} style={{ borderTop: `1px solid ${T.line}` }}>
                      <td style={tdS}>{r.product}</td>
                      <td style={tdS}>{r.category}</td>
                      <td style={tdS}>{r.batch}</td>
                      <td style={tdS}>{r.lbs}</td>
                      <td style={tdS}>${r.ask}</td>
                      <td style={tdS}>{r.min_lbs}</td>
                      <td
                        style={{
                          ...tdS,
                          color: String(r.coa).toLowerCase().startsWith("pass")
                            ? T.up
                            : T.warn,
                        }}
                      >
                        {r.coa}
                      </td>
                      <td style={tdS}>{r.terms}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              onClick={publish}
              style={{ ...btnSolid(T.amber), marginTop: 10 }}
            >
              PUBLISH
              {preview.length} LOT{preview.length !== 1 ? "S" : ""} TO MARKET
            </button>
          </div>
        )}
        {manual && (
          <ManualLotForm
            onAdd={(r) => {
              onPublish([r]);
              setMsg("1 lot published to the market board.");
            }}
          />
        )}{" "}
      </div>
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div style={panelHead}>MY ACTIVE LOTS · {lots.length}</div>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontFamily: mono,
              fontSize: 11.5,
              minWidth: 760,
            }}
          >
            <thead>
              <tr style={{ color: T.mut2, fontSize: 10, textAlign: "left" }}>
                {[
                  "LOT",
                  "PRODUCT",
                  "BATCH",
                  "FLOAT (LB)",
                  "ASK $/LB",
                  "MIN",
                  "COA",
                  "OPEN DEALS",
                  "",
                ].map((h) => (
                  <th key={h} style={tdS}>
                    {h}
                  </th>
                ))}{" "}
              </tr>
            </thead>
            <tbody>
              {lots.map((l) => {
                const n = deals.filter(
                  (d) => d.lotId === l.id && d.status !== "rejected"
                ).length;
                return (
                  <tr
                    key={l.id}
                    className="row"
                    style={{ borderTop: `1px solid ${T.line}` }}
                  >
                    <td style={{ ...tdS, color: T.amber }}>{l.id}</td>
                    <td style={{ ...tdS, fontFamily: disp }}>{l.product}</td>
                    <td style={tdS}>{l.batch}</td>
                    <td
                      style={{ ...tdS, color: l.lbs === 0 ? T.mut2 : T.text }}
                    >
                      {fmt0(l.lbs)}
                    </td>
                    <td style={tdS}>${fmt(l.ask)}</td>
                    <td style={tdS}>{fmt0(l.minLbs)}</td>
                    <td
                      style={{
                        ...tdS,
                        color: l.coa === "Passed" ? T.up : T.warn,
                      }}
                    >
                      {l.coa === "Passed" ? "✓" : "⏳"}
                    </td>
                    <td style={{ ...tdS, color: n ? T.amber : T.mut2 }}>{n}</td>
                    <td style={tdS}>
                      <button
                        onClick={() => onDelist(l.id)}
                        style={{
                          background: "none",
                          border: "none",
                          color: T.mut2,
                          fontSize: 10.5,
                        }}
                      >
                        delist
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
function ManualLotForm({ onAdd }) {
  const [f, setF] = useState({
    product: "",
    category: "Flower",
    grade: "",
    batch: "",
    harvest: "Jun 2026",
    lbs: 100,
    ask: 1000,
    min_lbs: 25,
    coa: "Passed",
    coa_id: "",
    terms: "Net 15",
  });
  const s = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ok = f.product && f.batch && +f.lbs > 0 && +f.ask > 0;
  return (
    <div
      style={{
        marginTop: 12,
        borderTop: `1px solid ${T.line}`,
        paddingTop: 12,
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 10,
        }}
      >
        <label style={lbl}>
          Product
          <input style={inp} value={f.product} onChange={s("product")} />
        </label>
        <label style={lbl}>
          Category
          <select style={inp} value={f.category} onChange={s("category")}>
            {ALL_CATS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label style={lbl}>
          Grade
          <input style={inp} value={f.grade} onChange={s("grade")} />
        </label>
        <label style={lbl}>
          Batch
          <input style={inp} value={f.batch} onChange={s("batch")} />
        </label>
        <label style={lbl}>
          Harvest
          <input style={inp} value={f.harvest} onChange={s("harvest")} />
        </label>
        <label style={lbl}>
          Lbs
          <input style={inp} type="number" value={f.lbs} onChange={s("lbs")} />
        </label>
        <label style={lbl}>
          Ask $/lb
          <input style={inp} type="number" value={f.ask} onChange={s("ask")} />
        </label>
        <label style={lbl}>
          Min lbs
          <input
            style={inp}
            type="number"
            value={f.min_lbs}
            onChange={s("min_lbs")}
          />
        </label>
        <label style={lbl}>
          COA
          <select style={inp} value={f.coa} onChange={s("coa")}>
            <option>Passed</option>
            <option>Pending lab</option>
          </select>
        </label>
        <label style={lbl}>
          COA ID
          <input style={inp} value={f.coa_id} onChange={s("coa_id")} />
        </label>
        <label style={lbl}>
          Terms
          <select style={inp} value={f.terms} onChange={s("terms")}>
            {PAY_TERMS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
      <button
        disabled={!ok}
        onClick={() => onAdd(f)}
        style={{ ...btnSolid(T.amber), marginTop: 10, opacity: ok ? 1 : 0.4 }}
      >
        PUBLISH LOT
      </button>
    </div>
  );
}
// ─────────── Market board (anonymous, game-like) ───────────
function MarketBoard({
  me,
  lots,
  prints,
  acct,
  offerOn,
  setOfferOn,
  makeOffer,
}) {
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const ql = q.trim().toLowerCase();
  let visible = lots.filter(
    (l) =>
      l.lbs > 0 &&
      (cat === "All" || l.cat === cat) &&
      (!ql ||
        [l.product, l.grade, l.batch, l.id, acct(l.ownerId).handle || ""]
          .join(" ")
          .toLowerCase()
          .includes(ql))
  );
  if (sortBy === "priceAsc")
    visible = [...visible].sort((a, b) => a.ask - b.ask);
  if (sortBy === "priceDesc")
    visible = [...visible].sort((a, b) => b.ask - a.ask);
  if (sortBy === "sizeDesc")
    visible = [...visible].sort((a, b) => b.lbs - a.lbs);
  return (
    <div style={{ padding: 12 }}>
      <div
        style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}
      >
        {["All", ...ALL_CATS].map((c) => (
          <Chip key={c} active={cat === c} onClick={() => setCat(c)}>
            {c}
          </Chip>
        ))}
        <span
          style={{
            marginLeft: "auto",
            color: T.mut2,
            fontSize: 11,
            alignSelf: "center",
            fontFamily: mono,
          }}
        >
          Sellers shown by handle only · identities walled until acceptance
        </span>
      </div>
      <div
        style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search product,
grade, batch, lot ID, or seller handle…"
          style={{ ...inp, flex: "2 1 240px" }}
        />
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          style={{ ...inp, flex: "1 1 140px", width: "auto" }}
        >
          {" "}
          <option value="newest">Newest first</option>
          <option value="priceAsc">Price · low → high</option>
          <option value="priceDesc">Price · high → low</option>
          <option value="sizeDesc">Size · largest float</option>
        </select>
      </div>
      <MonitorGrid prints={prints} active={cat} onPick={(c) => setCat(c)} />
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div style={panelHead}>LIVE BOARD · {visible.length} LOTS FLOATING</div>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontFamily: mono,
              fontSize: 11.5,
              minWidth: 860,
            }}
          >
            <thead>
              <tr style={{ color: T.mut2, fontSize: 10, textAlign: "left" }}>
                {[
                  "LOT",
                  "PRODUCT / GRADE",
                  "BATCH · COA",
                  "SELLER",
                  "FLOAT",
                  "MIN",
                  "ASK $/LB",
                  "TERMS",
                  "",
                ].map((h) => (
                  <th key={h} style={tdS}>
                    {h}
                  </th>
                ))}{" "}
              </tr>
            </thead>
            <tbody>
              {visible.map((l) => {
                const seller = acct(l.ownerId);
                const mine = l.ownerId === me.id;
                const canOffer =
                  ["buyer", "processor"].includes(me.role) &&
                  !mine &&
                  me.state === seller.state &&
                  l.lbs >= l.minLbs;
                return (
                  <FragmentRow
                    key={l.id}
                    lot={l}
                    seller={seller}
                    mine={mine}
                    canOffer={canOffer}
                    me={me}
                    open={offerOn === l.id}
                    setOpen={(v) => setOfferOn(v ? l.id : null)}
                    makeOffer={makeOffer}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
function FragmentRow({
  lot: l,
  seller,
  mine,
  canOffer,
  me,
  open,
  setOpen,
  makeOffer,
}) {
  return (
    <>
      <tr className="row" style={{ borderTop: `1px solid ${T.line}` }}>
        <td style={{ ...tdS, color: T.amber }}>{l.id}</td>
        <td style={{ ...tdS, fontFamily: disp }}>
          <div style={{ fontWeight: 600 }}>{l.product}</div>
          <div style={{ color: T.mut2, fontSize: 10.5 }}>{l.grade}</div>
        </td>
        <td style={tdS}>
          {l.batch}
          <br />
          <span
            style={{ color: l.coa === "Passed" ? T.up : T.warn, fontSize: 10 }}
          >
            {l.coa === "Passed" ? `COA ✓ ${l.coaId}` : "COA pending"}
          </span>
        </td>
        <td style={tdS}>
          <span style={{ color: mine ? T.up : T.text }}>
            {mine ? "YOU" : seller.handle}
          </span>
          <br />
          <span style={{ color: T.mut2, fontSize: 10 }}>
            {seller.state} · {seller.stats ? seller.stats.fillRate : 100}% fill
            · {seller.stats ? seller.stats.trades : 0} trades
          </span>
        </td>
        <td style={tdS}>{fmt0(l.lbs)} lb</td>
        <td style={tdS}>{fmt0(l.minLbs)}</td>
        <td style={{ ...tdS, fontSize: 13 }}>${fmt(l.ask)}</td>
        <td style={tdS}>{l.payTerms}</td>
        <td style={tdS}>
          {canOffer && (
            <button
              onClick={() => setOpen(!open)}
              style={{ ...btnAmber, padding: "6px 12px", fontSize: 10.5 }}
            >
              {open ? "CLOSE" : "OFFER"}
            </button>
          )}{" "}
          {["buyer", "processor"].includes(me.role) &&
            !mine &&
            me.state !== seller.state && (
              <span style={{ color: T.down, fontSize: 10 }}>OUT OF STATE</span>
            )}
        </td>
      </tr>
      {open && (
        <tr>
          <td
            colSpan={9}
            style={{
              padding: "0 12px 14px",
              borderTop: `1px dashed ${T.line}`,
            }}
          >
            <OfferForm
              listing={l}
              onSubmit={(f) => makeOffer(l, f)}
              onCancel={() => setOpen(false)}
            />
          </td>
        </tr>
      )}
    </>
  );
}
// ─────────── Walled profile ───────────
function ProfileView({ me }) {
  return (
    <div
      style={{
        padding: 12,
        display: "grid",
        gap: 12,
        gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
      }}
    >
      {" "}
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div style={panelHead}>PUBLIC PROFILE — WHAT THE MARKET SEES</div>
        <div style={{ padding: 16 }}>
          <div
            style={{
              fontFamily: mono,
              fontSize: 20,
              color: T.amber,
              fontWeight: 600,
            }}
          >
            {me.handle}
          </div>
          <div style={{ color: T.mut, fontSize: 11.5, marginTop: 4 }}>
            {
              {
                cultivator: "Cultivator",
                processor: "Processor",
                buyer: "Buyer",
                distributor: "Carrier",
              }[me.role]
            }{" "}
            seat · {me.state} · member since {me.joined}
          </div>
          <div
            style={{
              display: "flex",
              gap: 18,
              marginTop: 14,
              fontFamily: mono,
            }}
          >
            <Stat k="TRADES" v={me.stats.trades} />
            <Stat k="LBS SETTLED" v={fmt0(me.stats.lbs)} />
            <Stat k="FILL RATE" v={me.stats.fillRate + "%"} />
            <Stat k="LICENSE" v="✓ VERIFIED" up />
          </div>
          <div
            style={{
              color: T.mut2,
              fontSize: 10.5,
              marginTop: 14,
              lineHeight: 1.6,
            }}
          >
            No names. No logos. No marketing. Counterparties trade against your
            handle, verification status, and settlement record — nothing else.
          </div>
        </div>
      </div>
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div style={panelHead}>WALLED DETAILS — NEVER SHOWN ON MARKET</div>
        <div
          style={{
            padding: 16,
            fontFamily: mono,
            fontSize: 11.5,
            color: T.mut,
            lineHeight: 2,
          }}
        >
          Legal entity&nbsp;&nbsp;
          <span style={{ color: T.text }}>{me.name}</span>
          <br />
          License&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
          <span style={{ color: T.text }}>{me.lic}</span>
          <br />
          Premises&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
          <span style={{ color: T.text }}>{me.premises}</span>
          <br />
          Seat&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
          <span style={{ color: T.amber }}>
            {me.tier} · ${TIERS[me.tier].price}/mo · active
          </span>
        </div>
        <div
          style={{
            padding: "0 16px 16px",
            color: T.mut2,
            fontSize: 10.5,
            lineHeight: 1.6,
          }}
        >
          Disclosure policy: legal identity, license number, and premises are
          revealed to a counterparty only at deal acceptance — the minimum
          required to issue the Metrc transfer manifest and complete a lawful
          intrastate transfer.
        </div>
      </div>
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 8,
          overflow: "hidden",
          gridColumn: "1 / -1",
        }}
      >
        <div style={panelHead}>MARKET INTEGRITY & METRC COMPLIANCE</div>
        <div
          style={{
            padding: 16,
            fontSize: 12,
            color: T.mut,
            lineHeight: 1.7,
            display: "grid",
            gap: 12,
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          }}
        >
          <div>
            <b style={{ color: T.text }}>Exchange-grade transparency.</b> Every
            settlement prints to the public tape and the market monitor — real
            transaction prices, not asking prices — so every member trades on
            the same data.
          </div>
          <div>
            <b style={{ color: T.text }}>Guaranteed settlement.</b> Escrow funds
            at acceptance and releases only on accepted intake. Neither side
            carries counterparty risk — the platform performs the clearinghouse
            function.
          </div>
          <div>
            <b style={{ color: T.text }}>Consolidated audit trail.</b> Every
            event — negotiation, manifest, custody, intake, payment — is sealed
            and reproducible in Trace and the document pack, for any regulator
            or auditor.
          </div>
          <div>
            <b style={{ color: T.text }}>Metrc-native data model.</b> Lots map
            to Metrc packages with 24-character tags; trades generate transfer
            manifests with licensee, transporter, driver, vehicle, and
            per-package weights; intake performs accept/reject reconciliation —
            mirroring the objects a certified Metrc API integration writes in
            production.
          </div>
        </div>
      </div>
    </div>
  );
}
const Stat = ({ k, v, up }) => (
  <div>
    <div style={{ fontSize: 9, letterSpacing: "0.1em", color: T.mut2 }}>
      {k}
    </div>
    <div style={{ fontSize: 14, color: up ? T.up : T.text, marginTop: 2 }}>
      {v}
    </div>
  </div>
);
// ─────────── Deal card (negotiation + distribution) ───────────
function DealCard({
  deal: d,
  me,
  acct,
  open,
  onToggle,
  needsMe,
  cur,
  mode,
  lots,
  loads,
  prints,
  agent,
  actions,
}) {
  const [suggestPrice, setSuggestPrice] = useState(null);
  const [showDocs, setShowDocs] = useState(false);
  const t = cur(d);
  const total = t.lbs * t.price;
  const done = d.status === "closed";
  const dead = d.status === "rejected";
  const iAmSeller = d.sellerId === me.id;
  const counterparty = acct(iAmSeller ? d.buyerId : d.sellerId);
  const disclosed = d.status !== "offer" && !dead; // identity revealed on acceptance
  const stageIdx = Math.max(0, STATUSES.indexOf(d.status));
  const myTurn =
    d.status === "offer" && t.by !== (iAmSeller ? "seller" : "buyer");
  const [counterOpen, setCounterOpen] = useState(false);
  const listing = lots.find((l) => l.id === d.lotId);
  const load = (loads || []).find((l) => l.dealId === d.id);
  const rules = rulesFor(acct(d.sellerId).state);
  return (
    <div
      style={{
        background: T.panel,
        border: `1px solid ${needsMe ? T.amber : T.line}`,
        borderRadius: 8,
        overflow: "hidden",
        opacity: dead ? 0.55 : 1,
      }}
    >
      <div
        className="row"
        onClick={onToggle}
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "center",
          padding: "12px 14px",
          cursor: "pointer",
        }}
      >
        <span style={{ fontFamily: mono, fontWeight: 600, color: T.amber }}>
          {d.id}
        </span>
        <span style={{ fontWeight: 700 }}>{d.snap.product}</span>
        <span style={{ color: T.mut, fontSize: 11, fontFamily: mono }}>
          {iAmSeller ? "→ " : "← "}
          {counterparty.handle}
          {disclosed && (
            <span style={{ color: T.mut2 }}> · {counterparty.name}</span>
          )}
        </span>
        <span style={{ fontFamily: mono, fontSize: 11 }}>
          {fmt0(t.lbs)} lb @ ${fmt(t.price)} = ${fmt0(Math.round(total))}
        </span>
        <span
          style={{
            marginLeft: "auto",
            fontFamily: mono,
            fontSize: 11,
            color: dead ? T.down : done ? T.up : myTurn ? T.amber : T.text,
          }}
        >
          {myTurn ? "● RESPONSE NEEDED" : STATUS_LABEL[d.status]}
        </span>
      </div>
      {!dead && (
        <div style={{ display: "flex", gap: 4, padding: "0 14px 12px" }}>
          {STATUSES.map((s, i) => (
            <div key={s} style={{ flex: 1 }}>
              <div
                style={{
                  height: 4,
                  borderRadius: 2,
                  background: i <= stageIdx ? (done ? T.up : T.amber) : T.line,
                }}
              />
              <div
                style={{
                  fontSize: 8.5,
                  letterSpacing: "0.05em",
                  color: i <= stageIdx ? T.mut : T.mut2,
                  marginTop: 4,
                }}
              >
                {SHORT[s]}
              </div>
            </div>
          ))}
        </div>
      )}
      {!dead && (
        <NextLine deal={d} iAmSeller={iAmSeller} myTurn={myTurn} t={t} />
      )}
      {open && (
        <div
          style={{
            borderTop: `1px solid ${T.line}`,
            padding: 14,
            display: "grid",
            gap: 16,
          }}
          className="split"
        >
          <div style={{ minWidth: 0 }}>
            {mode === "deal" && (
              <>
                <div style={miniHead}>
                  NEGOTIATION — {iAmSeller ? "YOU ARE SELLER" : "YOU ARE BUYER"}
                </div>
                {d.thread.map((m, i) => {
                  const mineMsg =
                    (iAmSeller && m.by === "seller") ||
                    (!iAmSeller && m.by === "buyer");
                  return (
                    <div
                      key={i}
                      style={{
                        border: `1px solid ${T.line}`,
                        borderLeft: `2px solid ${
                          m.by === "seller" ? T.up : T.amber
                        }`,
                        borderRadius: 6,
                        padding: "8px 12px",
                        marginBottom: 8,
                        background: mineMsg ? T.panel2 : "transparent",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 10.5,
                          color: T.mut2,
                          fontFamily: mono,
                        }}
                      >
                        <span>
                          {m.by === "seller"
                            ? acct(d.sellerId).handle
                            : acct(d.buyerId).handle}
                          {mineMsg ? " (you)" : ""}
                          {i === d.thread.length - 1 ? " · CURRENT" : ""}
                        </span>
                        <span>{m.at}</span>
                      </div>
                      <div
                        style={{
                          fontFamily: mono,
                          fontSize: 12.5,
                          marginTop: 3,
                        }}
                      >
                        {fmt0(m.lbs)} lb @ ${fmt(m.price)}/lb · {m.payTerms} ·
                        deliver {m.window}
                      </div>
                      {m.note && (
                        <div
                          style={{ color: T.mut, fontSize: 11.5, marginTop: 3 }}
                        >
                          "{m.note}"
                        </div>
                      )}
                    </div>
                  );
                })}
                {d.status === "offer" &&
                  prints &&
                  (() => {
                    const fv = fairValue(
                      d.snap.cat,
                      prints,
                      (agent && agent.window) || 3
                    );
                    if (!fv) return null;
                    const delta = ((t.price - fv.fv) / fv.fv) * 100;
                    const buyerSide = !iAmSeller;
                    const favorable = buyerSide ? delta <= 1.5 : delta >= -1.5;
                    const suggested =
                      Math.round(fv.fv * (buyerSide ? 0.99 : 1.01) * 100) / 100;
                    return (
                      <div
                        style={{
                          border: `1px dashed ${T.amber}`,
                          borderRadius: 6,
                          padding: "9px 12px",
                          marginBottom: 8,
                          fontSize: 11.5,
                        }}
                      >
                        <span
                          style={{
                            fontFamily: mono,
                            fontWeight: 800,
                            color: T.amber,
                            fontSize: 10,
                            letterSpacing: "0.08em",
                          }}
                        >
                          ◈ AGENT READ
                        </span>
                        <div
                          style={{
                            color: T.mut,
                            marginTop: 4,
                            lineHeight: 1.55,
                          }}
                        >
                          Market value for {d.snap.cat}:{" "}
                          <b style={{ color: T.text, fontFamily: mono }}>
                            ${fmt(fv.fv)}
                          </b>
                          /lb ({fv.basis}). Current terms sit{" "}
                          <b
                            style={{
                              color:
                                Math.abs(delta) < 1
                                  ? T.up
                                  : delta > 0
                                  ? buyerSide
                                    ? T.warn
                                    : T.up
                                  : buyerSide
                                  ? T.up
                                  : T.warn,
                              fontFamily: mono,
                            }}
                          >
                            {delta >= 0 ? "+" : ""}
                            {fmt(delta, 1)}%
                          </b>{" "}
                          vs market —{" "}
                          {myTurn
                            ? favorable
                              ? "favorable for you; accepting here beats market."
                              : `consider countering near $${fmt(suggested)}.`
                            : "the Agent will re-read when terms change."}
                        </div>
                        {myTurn && !favorable && !counterOpen && (
                          <button
                            onClick={() => {
                              setSuggestPrice(suggested);
                              setCounterOpen(true);
                            }}
                            style={{
                              ...btnGhost(T.amber),
                              marginTop: 7,
                              padding: "7px 12px",
                              fontSize: 10.5,
                            }}
                          >
                            COUNTER AT AGENT PRICE · ${fmt(suggested)}
                          </button>
                        )}
                      </div>
                    );
                  })()}
                {d.status === "offer" &&
                  (myTurn ? (
                    counterOpen ? (
                      <CounterForm
                        base={suggestPrice ? { ...t, price: suggestPrice } : t}
                        onSubmit={(f) => {
                          actions.counter(d, f, iAmSeller ? "seller" : "buyer");
                          setCounterOpen(false);
                          setSuggestPrice(null);
                        }}
                        onCancel={() => {
                          setCounterOpen(false);
                          setSuggestPrice(null);
                        }}
                      />
                    ) : (
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          style={{ ...btnSolid(T.up), flex: 1 }}
                          onClick={() =>
                            actions.accept(d, iAmSeller ? "seller" : "buyer")
                          }
                        >
                          ACCEPT
                        </button>
                        <button
                          style={{ ...btnGhost(T.amber), flex: 1 }}
                          onClick={() => setCounterOpen(true)}
                        >
                          COUNTER
                        </button>
                        <button
                          style={{ ...btnGhost(T.down), flex: 1 }}
                          onClick={() =>
                            actions.rejectDeal(
                              d,
                              iAmSeller ? "seller" : "buyer"
                            )
                          }
                        >
                          REJECT
                        </button>
                      </div>
                    )
                  ) : (
                    <div
                      style={{
                        color: T.mut2,
                        fontSize: 11.5,
                        fontFamily: mono,
                      }}
                    >
                      Awaiting counterparty response…
                    </div>
                  ))}
              </>
            )}
            <div style={{ ...miniHead, marginTop: mode === "deal" ? 16 : 0 }}>
              CHAIN OF CUSTODY / EVENT LOG
            </div>
            <div
              style={{
                fontFamily: mono,
                fontSize: 10.5,
                color: T.mut,
                display: "flex",
                flexDirection: "column",
                gap: 5,
              }}
            >
              {d.log.map((e, i) => (
                <div
                  key={i}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "92px 1fr",
                    gap: 8,
                  }}
                >
                  <span style={{ color: T.mut2 }}>{e.at}</span>
                  <span>{e.ev}</span>
                </div>
              ))}
            </div>
          </div>
          <div style={{ minWidth: 260 }}>
            <div style={miniHead}>FULFILLMENT</div>
            <div
              style={{
                fontFamily: mono,
                fontSize: 11,
                color: T.mut,
                lineHeight: 1.85,
                marginBottom: 10,
              }}
            >
              Counterparty&nbsp;
              {disclosed ? (
                <span style={{ color: T.text }}>{counterparty.name}</span>
              ) : (
                <span style={{ color: T.mut2 }}>walled until acceptance</span>
              )}
              <br />
              {disclosed && (
                <>
                  License&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{counterparty.lic}
                  <br />
                </>
              )}
              Escrow&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;$
              {fmt0(Math.round(total))}{" "}
              {done
                ? "(released)"
                : d.status === "offer"
                ? "(opens on accept)"
                : "(held)"}
              <br />
              Manifest&nbsp;&nbsp;&nbsp;&nbsp;
              {d.manifest ? d.manifest.num : "—"}
              <br />
              {rules.tts} sync&nbsp;&nbsp;
              {(() => {
                const led = metrcLedger(d, rules, acct);
                const done = led.filter((r) => r.st === "SYNCED").length;
                return (
                  <span style={{ color: done === led.length ? T.up : T.warn }}>
                    {done}/{led.length} events ✓
                  </span>
                );
              })()}
            </div>
            <div
              style={{
                fontSize: 10.5,
                color: T.mut2,
                lineHeight: 1.6,
                marginBottom: 10,
                borderLeft: `2px solid ${T.line}`,
                paddingLeft: 9,
              }}
            >
              Governed by {rules.regulator} · {rules.cite}. {rules.testing}.{" "}
              {rules.transport}. Track-and-trace: {rules.ttsLong}. Intrastate
              only — product may not cross state lines.
            </div>
            {d.manifest && (
              <button
                onClick={() => actions.setManifestView(d.id)}
                style={{
                  ...btnGhost(T.amber),
                  width: "100%",
                  marginBottom: 10,
                }}
              >
                VIEW {rules.tts.toUpperCase()} TRANSFER MANIFEST
              </button>
            )}
            {d.status !== "offer" && !dead && (
              <button
                onClick={() => setShowDocs(true)}
                style={{ ...btnGhost(T.mut), width: "100%", marginBottom: 10 }}
              >
                CHAIN-OF-CUSTODY DOCUMENTS
              </button>
            )}
            {d.status === "accepted" && iAmSeller && (
              <PrepPanel
                deal={d}
                actions={actions}
                listing={listing}
                rules={rules}
                load={load}
              />
            )}
            {d.status === "accepted" && !iAmSeller && (
              <Hint>
                Seller is preparing your order — weighing & tagging packages in{" "}
                {rules.tts}, attaching the COA, booking a licensed transporter.
                The transfer manifest appears here once generated.
              </Hint>
            )}
            {d.status === "manifested" && iAmSeller && (
              <>
                <Hint>
                  Manifest is live. At pickup, verify driver ID and vehicle
                  plate against the manifest before releasing custody.
                </Hint>
                <button
                  onClick={() => actions.dispatch_(d)}
                  style={{ ...btnSolid(T.amber), width: "100%", marginTop: 8 }}
                >
                  DISPATCH — CUSTODY TO TRANSPORTER
                </button>
              </>
            )}
            {d.status === "manifested" && !iAmSeller && (
              <Hint>
                Packaged and manifested. Awaiting pickup by{" "}
                {d.transporter.name || "licensed transporter"}.
              </Hint>
            )}
            {d.status === "transit" && !iAmSeller && (
              <IntakePanel deal={d} t={t} actions={actions} rules={rules} />
            )}
            {d.status === "transit" && iAmSeller && (
              <Hint>
                In transit with {d.transporter.name}. Custody closes when the
                receiving licensee reconciles intake and accepts the transfer in
                {rules.tts}.
              </Hint>
            )}
            {d.status === "received" &&
              (!iAmSeller ? (
                <>
                  <Hint>
                    Intake reconciled, {rules.tts} transfer accepted. Release
                    escrow to close per agreed terms ({t.payTerms}).
                  </Hint>
                  <button
                    onClick={() => actions.closeDeal(d)}
                    style={{ ...btnSolid(T.up), width: "100%", marginTop: 8 }}
                  >
                    RELEASE ESCROW & CLOSE SALE
                  </button>
                </>
              ) : (
                <Hint>
                  Delivered and accepted in {rules.tts}. Awaiting escrow release
                  per
                  {t.payTerms}.
                </Hint>
              ))}
            {done && (
              <div
                style={{
                  border: `1px solid ${T.up}`,
                  borderRadius: 6,
                  padding: 10,
                  color: T.up,
                  fontSize: 12,
                  fontFamily: mono,
                }}
              >
                ✓ SALE CLOSED · $
                {fmt0(
                  Math.round(
                    (parseFloat(d.intake.receivedLbs) || t.lbs) * t.price
                  )
                )}{" "}
                settled · audit sealed
              </div>
            )}
          </div>
        </div>
      )}
      {showDocs && (
        <DocsModal
          deal={d}
          acct={acct}
          cur={cur}
          rules={rules}
          onClose={() => setShowDocs(false)}
        />
      )}
    </div>
  );
}
// ─────────── Seller prep ───────────
function PrepPanel({ deal: d, actions, listing, rules, load }) {
  const coaPassed = !listing || listing.coa === "Passed";
  const set = (k, v) =>
    actions.mutDeal(d.id, (x) => ({ ...x, prep: { ...x.prep, [k]: v } }));
  const setTr = (k, v) =>
    actions.mutDeal(d.id, (x) => ({
      ...x,
      transporter: { ...x.transporter, [k]: v },
    }));
  const tr = d.transporter;
  const trDone = tr.name && tr.lic && tr.driver && tr.vehicle;
  const ready =
    d.prep.weighed &&
    d.prep.coaAttached &&
    d.prep.transporterBooked &&
    trDone &&
    coaPassed;
  const [mode, setMode] = useState(load ? "board" : "none"); // none | board | manual
  const [lf, setLf] = useState({ window: "Jun 16–18", rate: 600 });
  return (
    <div>
      <div style={{ ...miniHead, marginTop: 4 }}>
        DELIVERY PREP — GATES MANIFEST
      </div>
      <Toggle
        on={d.prep.weighed}
        set={(v) => set("weighed", v)}
        label={`Lot weighed & packaged
· ${rules.tts} package tags applied`}
      />
      <Toggle
        on={d.prep.coaAttached && coaPassed}
        set={(v) => coaPassed && set("coaAttached", v)}
        label={
          coaPassed
            ? "Passing COA attached to each package"
            : "BLOCKED — batch COA still pending at lab"
        }
        blocked={!coaPassed}
      />
      <div style={{ ...miniHead, marginTop: 12 }}>
        TRANSPORT —{rules.transport.toUpperCase()}
      </div>
      {trDone ? (
        <div
          style={{
            border: `1px solid ${T.up}`,
            borderRadius: 6,
            padding: 10,
            fontSize: 11.5,
            color: T.mut,
            lineHeight: 1.6,
          }}
        >
          <span style={{ color: T.up, fontFamily: mono }}>
            ✓ CARRIER SECURED
          </span>
          <br />
          {tr.name} · {tr.lic}
          <br />
          Driver {tr.driver} · Vehicle {tr.vehicle} · Pickup{" "}
          {tr.depart || "TBD"}
          {load && (
            <>
              <br />
              <span style={{ color: T.mut2 }}>
                Via Load Board {load.id} · rate ${fmt0(load.rate)}
              </span>
            </>
          )}
        </div>
      ) : load && load.status === "open" ? (
        <div
          style={{
            border: `1px dashed ${T.line}`,
            borderRadius: 6,
            padding: 10,
            fontSize: 11.5,
            color: T.mut,
            lineHeight: 1.6,
          }}
        >
          <span style={{ color: T.warn, fontFamily: mono }}>
            ◷ POSTED TO LOAD BOARD —{load.id}
          </span>
          <br />
          Pickup {load.window} · rate ${fmt0(load.rate)} · visible to verified{" "}
          {load.state} carriers. The manifest unlocks the moment a licensed
          carrier claims it.
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            <button
              onClick={() => setMode("board")}
              style={{
                ...(mode === "board" ? btnSolid(T.amber) : btnGhost(T.mut)),
                flex: 1,
                padding: "8px 0",
                fontSize: 11,
              }}
            >
              POST TO LOAD BOARD
            </button>
            <button
              onClick={() => setMode("manual")}
              style={{
                ...(mode === "manual" ? btnSolid(T.amber) : btnGhost(T.mut)),
                flex: 1,
                padding: "8px 0",
                fontSize: 11,
              }}
            >
              MY OWN CARRIER
            </button>
          </div>
          {mode === "board" && (
            <div
              style={{
                border: `1px solid ${T.line}`,
                borderRadius: 6,
                padding: 10,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  color: T.mut,
                  lineHeight: 1.55,
                  marginBottom: 8,
                }}
              >
                List this funded order for pickup by a verified, licensed
                carrier. Carriers see lanes and rates — never lot pricing or
                identities until they claim.
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 8,
                }}
              >
                <label style={lbl}>
                  Pickup window
                  <input
                    style={inp}
                    value={lf.window}
                    onChange={(e) => setLf({ ...lf, window: e.target.value })}
                  />
                </label>
                <label style={lbl}>
                  Carrier rate ($)
                  <input
                    style={inp}
                    type="number"
                    value={lf.rate}
                    onChange={(e) => setLf({ ...lf, rate: +e.target.value })}
                  />
                </label>
              </div>
              <button
                onClick={() => actions.postLoad(d, lf)}
                style={{ ...btnSolid(T.amber), width: "100%", marginTop: 8 }}
              >
                POST LOAD
              </button>
            </div>
          )}
          {mode === "manual" && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
              }}
            >
              <input
                style={inp}
                placeholder="Carrier name"
                value={tr.name}
                onChange={(e) => setTr("name", e.target.value)}
              />
              <input
                style={inp}
                placeholder="Carrier license #"
                value={tr.lic}
                onChange={(e) => setTr("lic", e.target.value)}
              />
              <input
                style={inp}
                placeholder="Driver (full name)"
                value={tr.driver}
                onChange={(e) => setTr("driver", e.target.value)}
              />
              <input
                style={inp}
                placeholder="Vehicle plate / ID"
                value={tr.vehicle}
                onChange={(e) => setTr("vehicle", e.target.value)}
              />
              <input
                style={{ ...inp, gridColumn: "1 / -1" }}
                placeholder="Planned pickup (e.g. Jun 16
08:00)"
                value={tr.depart}
                onChange={(e) => setTr("depart", e.target.value)}
              />
              <button
                onClick={() => trDone && set("transporterBooked", true)}
                disabled={!trDone}
                style={{
                  ...btnGhost(T.amber),
                  gridColumn: "1 / -1",
                  opacity: trDone ? 1 : 0.4,
                }}
              >
                CONFIRM CARRIER BOOKED
              </button>
            </div>
          )}
        </>
      )}
      <button
        disabled={!ready}
        onClick={() => actions.generateManifest(d)}
        style={{
          ...btnSolid(T.amber),
          width: "100%",
          marginTop: 10,
          opacity: ready ? 1 : 0.4,
        }}
      >
        GENERATE {rules.tts.toUpperCase()} TRANSFER MANIFEST
      </button>
      {!ready && (
        <div style={{ fontSize: 10, color: T.mut2, marginTop: 6 }}>
          Both prep checks and a secured carrier
          {coaPassed ? "" : ", plus a passing COA,"} are required before the
          manifest can issue.
        </div>
      )}
    </div>
  );
}
// ─────────── Buyer intake ───────────
function IntakePanel({ deal: d, t, actions, rules }) {
  const set = (k, v) =>
    actions.mutDeal(d.id, (x) => ({ ...x, intake: { ...x.intake, [k]: v } }));
  const ik = d.intake;
  const rec = parseFloat(ik.receivedLbs);
  const hasWt = !isNaN(rec) && rec > 0;
  const varPct = hasWt ? ((rec - t.lbs) / t.lbs) * 100 : 0;
  const bigVar = hasWt && Math.abs(varPct) > 1;
  const ready = ik.manifestVerified && ik.sealsIntact && hasWt && ik.signed;
  return (
    <div>
      <div style={{ ...miniHead, marginTop: 4 }}>
        DELIVERY HANDLING — INTAKE PROCEDURE
      </div>
      <Toggle
        on={ik.manifestVerified}
        set={(v) => set("manifestVerified", v)}
        label={`Manifest
${d.manifest.num} matches driver ID & vehicle ${d.transporter.vehicle || ""}`}
      />
      <Toggle
        on={ik.sealsIntact}
        set={(v) => set("sealsIntact", v)}
        label={`Package seals intact ·
all ${rules.tts} tags present & scannable`}
      />
      <label style={{ ...lbl, marginTop: 8 }}>
        Received weight — licensed-premises scale (lb)
        <input
          style={inp}
          type="number"
          placeholder={String(t.lbs)}
          value={ik.receivedLbs}
          onChange={(e) => set("receivedLbs", e.target.value)}
        />
      </label>
      {hasWt && (
        <div
          style={{
            fontFamily: mono,
            fontSize: 11,
            marginTop: 5,
            color: bigVar ? T.down : T.up,
          }}
        >
          {varPct >= 0 ? "+" : ""}
          {fmt(varPct)}% vs manifested {fmt0(t.lbs)} lb
          {bigVar
            ? ` — variance
>1%: log discrepancy in ${rules.tts}; settlement adjusts to received weight`
            : " — within tolerance"}
        </div>
      )}
      <Toggle
        on={ik.signed}
        set={(v) => set("signed", v)}
        label="Receiving agent signature
captured"
      />
      <button
        disabled={!ready}
        onClick={() => actions.confirmReceipt(d)}
        style={{
          ...btnSolid(T.up),
          width: "100%",
          marginTop: 10,
          opacity: ready ? 1 : 0.4,
        }}
      >
        ACCEPT TRANSFER IN {rules.tts.toUpperCase()}
      </button>
    </div>
  );
}
// ─────────── State track-and-trace manifest document ───────────
function ManifestDoc({ deal: d, onClose }) {
  const m = d.manifest;
  const rules = rulesFor(m.origin.state);
  const t = d.thread[d.thread.length - 1];
  const totNet = m.packages.reduce((a, p) => a + p.net, 0);
  const totGross = m.packages.reduce((a, p) => a + p.gross, 0);
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        display: "grid",
        placeItems: "center",
        padding: 16,
        zIndex: 50,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: T.paper,
          color: T.paperInk,
          width: "min(680px, 100%)",
          maxHeight: "90vh",
          overflowY: "auto",
          borderRadius: 4,
          padding: "26px 30px",
          fontFamily: mono,
          fontSize: 12,
          boxShadow: "0 24px 60px rgba(20,27,34,0.25)",
          border: "1px solid #DCE1E8",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderBottom: "2px solid #161B22",
            paddingBottom: 10,
          }}
        >
          {" "}
          <div>
            <div
              style={{ fontWeight: 700, fontSize: 15, letterSpacing: "0.04em" }}
            >
              {rules.tts.toUpperCase()} TRANSFER MANIFEST
            </div>
            <div style={{ fontSize: 10.5, marginTop: 2 }}>
              Issued under {rules.regulator} · {rules.cite} · intrastate ·{" "}
              {m.origin.state}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 10.5 }}>MANIFEST NO.</div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{m.num}</div>
            <div style={{ fontSize: 10.5 }}>{m.createdAt}</div>
          </div>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 16,
            marginTop: 14,
          }}
        >
          <div>
            <div style={docH}>ORIGINATING LICENSEE</div>
            {m.origin.name}
            <br />
            {m.origin.lic}
            <br />
            {m.origin.premises}
          </div>
          <div>
            <div style={docH}>RECEIVING LICENSEE</div>
            {m.dest.name}
            <br />
            {m.dest.lic}
            <br />
            {m.dest.premises}
          </div>
          <div>
            <div style={docH}>TRANSPORTER</div>
            {m.transporter.name || "—"}
            <br />
            Lic:
            {m.transporter.lic || "—"}
            <br />
            Driver: {m.transporter.driver || "—"} · Vehicle:
            {m.transporter.vehicle || "—"}
          </div>
          <div>
            <div style={docH}>ROUTE / TIMING</div>Depart:{" "}
            {m.transporter.depart || "—"}
            <br />
            Direct route, no layovers
            <br />
            COA ref: {m.coaId} · Batch {d.snap.batch}
          </div>
        </div>
        <div style={{ ...docH, marginTop: 16 }}>
          PACKAGES ({m.packages.length})
        </div>
        <table
          style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}
        >
          <thead>
            <tr
              style={{ borderBottom: "1px solid #161B22", textAlign: "left" }}
            >
              <th style={docTd}>{rules.tts.toUpperCase()} PACKAGE TAG</th>
              <th style={docTd}>ITEM</th>
              <th style={{ ...docTd, textAlign: "right" }}>NET (lb)</th>
              <th style={{ ...docTd, textAlign: "right" }}>GROSS (lb)</th>
            </tr>
          </thead>
          <tbody>
            {m.packages.map((p) => (
              <tr
                key={p.tag}
                style={{ borderBottom: "1px solid rgba(22,27,34,0.2)" }}
              >
                <td style={docTd}>{p.tag}</td>
                <td style={docTd}>{d.snap.product}</td>
                <td style={{ ...docTd, textAlign: "right" }}>
                  {fmt(p.net, 1)}
                </td>
                <td style={{ ...docTd, textAlign: "right" }}>
                  {fmt(p.gross, 1)}
                </td>
              </tr>
            ))}
            <tr style={{ fontWeight: 700 }}>
              <td style={docTd} colSpan={2}>
                TOTAL · declared value ${fmt0(Math.round(t.lbs * t.price))}
              </td>
              <td style={{ ...docTd, textAlign: "right" }}>{fmt(totNet, 1)}</td>
              <td style={{ ...docTd, textAlign: "right" }}>
                {fmt(totGross, 1)}
              </td>
            </tr>
          </tbody>
        </table>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 24,
            marginTop: 28,
          }}
        >
          {[
            "RELEASED BY (ORIGIN AGENT)",
            "RECEIVED BY (DESTINATION AGENT)",
          ].map((s) => (
            <div key={s}>
              <div style={{ borderBottom: "1px solid #161B22", height: 26 }} />
              <div style={{ fontSize: 9.5, marginTop: 4 }}>
                {s} · SIGNATURE / DATE
              </div>
            </div>
          ))}
        </div>
        <div
          style={{
            fontSize: 9.5,
            marginTop: 18,
            lineHeight: 1.6,
            opacity: 0.75,
          }}
        >
          This manifest must accompany the shipment at all times. Any deviation
          from route, vehicle, or package contents must be reported to the state
          track-and-trace system immediately. Receiving licensee must reconcile
          weights and accept or reject each package in {rules.tts} upon intake.
        </div>
        <button
          onClick={onClose}
          style={{
            marginTop: 16,
            width: "100%",
            padding: "10px 0",
            border: "1px solid #161B22",
            background: "transparent",
            borderRadius: 4,
            fontFamily: disp,
            fontWeight: 700,
            letterSpacing: "0.06em",
            cursor: "pointer",
          }}
        >
          CLOSE
        </button>
      </div>
    </div>
  );
}
// ─────────── Forms ───────────
function OfferForm({ listing, onSubmit, onCancel }) {
  const [f, setF] = useState({
    lbs: listing.minLbs,
    price: listing.ask,
    window: "Jun 16–18",
    payTerms: listing.payTerms,
    note: "",
  });
  const ok = f.lbs >= listing.minLbs && f.lbs <= listing.lbs && f.price > 0;
  return (
    <div
      style={{
        background: T.panel2,
        border: `1px solid ${T.line}`,
        borderRadius: 8,
        padding: 12,
        marginTop: 8,
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: 8,
        }}
      >
        <label style={lbl}>
          Quantity (lb)
          <input
            style={inp}
            type="number"
            min={listing.minLbs}
            max={listing.lbs}
            value={f.lbs}
            onChange={(e) => setF({ ...f, lbs: +e.target.value })}
          />
        </label>
        <label style={lbl}>
          Offer ($/lb)
          <input
            style={inp}
            type="number"
            value={f.price}
            onChange={(e) => setF({ ...f, price: +e.target.value })}
          />
        </label>
        <label style={lbl}>
          Delivery window
          <input
            style={inp}
            value={f.window}
            onChange={(e) => setF({ ...f, window: e.target.value })}
          />
        </label>
        <label style={lbl}>
          Payment terms
          <select
            style={inp}
            value={f.payTerms}
            onChange={(e) => setF({ ...f, payTerms: e.target.value })}
          >
            {PAY_TERMS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
      <label style={{ ...lbl, marginTop: 8 }}>
        Note (no identifying info — handles only)
        <input
          style={inp}
          value={f.note}
          onChange={(e) => setF({ ...f, note: e.target.value })}
          placeholder="Optional"
        />
      </label>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontFamily: mono,
          fontSize: 11,
          color: T.mut,
          marginTop: 8,
        }}
      >
        <span>
          {f.price < listing.ask
            ? `−$${fmt(listing.ask - f.price)}/lb vs ask`
            : "at/above ask"}
        </span>{" "}
        <span style={{ color: T.text }}>
          Total ${fmt0(Math.round(f.lbs * f.price))}
        </span>{" "}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button
          disabled={!ok}
          onClick={() => onSubmit(f)}
          style={{ ...btnSolid(T.amber), flex: 2, opacity: ok ? 1 : 0.4 }}
        >
          SUBMIT OFFER
        </button>
        <button onClick={onCancel} style={{ ...btnGhost(T.mut), flex: 1 }}>
          CANCEL
        </button>
      </div>
    </div>
  );
}
function CounterForm({ base, onSubmit, onCancel }) {
  const [f, setF] = useState({
    lbs: base.lbs,
    price: base.price,
    window: base.window,
    payTerms: base.payTerms,
    note: "",
  });
  return (
    <div
      style={{ border: `1px solid ${T.line}`, borderRadius: 6, padding: 10 }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <label style={lbl}>
          Quantity (lb)
          <input
            style={inp}
            type="number"
            value={f.lbs}
            onChange={(e) => setF({ ...f, lbs: +e.target.value })}
          />
        </label>
        <label style={lbl}>
          Price ($/lb)
          <input
            style={inp}
            type="number"
            value={f.price}
            onChange={(e) => setF({ ...f, price: +e.target.value })}
          />
        </label>
        <label style={lbl}>
          Delivery window
          <input
            style={inp}
            value={f.window}
            onChange={(e) => setF({ ...f, window: e.target.value })}
          />
        </label>
        <label style={lbl}>
          Payment terms
          <select
            style={inp}
            value={f.payTerms}
            onChange={(e) => setF({ ...f, payTerms: e.target.value })}
          >
            {PAY_TERMS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
      <label style={{ ...lbl, marginTop: 8 }}>
        Note
        <input
          style={inp}
          value={f.note}
          onChange={(e) => setF({ ...f, note: e.target.value })}
        />
      </label>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button
          onClick={() => onSubmit(f)}
          style={{ ...btnSolid(T.amber), flex: 2 }}
        >
          SEND COUNTER
        </button>
        <button onClick={onCancel} style={{ ...btnGhost(T.mut), flex: 1 }}>
          CANCEL
        </button>
      </div>
    </div>
  );
}
// ─────────── Small pieces & styles ───────────
function Toggle({ on, set, label, blocked }) {
  return (
    <button
      onClick={() => !blocked && set(!on)}
      style={{
        display: "flex",
        gap: 9,
        alignItems: "flex-start",
        width: "100%",
        textAlign: "left",
        background: "none",
        border: "none",
        padding: "5px 0",
        color: blocked ? T.down : on ? T.mut : T.text,
        fontSize: 11.5,
        cursor: blocked ? "not-allowed" : "pointer",
      }}
    >
      <span
        style={{
          fontFamily: mono,
          color: blocked ? T.down : on ? T.up : T.mut2,
          lineHeight: "16px",
        }}
      >
        {blocked ? "✕" : on ? "✓" : "○"}
      </span>
      <span style={{ lineHeight: 1.45 }}>{label}</span>
    </button>
  );
}
const Hint = ({ children }) => (
  <div
    style={{
      fontSize: 11,
      color: T.mut,
      lineHeight: 1.6,
      border: `1px
solid ${T.line}`,
      borderRadius: 6,
      padding: "9px 11px",
    }}
  >
    {children}
  </div>
);
const Empty = ({ children }) => (
  <div style={{ color: T.mut2, padding: 24, textAlign: "center" }}>
    {children}
  </div>
);
const Badge = ({ n }) => (
  <span
    style={{
      marginLeft: 7,
      background: T.amber,
      color: "#FFFFFF",
      borderRadius: 999,
      padding: "1px 7px",
      fontSize: 10,
      fontWeight: 800,
    }}
  >
    {n}
  </span>
);
function Chip({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "6px 14px",
        borderRadius: 999,
        fontSize: 11.5,
        fontWeight: 600,
        letterSpacing: "0.04em",
        border: `1px solid ${active ? T.amber : T.line}`,
        background: active ? "rgba(22,110,79,0.08)" : "transparent",
        color: active ? T.amber : T.mut,
      }}
    >
      {children}
    </button>
  );
}
const CSS = `
@import
url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=IBM+Pl
ex+Mono:wght@400;500;600&display=swap');
* { box-sizing: border-box; }
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-thumb { background: #DCE1E8; border-radius: 4px; }
.row:hover { background: #EEF1F5; }
button { cursor: pointer; font-family: inherit; }
input, select, textarea { outline: none; font-family: inherit; }
input:focus, select:focus, textarea:focus, button:focus-visible { box-shadow: 0 0 0 1px #166E4F;
}
.split { grid-template-columns: 1.3fr 300px; }
@keyframes tapeScroll { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } }
.tape { display: inline-block; white-space: nowrap; animation: tapeScroll 45s linear infinite; }
.tape:hover { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) { .tape { animation: none; } }
@media (max-width: 920px) { .split { grid-template-columns: 1fr !important; } }
@media (max-width: 700px) {
button { min-height: 42px; }
input, select, textarea { min-height: 42px; font-size: 14px !important; }
td, th { padding: 10px 10px !important; }
}
`;
const panelHead = {
  padding: "8px 12px",
  fontSize: 10.5,
  letterSpacing: "0.1em",
  fontWeight: 700,
  color: T.mut,
  borderBottom: `1px solid ${T.line}`,
  background: "#EEF1F5",
};
const miniHead = {
  fontSize: 10,
  letterSpacing: "0.1em",
  fontWeight: 700,
  color: T.mut2,
  marginBottom: 8,
};
const lbl = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  fontSize: 10.5,
  color: T.mut,
  letterSpacing: "0.03em",
};
const inp = {
  background: "#EEF1F5",
  border: `1px solid ${T.line}`,
  borderRadius: 6,
  color: T.text,
  padding: "8px 10px",
  fontFamily: mono,
  fontSize: 12,
  width: "100%",
};
const tdS = { padding: "8px 12px" };
const docH = {
  fontSize: 9.5,
  fontWeight: 700,
  letterSpacing: "0.1em",
  marginBottom: 4,
  opacity: 0.7,
};
const docTd = { padding: "5px 6px" };
const pillS = {
  fontFamily: mono,
  fontSize: 9.5,
  border: `1px solid #DCE1E8`,
  borderRadius: 4,
  padding: "2px 7px",
  letterSpacing: "0.06em",
};
const btnTiny = {
  background: "none",
  border: `1px solid #DCE1E8`,
  color: "#828C9A",
  borderRadius: 6,
  padding: "5px 10px",
  fontSize: 10,
  fontFamily: "'IBM Plex Mono', monospace",
};
const btnAmber = {
  padding: "8px 16px",
  borderRadius: 6,
  fontWeight: 700,
  fontSize: 12,
  letterSpacing: "0.05em",
  border: `1px solid #166E4F`,
  background: "rgba(22,110,79,0.08)",
  color: "#166E4F",
};
const btnSolid = (c) => ({
  padding: "10px 12px",
  borderRadius: 6,
  border: "none",
  fontWeight: 800,
  letterSpacing: "0.06em",
  fontSize: 12,
  background: c,
  color: "#FFFFFF",
});
const btnGhost = (c) => ({
  padding: "10px 12px",
  borderRadius: 6,
  fontWeight: 700,
  letterSpacing: "0.05em",
  fontSize: 12,
  border: `1px solid ${c}`,
  background: "transparent",
  color: c,
});
// ─────────── Supply-chain dashboard strip ───────────
function DashStrip({ me, batches, lots, deals, loads, cur }) {
  const mine = deals.filter((d) => d.sellerId === me.id || d.buyerId === me.id);
  const fulfill = mine.filter((d) =>
    ["accepted", "manifested", "transit", "received"].includes(d.status)
  );
  const fulfillLbs = fulfill.reduce((a, d) => a + cur(d).lbs, 0);
  const closed = mine.filter((d) => d.status === "closed");
  const settledVal = closed.reduce((a, d) => {
    const t = cur(d);
    return a + (parseFloat(d.intake.receivedLbs) || t.lbs) * t.price;
  }, 0);
  let cells;
  if (me.role === "distributor") {
    const openLoads = loads.filter(
      (l) => l.status === "open" && l.state === me.state
    );
    const myLoads = loads.filter((l) => l.carrierId === me.id);
    const active = myLoads.filter((l) => {
      const d = deals.find((x) => x.id === l.dealId);
      return d && !["closed", "received"].includes(d.status);
    });
    const doneLoads = myLoads.filter((l) => {
      const d = deals.find((x) => x.id === l.dealId);
      return d && ["closed", "received"].includes(d.status);
    });
    const rev = doneLoads.reduce((a, l) => a + l.rate, 0);
    cells = [
      ["OPEN LOADS · " + me.state, String(openLoads.length)],
      ["ACTIVE HAULS", String(active.length)],
      ["COMPLETED", String(doneLoads.length)],
      ["HAUL REVENUE", "$" + fmt0(rev)],
    ];
  } else {
    const myB = batches.filter((b) => b.ownerId === me.id && !b.converted);
    const pipeLbs = myB.reduce((a, b) => a + (b.lbs || b.estLbs), 0);
    const floatLbs = lots
      .filter((l) => l.ownerId === me.id && l.lbs > 0)
      .reduce((a, l) => a + l.lbs, 0);
    cells = [];
    if (me.role === "cultivator")
      cells.push([
        "IN PRODUCTION",
        `${myB.length} batches ·
${fmt0(pipeLbs)} lb`,
      ]);
    if (me.role !== "buyer")
      cells.push(["FLOATING ON MARKET", `${fmt0(floatLbs)} lb`]);
    if (me.role !== "cultivator")
      cells.push([
        "OPEN OFFERS",
        String(mine.filter((d) => d.status === "offer").length),
      ]);
    cells.push([
      "IN FULFILLMENT",
      `${fulfill.length} orders · ${fmt0(fulfillLbs)} lb`,
    ]);
    cells.push(["SETTLED (LIFETIME)", `$${fmt0(Math.round(settledVal))}`]);
  }
  return (
    <div
      style={{
        display: "flex",
        gap: 0,
        borderBottom: `1px solid ${T.line}`,
        flexWrap: "wrap",
      }}
    >
      {cells.map(([k, v], i) => (
        <div
          key={k}
          style={{
            flex: "1 1 160px",
            padding: "10px 16px",
            borderRight: i < cells.length - 1 ? `1px solid ${T.line}` : "none",
          }}
        >
          <div style={{ fontSize: 9, letterSpacing: "0.1em", color: T.mut2 }}>
            {k}
          </div>
          <div
            style={{
              fontFamily: mono,
              fontSize: 13,
              marginTop: 3,
              color: T.text,
            }}
          >
            {v}
          </div>
        </div>
      ))}
    </div>
  );
}
// ─────────── Production pipeline (cultivator) ───────────
function ProductionView({
  batches,
  onStart,
  onAdvance,
  onYield,
  onCoa,
  onRetest,
  onList,
}) {
  const [showNew, setShowNew] = useState(false);
  const [listOn, setListOn] = useState(null);
  const active = batches.filter((b) => !b.converted);
  const shipped = batches.filter((b) => b.converted);
  return (
    <div style={{ padding: 12, display: "grid", gap: 12 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <div style={{ color: T.mut, fontSize: 11.5 }}>
          Production pipeline — every batch is tracked from grow room to market
          lot. The COA gate sits between cure and packaging; nothing lists
          without a passing lab result.
        </div>
        <button onClick={() => setShowNew(!showNew)} style={btnAmber}>
          {showNew ? "CANCEL" : "+ START BATCH"}
        </button>
      </div>
      {showNew && (
        <NewBatchForm
          onStart={(f) => {
            onStart(f);
            setShowNew(false);
          }}
        />
      )}
      {active.map((b) => {
        const failed = b.coa === "Failed";
        const canAdvance =
          b.stage < 4 &&
          !failed &&
          !(b.stage === 2 && !(b.lbs > 0)) &&
          !(b.stage === 3 && b.coa !== "Passed");
        return (
          <div
            key={b.id}
            style={{
              background: T.panel,
              border: `1px solid ${failed ? T.down : T.line}`,
              borderRadius: 8,
              padding: 14,
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 12,
                alignItems: "baseline",
              }}
            >
              <span
                style={{ fontFamily: mono, color: T.amber, fontWeight: 600 }}
              >
                {b.id}
              </span>
              <span style={{ fontWeight: 700 }}>{b.product}</span>
              <span style={{ color: T.mut, fontSize: 11 }}>
                {b.grade} · {b.room} · started
                {b.started}
              </span>
              <span
                style={{
                  marginLeft: "auto",
                  fontFamily: mono,
                  fontSize: 11,
                  color: failed ? T.down : T.mut,
                }}
              >
                {b.stage >= 2 && b.lbs > 0
                  ? `${fmt0(b.lbs)} lb actual`
                  : `~${fmt0(b.estLbs)} lb est`}
                {b.coa !== "—" && (
                  <>
                    {" "}
                    · COA{" "}
                    <span
                      style={{
                        color:
                          b.coa === "Passed"
                            ? T.up
                            : b.coa === "Failed"
                            ? T.down
                            : T.warn,
                      }}
                    >
                      {b.coa.toUpperCase()}
                    </span>
                  </>
                )}
              </span>
            </div>
            <div style={{ display: "flex", gap: 4, marginTop: 12 }}>
              {PROD_STAGES.map((s, i) => (
                <div key={s} style={{ flex: 1 }}>
                  <div
                    style={{
                      height: 4,
                      borderRadius: 2,
                      background:
                        i <= b.stage
                          ? failed && i === 3
                            ? T.down
                            : T.amber
                          : T.line,
                    }}
                  />
                  <div
                    style={{
                      fontSize: 8.5,
                      letterSpacing: "0.04em",
                      color: i <= b.stage ? T.mut : T.mut2,
                      marginTop: 4,
                    }}
                  >
                    {s.toUpperCase()}
                  </div>
                </div>
              ))}
            </div>
            <div
              style={{
                display: "flex",
                gap: 8,
                marginTop: 12,
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              {b.stage === 2 && (
                <label
                  style={{
                    ...lbl,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  Actual dry yield (lb)
                  <input
                    style={{ ...inp, width: 110 }}
                    type="number"
                    value={b.lbs || ""}
                    onChange={(e) => onYield(b, e.target.value)}
                  />
                </label>
              )}
              {b.stage === 3 && b.coa === "Pending lab" && (
                <>
                  <button style={btnGhost(T.up)} onClick={() => onCoa(b, true)}>
                    RECORD PASSING COA
                  </button>
                  <button
                    style={btnGhost(T.down)}
                    onClick={() => onCoa(b, false)}
                  >
                    RECORD FAILED COA
                  </button>
                </>
              )}
              {failed && (
                <button style={btnGhost(T.amber)} onClick={() => onRetest(b)}>
                  REMEDIATE & RESUBMIT
                </button>
              )}
              {b.stage < 4 && (
                <button
                  disabled={!canAdvance}
                  onClick={() => onAdvance(b)}
                  style={{
                    ...btnSolid(T.amber),
                    opacity: canAdvance ? 1 : 0.35,
                  }}
                >
                  ADVANCE → {PROD_STAGES[b.stage + 1].toUpperCase()}
                </button>
              )}
              {b.stage === 4 &&
                !b.converted &&
                (listOn === b.id ? (
                  <ListBatchForm
                    batch={b}
                    onSubmit={(f) => {
                      onList(b, f);
                      setListOn(null);
                    }}
                    onCancel={() => setListOn(null)}
                  />
                ) : (
                  <button
                    style={btnSolid(T.up)}
                    onClick={() => setListOn(b.id)}
                  >
                    LIST ON MARKET
                  </button>
                ))}
              {b.stage === 2 && !(b.lbs > 0) && (
                <span style={{ color: T.mut2, fontSize: 10.5 }}>
                  Record actual yield to submit for testing.
                </span>
              )}
              {b.stage === 3 && b.coa === "Pending lab" && (
                <span style={{ color: T.mut2, fontSize: 10.5 }}>
                  Awaiting lab — packaging is blocked until a passing COA is
                  recorded.
                </span>
              )}
            </div>
            <details style={{ marginTop: 10 }}>
              <summary
                style={{
                  color: T.mut2,
                  fontSize: 10.5,
                  cursor: "pointer",
                  fontFamily: mono,
                }}
              >
                BATCH LOG · {b.log.length} EVENTS
              </summary>
              <div
                style={{
                  fontFamily: mono,
                  fontSize: 10.5,
                  color: T.mut,
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  marginTop: 8,
                }}
              >
                {b.log.map((e, i) => (
                  <div
                    key={i}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "92px 1fr",
                      gap: 8,
                    }}
                  >
                    <span style={{ color: T.mut2 }}>{e.at}</span>
                    <span>{e.ev}</span>
                  </div>
                ))}
              </div>
            </details>
          </div>
        );
      })}
      {active.length === 0 && (
        <Empty>No active batches. Start one to begin the pipeline.</Empty>
      )}
      {shipped.length > 0 && (
        <div
          style={{
            background: T.panel,
            border: `1px solid ${T.line}`,
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          <div style={panelHead}>CONVERTED TO MARKET · {shipped.length}</div>
          {shipped.map((b) => (
            <div
              key={b.id}
              style={{
                display: "flex",
                gap: 12,
                padding: "9px 14px",
                borderTop: `1px
solid ${T.line}`,
                fontFamily: mono,
                fontSize: 11,
                flexWrap: "wrap",
              }}
            >
              <span style={{ color: T.amber }}>{b.id}</span>
              <span style={{ fontFamily: disp }}>{b.product}</span>
              <span style={{ color: T.mut }}>
                {fmt0(b.lbs)} lb · COA {b.coaId}
              </span>
              <span style={{ marginLeft: "auto", color: T.up }}>
                → {b.converted}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
function NewBatchForm({ onStart }) {
  const [f, setF] = useState({
    product: "",
    cat: "Flower",
    grade: "",
    room: "",
    estLbs: 200,
  });
  const s = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ok = f.product && +f.estLbs > 0;
  return (
    <div
      style={{
        background: T.panel,
        border: `1px solid ${T.line}`,
        borderRadius: 8,
        padding: 14,
      }}
    >
      <div style={miniHead}>START PRODUCTION BATCH</div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 10,
        }}
      >
        <label style={lbl}>
          Product
          <input
            style={inp}
            value={f.product}
            onChange={s("product")}
            placeholder="Indoor Flower — Grade A"
          />
        </label>
        <label style={lbl}>
          Category
          <select style={inp} value={f.cat} onChange={s("cat")}>
            {CATS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label style={lbl}>
          Grade / spec
          <input
            style={inp}
            value={f.grade}
            onChange={s("grade")}
            placeholder="≥25% THC · hand-trim"
          />
        </label>
        <label style={lbl}>
          Room / location
          <input
            style={inp}
            value={f.room}
            onChange={s("room")}
            placeholder="Flower Rm 2"
          />
        </label>
        <label style={lbl}>
          Estimated yield (lb)
          <input
            style={inp}
            type="number"
            value={f.estLbs}
            onChange={s("estLbs")}
          />
        </label>
      </div>
      <button
        disabled={!ok}
        onClick={() => onStart(f)}
        style={{ ...btnSolid(T.amber), marginTop: 12, opacity: ok ? 1 : 0.4 }}
      >
        START BATCH
      </button>
    </div>
  );
}
function ListBatchForm({ batch, onSubmit, onCancel }) {
  const [f, setF] = useState({
    lbs: batch.lbs,
    ask: 1000,
    minLbs: 25,
    terms: "Net 15",
  });
  const ok = +f.lbs > 0 && +f.lbs <= batch.lbs && +f.ask > 0;
  return (
    <div
      style={{
        display: "flex",
        gap: 8,
        flexWrap: "wrap",
        alignItems: "end",
        border: `1px solid
${T.line}`,
        borderRadius: 8,
        padding: 10,
      }}
    >
      <label style={lbl}>
        List (lb)
        <input
          style={{ ...inp, width: 100 }}
          type="number"
          max={batch.lbs}
          value={f.lbs}
          onChange={(e) => setF({ ...f, lbs: +e.target.value })}
        />
      </label>
      <label style={lbl}>
        Ask ($/lb)
        <input
          style={{ ...inp, width: 100 }}
          type="number"
          value={f.ask}
          onChange={(e) => setF({ ...f, ask: +e.target.value })}
        />
      </label>
      <label style={lbl}>
        Min (lb)
        <input
          style={{ ...inp, width: 90 }}
          type="number"
          value={f.minLbs}
          onChange={(e) => setF({ ...f, minLbs: +e.target.value })}
        />
      </label>
      <label style={lbl}>
        Terms
        <select
          style={{ ...inp, width: 150 }}
          value={f.terms}
          onChange={(e) => setF({ ...f, terms: e.target.value })}
        >
          {PAY_TERMS.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <button
        disabled={!ok}
        onClick={() => onSubmit(f)}
        style={{ ...btnSolid(T.up), opacity: ok ? 1 : 0.4 }}
      >
        PUBLISH
      </button>
      <button onClick={onCancel} style={btnGhost(T.mut)}>
        CANCEL
      </button>
    </div>
  );
}
// ─────────── End-to-end trace (production → settlement) ───────────
function TraceView({ me, batches, lots, deals, acct }) {
  const units =
    me.role === "cultivator"
      ? batches
          .filter((b) => b.ownerId === me.id)
          .map((b) => ({
            kind: "batch",
            id: b.id,
            label: `${b.id}
· ${b.product}`,
          }))
      : deals
          .filter(
            (d) =>
              (d.buyerId === me.id || d.sellerId === me.id) &&
              d.status !== "rejected"
          )
          .map((d) => ({
            kind: "deal",
            id: d.id,
            label: `${d.id} · ${d.snap.product}`,
          }));
  const [sel, setSel] = useState(units.length ? units[0].id : null);
  const unit = units.find((u) => u.id === sel);
  let phases = [],
    traceDeals = [];
  if (unit) {
    if (unit.kind === "batch") {
      const b = batches.find((x) => x.id === unit.id);
      const lot = lots.find((l) => l.batchRef === b.id);
      traceDeals = lot
        ? deals.filter((d) => d.lotId === lot.id && d.status !== "rejected")
        : [];
      phases = [
        { name: "PRODUCTION", events: b.log },
        lot && {
          name: `MARKET · ${lot.id}`,
          events: [
            {
              at: lot.listed,
              ev: `Floating on board —
${fmt0(lot.lbs)} lb remaining @ $${fmt(lot.ask)}/lb ask · COA ${lot.coaId}`,
            },
          ],
        },
        ...traceDeals.map((d) => ({
          name: `TRADE & DISTRIBUTION · ${d.id} ·
${STATUS_LABEL[d.status]}`,
          events: d.log,
        })),
      ].filter(Boolean);
    } else {
      const d = deals.find((x) => x.id === unit.id);
      traceDeals = [d];
      const lot = lots.find((l) => l.id === d.lotId);
      const b =
        lot && lot.batchRef ? batches.find((x) => x.id === lot.batchRef) : null;
      phases = [
        b && { name: `PRODUCTION · ${b.id}`, events: b.log },
        lot && {
          name: `MARKET · ${lot.id}`,
          events: [
            {
              at: lot.listed,
              ev: `Listed by
${acct(lot.ownerId).handle} — batch ${lot.batch}, COA ${lot.coaId}`,
            },
          ],
        },
        {
          name: `TRADE & DISTRIBUTION · ${STATUS_LABEL[d.status]}`,
          events: d.log,
        },
      ].filter(Boolean);
    }
  }
  return (
    <div style={{ padding: 12, display: "grid", gap: 12 }}>
      <div
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <span style={{ color: T.mut, fontSize: 11.5 }}>
          End-to-end chain of custody —{" "}
          {me.role === "cultivator"
            ? "pick a batch to follow it from grow room to settlement."
            : "pick an order to trace it back to the production batch."}
        </span>
        <select
          value={sel || ""}
          onChange={(e) => setSel(e.target.value)}
          style={{ ...inp, width: "auto", minWidth: 260 }}
        >
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
      </div>
      {!unit && <Empty>Nothing to trace yet.</Empty>}
      {/* METRC register per transaction — the system of record, organized */}
      {traceDeals
        .filter((d) => d.status !== "offer")
        .map((d) => (
          <MetrcPanel key={d.id} deal={d} acct={acct} />
        ))}
      {unit && traceDeals.every((d) => d.status === "offer") && (
        <div
          style={{
            color: T.mut2,
            fontSize: 11.5,
            fontFamily: mono,
            padding: "0 2px",
          }}
        >
          Metrc register opens on acceptance — license verification is the first
          sync event.
        </div>
      )}
      {phases.map((p) => (
        <div
          key={p.name}
          style={{
            background: T.panel,
            border: `1px solid ${T.line}`,
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          <div style={panelHead}>{p.name}</div>
          <div
            style={{
              padding: "12px 14px",
              fontFamily: mono,
              fontSize: 10.5,
              color: T.mut,
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            {p.events.map((e, i) => (
              <div
                key={i}
                style={{
                  display: "grid",
                  gridTemplateColumns: "92px 1fr",
                  gap: 8,
                }}
              >
                <span style={{ color: T.mut2 }}>{e.at}</span>
                <span>{e.ev}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
      {unit && (
        <div
          style={{
            color: T.mut2,
            fontSize: 10.5,
            fontFamily: mono,
            padding: "0 2px",
          }}
        >
          Every event above is part of the sealed audit record — production log,
          market listing, negotiation, the Metrc transfer manifest, custody
          transfers, intake reconciliation, and settlement.
        </div>
      )}
    </div>
  );
}
// ─────────── Guidance layer ───────────
function NextLine({ deal: d, iAmSeller, myTurn, t }) {
  const txt =
    d.status === "offer"
      ? myTurn
        ? "Your move — open the card to accept the current terms, counter, or reject. Nothing is binding until both sides accept."
        : "Counterparty is reviewing your terms. You'll see RESPONSE NEEDED here the moment it's your move."
      : d.status === "accepted"
      ? iAmSeller
        ? "Your move — open the card and complete delivery prep (weigh & tag, attach COA, book transporter) to unlock the Metrc transfer manifest."
        : "Nothing needed from you yet — the seller is prepping your order. We'll flag you here when it ships."
      : d.status === "manifested"
      ? iAmSeller
        ? "Your move — verify the driver and vehicle against the manifest at pickup, then dispatch to transfer custody."
        : "Packaged and manifested. You'll be prompted to run intake when it arrives."
      : d.status === "transit"
      ? iAmSeller
        ? "On the road. Custody closes when the buyer reconciles intake and accepts the transfer in Metrc."
        : "Your move on arrival — open the card and run the 4-step intake to accept the transfer in Metrc."
      : d.status === "received"
      ? iAmSeller
        ? `Delivered and accepted. Awaiting escrow release per ${t.payTerms}.`
        : "Final step — release escrow to pay the seller and close the sale."
      : "Complete — the full record of this trade lives in the Trace tab.";
  const active =
    (d.status === "offer" && myTurn) ||
    (iAmSeller && ["accepted", "manifested"].includes(d.status)) ||
    (!iAmSeller && ["transit", "received"].includes(d.status));
  return (
    <div
      style={{
        padding: "0 14px 12px",
        fontSize: 11,
        color: active ? T.amber : T.mut2,
        display: "flex",
        gap: 7,
      }}
    >
      <span style={{ fontFamily: mono }}>{active ? "▸" : "·"}</span>
      <span style={{ lineHeight: 1.5 }}>{txt}</span>
    </div>
  );
}
function HowTo({ title, steps, bare }) {
  const [open, setOpen] = useState(false);
  const body = (
    <>
      <button
        onClick={() => setOpen(!open)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          width: "100%",
          textAlign: "left",
          background: "none",
          border: "none",
          padding: bare ? "2px 0" : "10px 14px",
          color: T.mut,
          fontSize: 10.5,
          letterSpacing: "0.08em",
          fontWeight: 700,
        }}
      >
        <span style={{ fontFamily: mono, color: T.amber }}>
          {open ? "−" : "?"}
        </span>{" "}
        {title}
        <span
          style={{
            color: T.mut2,
            fontWeight: 400,
            letterSpacing: 0,
            textTransform: "none",
          }}
        >
          {open ? "" : "· tap for a quick guide"}
        </span>
      </button>
      {open && (
        <ol
          style={{
            margin: 0,
            padding: bare ? "0 0 6px 30px" : "0 14px 12px 42px",
            color: T.mut,
            fontSize: 11.5,
            lineHeight: 1.7,
            display: "flex",
            flexDirection: "column",
            gap: 5,
          }}
        >
          {steps.map((st, i) => (
            <li key={i}>{st}</li>
          ))}
        </ol>
      )}
    </>
  );
  return bare ? (
    <div
      style={{
        border: `1px dashed ${T.line}`,
        borderRadius: 8,
        padding: "6px 12px",
      }}
    >
      {body}
    </div>
  ) : (
    <div
      style={{
        margin: "12px 12px 0",
        border: `1px dashed ${T.line}`,
        borderRadius: 8,
      }}
    >
      {body}
    </div>
  );
}
// ─────────── Smart "next best action" banner ───────────
function GuideBanner({
  me,
  batches,
  lots,
  deals,
  loads,
  specs,
  prints,
  futures,
  agent,
  cur,
  jump,
}) {
  const mine = deals.filter((d) => d.sellerId === me.id || d.buyerId === me.id);
  const iAmSeller = (d) => d.sellerId === me.id;
  const actions = [];
  if (me.role === "distributor") {
    const open = loads.filter(
      (l) => l.status === "open" && l.state === me.state
    );
    const pickupReady = loads.filter(
      (l) =>
        l.carrierId === me.id &&
        (deals.find((x) => x.id === l.dealId) || {}).status === "manifested"
    );
    pickupReady.forEach((l) =>
      actions.push({
        label: `Manifest ready — head to pickup for ${l.id}
(${l.originArea})`,
        tab: "HAULS",
      })
    );
    open.forEach((l) =>
      actions.push({
        label: `Claim load ${l.id} — ${l.originArea} → ${l.destArea}
· $${fmt0(l.rate)}`,
        tab: "LOADS",
      })
    );
    if (!actions.length && !loads.some((l) => l.carrierId === me.id))
      actions.push({
        label:
          "Watch the Load Board — funded, escrow-secured hauls post there live",
        tab: "LOADS",
      });
  } else {
    mine
      .filter(
        (d) =>
          d.status === "offer" &&
          cur(d).by !== (iAmSeller(d) ? "seller" : "buyer")
      )
      .forEach((d) =>
        actions.push({
          label: `Respond to ${
            cur(d).by === "buyer" ? "offer" : "counter"
          } on ${d.snap.product} (${d.id})`,
          tab: "DEALS",
          deal: d.id,
        })
      );
    mine
      .filter((d) => iAmSeller(d) && d.status === "accepted")
      .forEach((d) =>
        actions.push({
          label: `Prep delivery for ${d.id} — weigh, tag & secure a carrier`,
          tab: "DIST",
          deal: d.id,
        })
      );
    mine
      .filter((d) => iAmSeller(d) && d.status === "manifested")
      .forEach((d) =>
        actions.push({
          label: `Dispatch ${d.id} — custody to carrier`,
          tab: "DIST",
          deal: d.id,
        })
      );
    mine
      .filter((d) => !iAmSeller(d) && d.status === "transit")
      .forEach((d) =>
        actions.push({
          label: `Run intake on arrival — ${d.id} is in transit to you`,
          tab: "DIST",
          deal: d.id,
        })
      );
    mine
      .filter((d) => !iAmSeller(d) && d.status === "received")
      .forEach((d) =>
        actions.push({
          label: `Release escrow & close ${d.id}`,
          tab: "DIST",
          deal: d.id,
        })
      );
    if (me.role === "cultivator") {
      batches
        .filter(
          (b) =>
            b.ownerId === me.id &&
            !b.converted &&
            b.stage === 3 &&
            b.coa === "Pending lab"
        )
        .forEach((b) =>
          actions.push({
            label: `Record lab result for batch ${b.id}`,
            tab: "PRODUCTION",
          })
        );
      batches
        .filter(
          (b) =>
            b.ownerId === me.id && !b.converted && b.stage === 2 && !(b.lbs > 0)
        )
        .forEach((b) =>
          actions.push({
            label: `Record dry yield for batch ${b.id}`,
            tab: "PRODUCTION",
          })
        );
      batches
        .filter((b) => b.ownerId === me.id && !b.converted && b.stage === 4)
        .forEach((b) =>
          actions.push({
            label: `List packaged batch ${b.id} on the market`,
            tab: "PRODUCTION",
          })
        );
      if (
        !actions.length &&
        !batches.some((b) => b.ownerId === me.id && !b.converted) &&
        !lots.some((l) => l.ownerId === me.id && l.lbs > 0)
      )
        actions.push({
          label:
            "Start a production batch or upload inventory to get product floating",
          tab: "PRODUCTION",
        });
    }
    if (me.role === "processor" && !actions.length) {
      if (!lots.some((l) => l.ownerId === me.id && l.lbs > 0))
        actions.push({
          label:
            "Source trim, biomass, or fresh frozen on the board — or list your extracts",
          tab: "MARKET",
        });
    }
    if (me.role === "buyer" && !actions.length && !mine.length)
      actions.push({
        label:
          "Browse the board and place your first offer — it takes under a minute",
        tab: "MARKET",
      });
    const opps = agentOpportunities(me, {
      lots,
      prints,
      specs,
      futures,
      agent,
    });
    if (opps.length)
      actions.push({ label: "◈ Agent: " + opps[0].title, tab: "AGENT" });
  }
  if (!actions.length)
    return (
      <div
        style={{
          padding: "8px 16px",
          borderBottom: `1px solid ${T.line}`,
          fontSize: 11,
          color: T.mut2,
          fontFamily: mono,
        }}
      >
        ✓ ALL CLEAR — nothing waiting on you. New offers, loads, arrivals, and
        lab gates will surface here.
      </div>
    );
  return (
    <div
      style={{
        display: "flex",
        gap: 8,
        padding: "8px 16px",
        borderBottom: `1px solid ${T.line}`,
        flexWrap: "wrap",
        alignItems: "center",
      }}
    >
      <span
        style={{
          fontSize: 9.5,
          letterSpacing: "0.1em",
          color: T.amber,
          fontWeight: 800,
        }}
      >
        NEXT BEST ACTION
      </span>
      {actions.slice(0, 3).map((a, i) => (
        <button
          key={i}
          onClick={() => jump(a.tab, a.deal)}
          style={{
            display: "flex",
            gap: 7,
            alignItems: "center",
            background: "rgba(22,110,79,0.07)",
            border: `1px solid ${T.amber}`,
            borderRadius: 999,
            padding: "5px 13px",
            color: T.amber,
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          ▸ {a.label}
        </button>
      ))}
      {actions.length > 3 && (
        <span style={{ color: T.mut2, fontSize: 10.5, fontFamily: mono }}>
          +{actions.length - 3} more
        </span>
      )}
    </div>
  );
}
// ─────────── First-run onboarding ───────────
function Onboarding({ me, onDone }) {
  const steps =
    me.role === "cultivator"
      ? [
          [
            "GROW",
            "Track every batch in Production — from planting to packaged, with the COA quality gate built in. Your records build themselves as you work.",
          ],
          [
            "LIST",
            "Convert packaged batches to market lots in one tap, or bulk-upload existing inventory by CSV. You appear to buyers only as " +
              me.handle +
              " — no names, no logos.",
          ],
          [
            "NEGOTIATE",
            "Offers arrive in Deals with a badge. Accept, counter, or reject — terms aren't binding until both sides accept, and escrow opens the moment they are.",
          ],
          [
            "DELIVER & GET PAID",
            "Distribution walks you through prep, the Metrc transfer manifest, and dispatch. When the buyer's intake clears, escrow releases to you automatically per your terms.",
          ],
        ]
      : me.role === "processor"
      ? [
          [
            "SOURCE",
            "Buy extraction inputs — trim, biomass, fresh frozen — straight off the board from verified " +
              me.state +
              " cultivators, COA attached, at prices you negotiate.",
          ],
          [
            "EXTRACT",
            "Your purchases trace back to the source batch forever. Run your process knowing every input's provenance is already on file.",
          ],
          [
            "LIST",
            "List your output — crude, distillate, live resin, isolate — in Extract Listings. You sell as " +
              me.handle +
              ": no names, no logos, just your settlement record.",
          ],
          [
            "SETTLE & TRACE",
            "Same escrow-protected lifecycle on both sides: negotiate, manifest, deliver, get paid. Every trade prints to the tape and your portal.",
          ],
        ]
      : me.role === "distributor"
      ? [
          [
            "CLAIM",
            "The Load Board lists funded, escrow-secured hauls from settled marketplace purchases — lane, weight, window, and rate up front.",
          ],
          [
            "MANIFEST",
            "Your driver and vehicle print directly onto the Metrc transfer manifest when you claim, so they must match at the dock.",
          ],
          [
            "HAUL",
            "Direct route, manifest on board. My Hauls shows live status from pickup readiness through delivered intake.",
          ],
          [
            "GET PAID",
            "Your rate releases when the receiving licensee's intake clears — same settlement rails that protect every trade here.",
          ],
        ]
      : [
          [
            "BROWSE",
            "The Market Board lists real lots from verified " +
              me.state +
              " licensees — graded, COA-checked, priced per pound, with each seller's settlement record visible.",
          ],
          [
            "OFFER",
            "Open a ticket on any lot: your quantity, your price, your delivery window, your payment terms. Counters come back in Deals with a badge.",
          ],
          [
            "ACCEPT",
            "When terms are agreed, identities unlock for compliance docs and your funds sit safely in escrow — the seller only gets paid after your intake clears.",
          ],
          [
            "RECEIVE & TRACE",
            "Run the guided intake when the truck arrives — manifest, seals, scale weight, signature. Then trace any order all the way back to the grow room, any time.",
          ],
        ];
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.75)",
        display: "grid",
        placeItems: "center",
        padding: 16,
        zIndex: 60,
      }}
    >
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 10,
          width: "min(520px, 100%)",
          padding: 22,
        }}
      >
        <div style={{ fontWeight: 800, fontSize: 16, letterSpacing: "0.05em" }}>
          WELCOME,{" "}
          <span style={{ color: T.amber, fontFamily: mono }}>{me.handle}</span>
        </div>
        <div style={{ color: T.mut, fontSize: 11.5, marginTop: 4 }}>
          Your {me.tier} seat is active and your license is verified. Here's the
          whole platform in four moves:
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            marginTop: 16,
          }}
        >
          {steps.map(([h, b], i) => (
            <div key={h} style={{ display: "flex", gap: 12 }}>
              <span
                style={{
                  fontFamily: mono,
                  color: T.amber,
                  fontWeight: 700,
                  fontSize: 13,
                  minWidth: 18,
                }}
              >
                {i + 1}
              </span>
              <div>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 12,
                    letterSpacing: "0.06em",
                  }}
                >
                  {h}
                </div>
                <div
                  style={{
                    color: T.mut,
                    fontSize: 11.5,
                    lineHeight: 1.55,
                    marginTop: 2,
                  }}
                >
                  {b}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div
          style={{
            color: T.mut2,
            fontSize: 10.5,
            marginTop: 14,
            lineHeight: 1.55,
          }}
        >
          The amber NEXT BEST ACTION bar at the top always tells you the single
          most useful thing to do — you can run your whole operation from it.
          Tap "?" on any tab for a quick guide.
        </div>
        <button
          onClick={onDone}
          style={{ ...btnSolid(T.amber), width: "100%", marginTop: 14 }}
        >
          ENTER THE MARKET
        </button>
      </div>
    </div>
  );
}
// ─────────── NYSE-style settlement tape ───────────
function TapeTicker({ prints }) {
  const last = prints.slice(-18);
  const items = last
    .map((p) => {
      const prior = [...prints]
        .reverse()
        .find((q) => q.code === p.code && q.seq < p.seq);
      const chg = prior ? ((p.price - prior.price) / prior.price) * 100 : 0;
      return { ...p, chg, hasPrior: !!prior };
    })
    .reverse();
  const cell = (p, k) => (
    <span key={k} style={{ marginRight: 38 }}>
      <span style={{ color: "#4ED9A4", fontWeight: 700 }}>{p.code}</span>{" "}
      <span style={{ color: "#F2F4F7" }}>${fmt(p.price)}</span>
      <span style={{ color: "#828C9A" }}> ×{fmt0(p.lbs)}lb </span>
      {p.hasPrior && (
        <span style={{ color: p.chg >= 0 ? "#3DDC97" : "#FF7B72" }}>
          {p.chg >= 0 ? "▲" : "▼"}
          {fmt(Math.abs(p.chg), 1)}%
        </span>
      )}
      <span style={{ color: "#828C9A" }}>
        {" "}
        {p.at.split(" ").slice(0, 2).join(" ")}
      </span>
    </span>
  );
  return (
    <div
      style={{
        overflow: "hidden",
        borderBottom: `1px solid ${T.line}`,
        background: "#10141A",
        padding: "7px 0",
        fontFamily: mono,
        fontSize: 12,
      }}
    >
      <div className="tape">
        <span
          style={{
            marginRight: 38,
            color: "#828C9A",
            fontWeight: 700,
            letterSpacing: "0.08em",
            fontSize: 10,
          }}
        >
          SETTLED TRADES — LIVE TAPE
        </span>
        {items.map((p, i) => cell(p, "a" + i))}
        <span
          style={{
            marginRight: 38,
            color: "#828C9A",
            fontWeight: 700,
            letterSpacing: "0.08em",
            fontSize: 10,
          }}
        >
          SETTLED TRADES — LIVE TAPE
        </span>
        {items.map((p, i) => cell(p, "b" + i))}
      </div>
    </div>
  );
}
// ─────────── User portal: my desk, my market ───────────
function PortalView({ me, prints, deals, lots, batches, acct, cur, jump }) {
  const mine = deals.filter((d) => d.sellerId === me.id || d.buyerId === me.id);
  const myPrints = prints.filter(
    (p) => p.sellerId === me.id || p.buyerId === me.id
  );
  const iSold = (p) => p.sellerId === me.id;
  const relCats = [
    ...new Set([
      ...myPrints.map((p) => p.cat),
      ...mine.map((d) => d.snap.cat),
      ...(me.role === "cultivator"
        ? lots.filter((l) => l.ownerId === me.id).map((l) => l.cat)
        : []),
    ]),
  ];
  const cats = relCats.length ? relCats : CATS;
  const [selCat, setSelCat] = useState(cats[0]);
  const activeCat = cats.includes(selCat) ? selCat : cats[0];
  const catPrints = prints.filter((p) => p.cat === activeCat);
  const lastP = catPrints[catPrints.length - 1];
  const firstP = catPrints[0];
  const trend =
    lastP && firstP && firstP !== lastP
      ? ((lastP.price - firstP.price) / firstP.price) * 100
      : 0;
  const mktAvg = catPrints.length
    ? catPrints.reduce((a, p) => a + p.price, 0) / catPrints.length
    : 0;
  const myCatPrints = myPrints.filter((p) => p.cat === activeCat);
  const myAvg = myCatPrints.length
    ? myCatPrints.reduce((a, p) => a + p.price, 0) / myCatPrints.length
    : 0;
  const edge = mktAvg && myAvg ? ((myAvg - mktAvg) / mktAvg) * 100 : 0;
  const lifeVal = myPrints.reduce((a, p) => a + p.lbs * p.price, 0);
  const lifeLbs = myPrints.reduce((a, p) => a + p.lbs, 0);
  const openDeals = mine.filter((d) =>
    ["accepted", "manifested", "transit", "received"].includes(d.status)
  );
  const escrowHeld = openDeals.reduce((a, d) => {
    const t = cur(d);
    return a + t.lbs * t.price;
  }, 0);
  let chart = null;
  if (catPrints.length >= 2) {
    const w = 640,
      h = 150,
      pad = 8;
    const lo = Math.min(...catPrints.map((p) => p.price)),
      hi = Math.max(...catPrints.map((p) => p.price));
    const span = hi - lo || 1;
    const pts = catPrints.map((p, i) => [
      pad + (i / (catPrints.length - 1)) * (w - pad * 2),
      pad + (1 - (p.price - lo) / span) * (h - pad * 2),
    ]);
    chart = {
      w,
      h,
      lo,
      hi,
      line: pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "),
      area:
        `${pad},${h} ` +
        pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ") +
        ` ${w - pad},${h}`,
      mine: catPrints.map((p, i) => ({
        x: pts[i][0],
        y: pts[i][1],
        my: p.sellerId === me.id || p.buyerId === me.id,
      })),
    };
  }
  return (
    <div style={{ padding: 12, display: "grid", gap: 12 }}>
      <div
        style={{
          display: "flex",
          gap: 14,
          alignItems: "baseline",
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            fontFamily: mono,
            fontSize: 19,
            color: T.amber,
            fontWeight: 700,
          }}
        >
          {me.handle}
        </span>
        <span style={{ color: T.mut, fontSize: 12 }}>
          {
            {
              cultivator: "Cultivator",
              processor: "Processor",
              buyer: "Buyer",
              distributor: "Carrier",
            }[me.role]
          }{" "}
          seat · {me.state} · {me.tier} · member since {me.joined}
        </span>
        <span
          style={{
            marginLeft: "auto",
            fontFamily: mono,
            fontSize: 11,
            color: T.up,
          }}
        >
          LICENSE ✓ VERIFIED · METRC SYNCED
        </span>
      </div>
      <PortfolioHero
        myPrints={myPrints}
        escrowHeld={escrowHeld}
        role={me.role}
      />
      <div
        style={{
          display: "grid",
          gap: 10,
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
        }}
      >
        {[
          ["LIFETIME SETTLED", "$" + fmt0(Math.round(lifeVal))],
          ["VOLUME SETTLED", fmt0(lifeLbs) + " lb"],
          ["TRADES PRINTED", String(myPrints.length)],
          ["OPEN ORDERS", String(openDeals.length)],
          ["ESCROW IN MOTION", "$" + fmt0(Math.round(escrowHeld))],
          ["FILL RATE", me.stats.fillRate + "%"],
        ].map(([k, v]) => (
          <div
            key={k}
            style={{
              background: T.panel,
              border: `1px solid ${T.line}`,
              borderRadius: 8,
              padding: "12px 14px",
            }}
          >
            <div
              style={{
                fontSize: 9.5,
                letterSpacing: "0.09em",
                color: T.mut2,
                fontWeight: 700,
              }}
            >
              {k}
            </div>
            <div style={{ fontFamily: mono, fontSize: 17, marginTop: 4 }}>
              {v}
            </div>
          </div>
        ))}
      </div>
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div style={panelHead}>SETTLEMENT PRICE RECORD — YOUR MARKETS</div>
        <div style={{ padding: 14 }}>
          <div
            style={{
              display: "grid",
              gap: 8,
              gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
              marginBottom: 12,
            }}
          >
            {cats.map((c) => (
              <CatCard
                key={c}
                cat={c}
                prints={prints}
                active={c === activeCat}
                onClick={() => setSelCat(c)}
              />
            ))}
          </div>
          {lastP ? (
            <>
              <div
                style={{
                  display: "flex",
                  gap: 16,
                  flexWrap: "wrap",
                  alignItems: "baseline",
                  fontFamily: mono,
                }}
              >
                <span style={{ fontSize: 21 }}>
                  ${fmt(lastP.price)}
                  <span style={{ fontSize: 11, color: T.mut2 }}>
                    /lb last print
                  </span>
                </span>
                <span
                  style={{ color: trend >= 0 ? T.up : T.down, fontSize: 12 }}
                >
                  {trend >= 0 ? "▲" : "▼"} {fmt(Math.abs(trend), 1)}% over
                  record
                </span>
                <span style={{ color: T.mut, fontSize: 11 }}>
                  market avg ${fmt(mktAvg)} ·{catPrints.length} prints
                </span>
                {myCatPrints.length > 0 && (
                  <span
                    style={{ marginLeft: "auto", fontSize: 11, color: T.mut }}
                  >
                    your avg ${fmt(myAvg)} —{" "}
                    <b style={{ color: edge >= 0 ? T.up : T.warn }}>
                      {fmt(Math.abs(edge), 1)}% {edge >= 0 ? "above" : "below"}{" "}
                      market
                    </b>
                  </span>
                )}
              </div>
              {chart && (
                <svg
                  viewBox={`0 0 ${chart.w} ${chart.h}`}
                  style={{ width: "100%", height: 150, marginTop: 10 }}
                  aria-label={`${activeCat} settlement price record`}
                >
                  <defs>
                    <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor={T.amber}
                        stopOpacity="0.16"
                      />
                      <stop offset="100%" stopColor={T.amber} stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <polygon points={chart.area} fill="url(#pg)" />
                  <polyline
                    points={chart.line}
                    fill="none"
                    stroke={T.amber}
                    strokeWidth="2"
                  />
                  {chart.mine.map(
                    (p, i) =>
                      p.my && (
                        <circle
                          key={i}
                          cx={p.x}
                          cy={p.y}
                          r="3.5"
                          fill={T.amber}
                          stroke="#fff"
                          strokeWidth="1.5"
                        />
                      )
                  )}
                  <text
                    x="10"
                    y="16"
                    fill={T.mut2}
                    fontSize="10"
                    fontFamily={mono}
                  >
                    H ${fmt(chart.hi)}
                  </text>
                  <text
                    x="10"
                    y={chart.h - 8}
                    fill={T.mut2}
                    fontSize="10"
                    fontFamily={mono}
                  >
                    L ${fmt(chart.lo)}
                  </text>
                </svg>
              )}
              <div style={{ fontSize: 10.5, color: T.mut2, marginTop: 6 }}>
                Line = every settled print in {activeCat} on the platform ·
                marked dots are your trades · prices print the moment escrow
                releases.
              </div>
            </>
          ) : (
            <Empty>
              No settlements in {activeCat} yet — this record builds as trades
              print to the tape.
            </Empty>
          )}
        </div>
      </div>
      <div className="split" style={{ display: "grid", gap: 12 }}>
        <div
          style={{
            background: T.panel,
            border: `1px solid ${T.line}`,
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          <div style={panelHead}>MY SETTLEMENTS · {myPrints.length}</div>
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontFamily: mono,
                fontSize: 11.5,
                minWidth: 560,
              }}
            >
              <thead>
                <tr style={{ color: T.mut2, fontSize: 10, textAlign: "left" }}>
                  {[
                    "DATE",
                    "SIDE",
                    "PRODUCT",
                    "LBS",
                    "$/LB",
                    "VALUE",
                    "COUNTERPARTY",
                  ].map((h) => (
                    <th key={h} style={tdS}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...myPrints].reverse().map((p) => (
                  <tr key={p.id} style={{ borderTop: `1px solid ${T.line}` }}>
                    <td style={tdS}>{p.at}</td>
                    <td
                      style={{
                        ...tdS,
                        color: iSold(p) ? T.up : T.amber,
                        fontWeight: 600,
                      }}
                    >
                      {iSold(p) ? "SOLD" : "BOUGHT"}
                    </td>
                    <td style={{ ...tdS, fontFamily: disp }}>{p.product}</td>
                    <td style={tdS}>{fmt0(p.lbs)}</td>
                    <td style={tdS}>${fmt(p.price)}</td>
                    <td style={tdS}>${fmt0(Math.round(p.lbs * p.price))}</td>
                    <td style={{ ...tdS, color: T.mut }}>
                      {acct(iSold(p) ? p.buyerId : p.sellerId).handle || "—"}
                    </td>
                  </tr>
                ))}
                {myPrints.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        ...tdS,
                        color: T.mut2,
                        textAlign: "center",
                        padding: 18,
                      }}
                    >
                      Your settled trades will appear here and print to the live
                      tape.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        <div
          style={{
            background: T.panel,
            border: `1px solid ${T.line}`,
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          <div style={panelHead}>OPEN COMMITMENTS</div>
          <div style={{ padding: "6px 0" }}>
            {openDeals.length === 0 && (
              <Empty>
                Nothing in motion. Accepted orders show here until they settle.
              </Empty>
            )}
            {openDeals.map((d) => {
              const t = cur(d);
              return (
                <button
                  key={d.id}
                  className="row"
                  onClick={() => jump("DIST", d.id)}
                  style={{
                    display: "flex",
                    gap: 10,
                    alignItems: "center",
                    width: "100%",
                    textAlign: "left",
                    background: "none",
                    border: "none",
                    borderTop: `1px solid ${T.line}`,
                    padding: "10px 14px",
                    color: T.text,
                    fontSize: 12,
                  }}
                >
                  <span
                    style={{
                      fontFamily: mono,
                      color: T.amber,
                      fontWeight: 600,
                    }}
                  >
                    {d.id}
                  </span>
                  <span>{d.snap.product}</span>
                  <span
                    style={{ fontFamily: mono, color: T.mut, fontSize: 11 }}
                  >
                    {fmt0(t.lbs)} lb · ${fmt0(Math.round(t.lbs * t.price))}
                  </span>
                  <span
                    style={{
                      marginLeft: "auto",
                      fontFamily: mono,
                      fontSize: 10.5,
                      color: T.mut,
                    }}
                  >
                    {STATUS_LABEL[d.status]} ▸
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <Wire deals={deals} />
    </div>
  );
}
// ─────────── Carrier load board ───────────
function LoadBoard({ me, loads, acct, onClaim }) {
  const [claimOn, setClaimOn] = useState(null);
  const [cf, setCf] = useState({ driver: "", vehicle: "" });
  const open = loads.filter((l) => l.status === "open" && l.state === me.state);
  const blocked = loads.filter(
    (l) => l.status === "open" && l.state !== me.state
  );
  return (
    <div style={{ padding: 12, display: "grid", gap: 12 }}>
      <HowTo
        bare
        title="HOW THE LOAD BOARD WORKS"
        steps={[
          "Every load is a funded, escrow-secured order from the marketplace — purchased and committed before it ever posts here.",
          "You see lane, product class, weight, pickup window, and rate. Lot pricing and party identities stay walled until you claim.",
          "Claiming requires your driver and vehicle — they go straight onto the " +
            rulesFor(me.state).tts +
            " transfer manifest, so they must match at pickup.",
          "Once you claim, the lane and contacts unlock and the seller is notified. Your haul appears under My Hauls until intake completes at the destination.",
        ]}
      />
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div style={panelHead}>
          OPEN LOADS · {me.state} · {open.length}
        </div>
        {open.length === 0 && (
          <Empty>
            No open loads in {me.state} right now. Funded orders post here the
            moment sellers list them for pickup.
          </Empty>
        )}
        {open.map((l) => (
          <div
            key={l.id}
            style={{ borderTop: `1px solid ${T.line}`, padding: "12px 14px" }}
          >
            <div
              style={{
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
                alignItems: "baseline",
              }}
            >
              <span
                style={{ fontFamily: mono, color: T.amber, fontWeight: 700 }}
              >
                {l.id}
              </span>
              <span style={{ fontWeight: 600 }}>
                {l.originArea} → {l.destArea}
              </span>
              <span style={{ color: T.mut, fontSize: 12 }}>
                {l.product} · {fmt0(l.lbs)} lb
              </span>
              <span style={{ fontFamily: mono, fontSize: 12 }}>
                pickup {l.window}
              </span>
              <span
                style={{ marginLeft: "auto", fontFamily: mono, fontSize: 15 }}
              >
                ${fmt0(l.rate)}
                <span style={{ fontSize: 10, color: T.mut2 }}> rate</span>
              </span>
            </div>
            {claimOn === l.id ? (
              <div
                style={{
                  marginTop: 10,
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr auto auto",
                  gap: 8,
                  alignItems: "end",
                }}
              >
                <label style={lbl}>
                  Driver (full legal name)
                  <input
                    style={inp}
                    value={cf.driver}
                    onChange={(e) => setCf({ ...cf, driver: e.target.value })}
                  />
                </label>
                <label style={lbl}>
                  Vehicle plate / ID
                  <input
                    style={inp}
                    value={cf.vehicle}
                    onChange={(e) => setCf({ ...cf, vehicle: e.target.value })}
                  />
                </label>
                <button
                  disabled={!cf.driver || !cf.vehicle}
                  onClick={() => {
                    onClaim(l, cf);
                    setClaimOn(null);
                    setCf({ driver: "", vehicle: "" });
                  }}
                  style={{
                    ...btnSolid(T.amber),
                    opacity: cf.driver && cf.vehicle ? 1 : 0.4,
                  }}
                >
                  CONFIRM CLAIM
                </button>
                <button
                  onClick={() => setClaimOn(null)}
                  style={btnGhost(T.mut)}
                >
                  CANCEL
                </button>
              </div>
            ) : (
              <button
                onClick={() => setClaimOn(l.id)}
                style={{ ...btnGhost(T.amber), marginTop: 10 }}
              >
                CLAIM LOAD
              </button>
            )}
            <div style={{ fontSize: 10.5, color: T.mut2, marginTop: 8 }}>
              Escrow-secured · driver & vehicle print to the{" "}
              {rulesFor(l.state).tts} manifest · payment on completed intake at
              destination
            </div>
          </div>
        ))}
      </div>
      {blocked.length > 0 && (
        <div style={{ color: T.mut2, fontSize: 11, fontFamily: mono }}>
          {blocked.length} load{blocked.length !== 1 ? "s" : ""} in other states
          hidden — your license is {me.state}-issued and transfers are
          intrastate only.
        </div>
      )}
    </div>
  );
}
// ─────────── Carrier hauls ───────────
function HaulsView({ me, loads, deals, acct }) {
  const mine = loads.filter((l) => l.carrierId === me.id);
  return (
    <div style={{ padding: 12, display: "grid", gap: 10 }}>
      {mine.length === 0 && (
        <Empty>
          No hauls yet — claim a load from the Load Board to get rolling.
        </Empty>
      )}
      {mine.map((l) => {
        const d = deals.find((x) => x.id === l.dealId);
        const st = d ? d.status : "—";
        const done = st === "closed" || st === "received";
        return (
          <div
            key={l.id}
            style={{
              background: T.panel,
              border: `1px solid ${T.line}`,
              borderRadius: 8,
              padding: 14,
            }}
          >
            <div
              style={{
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
                alignItems: "baseline",
              }}
            >
              <span
                style={{ fontFamily: mono, color: T.amber, fontWeight: 700 }}
              >
                {l.id}
              </span>
              <span style={{ fontWeight: 600 }}>
                {l.originArea} → {l.destArea}
              </span>
              <span style={{ color: T.mut, fontSize: 12 }}>
                {l.product} · {fmt0(l.lbs)} lb · pickup
                {l.window}
              </span>
              <span
                style={{
                  marginLeft: "auto",
                  fontFamily: mono,
                  fontSize: 12,
                  color: done ? T.up : T.text,
                }}
              >
                {st === "manifested"
                  ? "MANIFEST READY — HEAD TO PICKUP"
                  : st === "transit"
                  ? "IN TRANSIT (YOU HAVE CUSTODY)"
                  : done
                  ? "DELIVERED ✓ · $" + fmt0(l.rate) + " EARNED"
                  : "AWAITING MANIFEST"}
              </span>
            </div>
            {d && (
              <div
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  color: T.mut,
                  marginTop: 8,
                  lineHeight: 1.7,
                }}
              >
                Origin&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{acct(d.sellerId).name} ·
                {acct(d.sellerId).premises}
                <br />
                Destination&nbsp;{acct(d.buyerId).name} ·{" "}
                {acct(d.buyerId).premises}
                <br />
                Manifest&nbsp;&nbsp;&nbsp;
                {d.manifest
                  ? d.manifest.num
                  : "issuing — seller is finalizing prep"}{" "}
                · Driver {l.driver} · Vehicle {l.vehicle}
              </div>
            )}
            <div style={{ fontSize: 10.5, color: T.mut2, marginTop: 8 }}>
              Manifest must travel with the load. Direct route only — any
              deviation must be reported to {rulesFor(l.state).tts} immediately.
            </div>
          </div>
        );
      })}
    </div>
  );
}
// ─────────── Chain-of-custody document pack ───────────
function DocsModal({ deal: d, acct, cur, rules, onClose }) {
  const t = cur(d);
  const seller = acct(d.sellerId),
    buyer = acct(d.buyerId);
  const findAt = (sub) => {
    const e = d.log.find((x) => x.ev.includes(sub));
    return e ? e.at : null;
  };
  const rec = parseFloat(d.intake.receivedLbs) || t.lbs;
  const docs = [
    {
      key: "PO",
      title: "PURCHASE ORDER",
      num: "PO-" + d.id,
      at: findAt("Terms accepted"),
      ready: !!findAt("Terms accepted"),
    },
    {
      key: "DO",
      title: "DELIVERY ORDER",
      num: "DO-" + d.id,
      at: findAt("transfer manifest generated"),
      ready: !!d.manifest,
    },
    {
      key: "INV",
      title: "INVOICE",
      num: "INV-" + d.id,
      at: findAt("Custody") || findAt("transfer manifest generated"),
      ready: !!d.manifest,
    },
    {
      key: "RCT",
      title: "SETTLED ACCOUNT RECEIPT",
      num: "RCT-" + d.id,
      at: findAt("Escrow released"),
      ready: d.status === "closed",
    },
    {
      key: "TLOG",
      title: "TRANSPORT LOG",
      num: "TL-" + d.id,
      at: findAt("Custody") || (d.manifest && d.manifest.createdAt),
      ready: !!d.manifest,
    },
  ];
  const [sel, setSel] = useState("PO");
  const doc = docs.find((x) => x.key === sel);
  const Row = ({ k, v }) => (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "170px 1fr",
        gap: 10,
        padding: "4px 0",
        borderBottom: "1px solid rgba(22,27,34,0.12)",
      }}
    >
      <span style={{ opacity: 0.65 }}>{k}</span>
      <span>{v}</span>
    </div>
  );
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(20,27,34,0.55)",
        display: "grid",
        placeItems: "center",
        padding: 16,
        zIndex: 50,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: T.paper,
          color: T.paperInk,
          width: "min(640px, 100%)",
          maxHeight: "90vh",
          overflowY: "auto",
          borderRadius: 6,
          padding: "22px 26px",
          fontFamily: mono,
          fontSize: 12,
          border: `1px solid
${T.line}`,
          boxShadow: "0 24px 60px rgba(20,27,34,0.25)",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            marginBottom: 14,
          }}
        >
          {docs.map((x) => (
            <button
              key={x.key}
              onClick={() => x.ready && setSel(x.key)}
              style={{
                padding: "7px 12px",
                borderRadius: 5,
                fontFamily: disp,
                fontWeight: 700,
                fontSize: 10.5,
                letterSpacing: "0.05em",
                border: `1px solid ${
                  sel === x.key ? "#161B22" : "rgba(22,27,34,0.25)"
                }`,
                background: sel === x.key ? "#161B22" : "transparent",
                color:
                  sel === x.key
                    ? "#fff"
                    : x.ready
                    ? "#161B22"
                    : "rgba(22,27,34,0.35)",
                cursor: x.ready ? "pointer" : "not-allowed",
              }}
            >
              {x.title}
              {!x.ready && " ◷"}
            </button>
          ))}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderBottom: "2px solid #161B22",
            paddingBottom: 8,
          }}
        >
          {" "}
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{doc.title}</div>
            <div style={{ fontSize: 10.5, marginTop: 2 }}>
              SOLUTIONIST · licensed cannabis commodity platform ·{" "}
              {seller.state}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontWeight: 700 }}>{doc.num}</div>
            <div style={{ fontSize: 10.5 }}>{doc.at || "pending"}</div>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          {sel === "PO" && (
            <>
              <Row k="BUYER" v={`${buyer.name} · ${buyer.lic}`} />
              <Row k="SELLER" v={`${seller.name} · ${seller.lic}`} />
              <Row
                k="PRODUCT"
                v={`${d.snap.product} · batch ${d.snap.batch}`}
              />
              <Row k="QUANTITY" v={`${fmt0(t.lbs)} lb @ $${fmt(t.price)}/lb`} />
              <Row
                k="ORDER VALUE"
                v={`$${fmt0(Math.round(t.lbs * t.price))} — funded to escrow
on acceptance`}
              />
              <Row k="PAYMENT TERMS" v={t.payTerms} />
              <Row k="DELIVERY WINDOW" v={t.window} />
              <Row
                k="GOVERNING RULES"
                v={`${rules.regulator} · ${rules.cite}`}
              />
            </>
          )}
          {sel === "DO" &&
            (d.manifest ? (
              <>
                <Row k="SHIP FROM" v={`${seller.name} · ${seller.premises}`} />
                <Row k="DELIVER TO" v={`${buyer.name} · ${buyer.premises}`} />
                <Row
                  k="CARRIER"
                  v={`${d.transporter.name} · ${d.transporter.lic}`}
                />
                <Row
                  k="DRIVER / VEHICLE"
                  v={`${d.transporter.driver} · ${d.transporter.vehicle}`}
                />
                <Row k="PICKUP" v={d.transporter.depart || t.window} />
                <Row
                  k="MANIFEST REF"
                  v={`${rules.tts} ${d.manifest.num} — must accompany the
load`}
                />
                <Row
                  k="CARGO"
                  v={`${d.snap.product} · ${fmt0(t.lbs)} lb ·
${d.manifest.packages.length} tagged packages`}
                />
                <Row
                  k="ROUTE"
                  v="Direct route only · deviations reported to track-and-trace
immediately"
                />
              </>
            ) : (
              <div style={{ opacity: 0.6 }}>
                Issues when the transfer manifest is generated.
              </div>
            ))}
          {sel === "INV" &&
            (d.manifest ? (
              <>
                <Row k="BILL TO" v={`${buyer.name} · ${buyer.lic}`} />
                <Row k="REMIT TO" v={`${seller.name} (via platform escrow)`} />
                <Row
                  k="LINE ITEM"
                  v={`${d.snap.product} — ${fmt0(t.lbs)} lb @ $${fmt(
                    t.price
                  )}/lb`}
                />
                <Row
                  k="AMOUNT DUE"
                  v={`$${fmt0(Math.round(t.lbs * t.price))}`}
                />
                <Row
                  k="TERMS"
                  v={`${t.payTerms} — funds held in escrow; release on accepted
intake`}
                />
                <Row
                  k="REFERENCES"
                  v={`PO-${d.id} · ${rules.tts} ${d.manifest.num} · COA
${d.manifest.coaId}`}
                />
                {d.status === "closed" && rec !== t.lbs && (
                  <Row
                    k="ADJUSTMENT"
                    v={`Settled on
received weight: ${fmt(rec, 1)} lb → $${fmt0(Math.round(rec * t.price))}`}
                  />
                )}
              </>
            ) : (
              <div style={{ opacity: 0.6 }}>Issues at shipment.</div>
            ))}
          {sel === "TLOG" &&
            (d.manifest ? (
              <>
                <Row
                  k="CARRIER"
                  v={`${d.transporter.name} · ${d.transporter.lic}`}
                />
                <Row
                  k="DRIVER / VEHICLE"
                  v={`${d.transporter.driver} · ${d.transporter.vehicle}`}
                />
                <Row
                  k="MANIFEST"
                  v={`${rules.tts} ${d.manifest.num} · ${
                    d.manifest.packages.length
                  }
packages · ${fmt(
                    d.manifest.packages.reduce((a, p) => a + p.gross, 0),
                    1
                  )} lb gross`}
                />
                <Row k="PICKUP" v={d.transporter.depart || t.window} />
                <Row
                  k="ROUTE"
                  v="Direct route — no layovers; deviations reported to track-and-trace
immediately"
                />
                <Row
                  k="CUSTODY EVENTS"
                  v={
                    d.log
                      .filter((e) =>
                        /Load Board|claimed by carrier|Custody|Intake complete/.test(
                          e.ev
                        )
                      )
                      .map((e) => `${e.at} — ${e.ev}`)
                      .join(" • ") || "Awaiting dispatch"
                  }
                />
                <Row
                  k="DELIVERY"
                  v={
                    d.status === "received" || d.status === "closed"
                      ? `Confirmed — ${fmt(
                          parseFloat(d.intake.receivedLbs) || t.lbs,
                          1
                        )} lb received at
${acct(d.buyerId).premises}; transfer accepted in ${rules.tts}`
                      : "In progress"
                  }
                />
              </>
            ) : (
              <div style={{ opacity: 0.6 }}>
                Issues when the transfer manifest is generated.
              </div>
            ))}
          {sel === "RCT" &&
            (d.status === "closed" ? (
              <>
                <Row k="STATUS" v="PAID IN FULL — ESCROW RELEASED" />
                <Row
                  k="AMOUNT SETTLED"
                  v={`$${fmt0(Math.round(rec * t.price))} (${fmt(rec, 1)} lb
received @ $${fmt(t.price)}/lb)`}
                />
                <Row k="PAID TO" v={`${seller.name} · ${seller.lic}`} />
                <Row k="PAID BY" v={`${buyer.name} · ${buyer.lic} (escrow)`} />
                <Row k="SETTLED" v={findAt("Escrow released") || "—"} />
                <Row
                  k="REFERENCES"
                  v={`PO-${d.id} · INV-${d.id} · DO-${d.id} · ${rules.tts}
${d.manifest ? d.manifest.num : "—"}`}
                />
                <Row
                  k="BALANCE"
                  v="$0.00 — account closed, audit record sealed"
                />
              </>
            ) : (
              <div style={{ opacity: 0.6 }}>
                Issues when escrow releases and the sale closes.
              </div>
            ))}
        </div>
        <div
          style={{
            fontSize: 9.5,
            marginTop: 16,
            lineHeight: 1.6,
            opacity: 0.7,
          }}
        >
          ◈ AGENT DOCUMENT PIPELINE — each document for {d.id} is assembled by
          the Agent the instant its trigger event seals: Purchase Order at
          acceptance → {rules.tts} Transfer Manifest + Delivery Order + Invoice
          at manifest → Transport Log through custody → Settled Account Receipt
          at escrow release. Zero manual paperwork; every document
          cross-references the others and the sealed event log.
        </div>
        <button
          onClick={onClose}
          style={{
            marginTop: 14,
            width: "100%",
            padding: "10px 0",
            border: "1px solid #161B22",
            background: "transparent",
            borderRadius: 5,
            fontFamily: disp,
            fontWeight: 700,
            letterSpacing: "0.05em",
            cursor: "pointer",
          }}
        >
          CLOSE
        </button>
      </div>
    </div>
  );
}
// ─────────── Robinhood × Bloomberg layer ───────────
// Spark: tiny inline sparkline from a numeric series
function Spark({ vals, color, w = 84, h = 26 }) {
  if (!vals || vals.length < 2) return <svg width={w} height={h} />;
  const lo = Math.min(...vals),
    hi = Math.max(...vals),
    span = hi - lo || 1;
  const pts = vals
    .map(
      (v, i) =>
        `${(i / (vals.length - 1)) * (w - 2) + 1},${
          (1 - (v - lo) / span) * (h - 4) + 2
        }`
    )
    .join(" ");
  return (
    <svg width={w} height={h} style={{ display: "block" }} aria-hidden="true">
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
// CatCard: Robinhood watchlist tile — price, change, sparkline
function CatCard({ cat, prints, active, onClick }) {
  const ps = prints.filter((p) => p.cat === cat);
  const vals = ps.map((p) => p.price);
  const last = vals[vals.length - 1];
  const prev = vals.length > 1 ? vals[vals.length - 2] : null;
  const chg = prev ? ((last - prev) / prev) * 100 : 0;
  const up = chg >= 0;
  const col = vals.length > 1 ? (up ? T.up : T.down) : T.mut2;
  return (
    <button
      onClick={onClick}
      style={{
        textAlign: "left",
        background: T.panel,
        borderRadius: 10,
        padding: "10px 12px",
        cursor: "pointer",
        border: `1.5px solid ${active ? T.amber : T.line}`,
        boxShadow: active ? "0 1px 6px rgba(22,110,79,0.15)" : "none",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
        }}
      >
        <span style={{ fontWeight: 700, fontSize: 12.5 }}>{cat}</span>
        {vals.length > 1 && (
          <span
            style={{
              fontFamily: mono,
              fontSize: 11,
              color: col,
              fontWeight: 600,
            }}
          >
            {up ? "▲" : "▼"}
            {fmt(Math.abs(chg), 1)}%
          </span>
        )}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "end",
          marginTop: 4,
        }}
      >
        <span style={{ fontFamily: mono, fontSize: 15 }}>
          {last ? "$" + fmt(last) : "—"}
        </span>
        <Spark vals={vals} color={col} />
      </div>
      <div
        style={{ fontSize: 9.5, color: T.mut2, marginTop: 2, fontFamily: mono }}
      >
        {ps.length ? ps.length + " prints" : "no prints yet"}
      </div>
    </button>
  );
}
// MonitorGrid: Bloomberg-style market monitor across all printed categories
function MonitorGrid({ prints, active, onPick }) {
  const cats = ALL_CATS.filter((c) => prints.some((p) => p.cat === c));
  if (!cats.length) return null;
  return (
    <div style={{ marginBottom: 12 }}>
      <div
        style={{
          fontSize: 10,
          letterSpacing: "0.09em",
          fontWeight: 700,
          color: T.mut2,
          marginBottom: 8,
        }}
      >
        MARKET MONITOR — SETTLED PRINTS BY CLASS
      </div>
      <div
        style={{
          display: "grid",
          gap: 8,
          gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
        }}
      >
        {cats.map((c) => (
          <CatCard
            key={c}
            cat={c}
            prints={prints}
            active={active === c}
            onClick={() => onPick(active === c ? "All" : c)}
          />
        ))}
      </div>
    </div>
  );
}
// Wire: Bloomberg-style platform activity feed, assembled from sealed event logs
function Wire({ deals }) {
  const parseAt = (at) => {
    const t = Date.parse((at || "").replace(",", "") + " 2026");
    return isNaN(t) ? 0 : t;
  };
  const feed = deals
    .filter((d) => d.status !== "rejected")
    .flatMap((d) => d.log.map((e) => ({ ...e, ref: d.id })))
    .sort((a, b) => parseAt(b.at) - parseAt(a.at))
    .slice(0, 14);
  if (!feed.length) return null;
  return (
    <div
      style={{
        background: T.panel,
        border: `1px solid ${T.line}`,
        borderRadius: 8,
        overflow: "hidden",
      }}
    >
      <div style={panelHead}>MARKET WIRE — LIVE PLATFORM ACTIVITY</div>
      <div
        style={{
          fontFamily: mono,
          fontSize: 11,
          maxHeight: 260,
          overflowY: "auto",
        }}
      >
        {feed.map((e, i) => (
          <div
            key={i}
            style={{
              display: "grid",
              gridTemplateColumns: "88px 70px 1fr",
              gap: 10,
              padding: "7px 14px",
              borderTop: i ? `1px solid ${T.line}` : "none",
            }}
          >
            <span style={{ color: T.mut2 }}>{e.at}</span>
            <span style={{ color: T.amber, fontWeight: 600 }}>{e.ref}</span>
            <span style={{ color: T.mut, lineHeight: 1.45 }}>{e.ev}</span>
          </div>
        ))}
      </div>
      <div
        style={{
          padding: "7px 14px",
          borderTop: `1px solid ${T.line}`,
          fontSize: 10,
          color: T.mut2,
        }}
      >
        Assembled live from sealed chain-of-custody logs · identities shown by
        handle until disclosure
      </div>
    </div>
  );
}
// PortfolioHero: Robinhood-style headline — your settled book at a glance
function PortfolioHero({ myPrints, escrowHeld, role }) {
  const cum = [];
  let run = 0;
  myPrints.forEach((p) => {
    run += p.lbs * p.price;
    cum.push(run);
  });
  const total = run;
  const lastTrade = myPrints[myPrints.length - 1];
  const lastVal = lastTrade ? lastTrade.lbs * lastTrade.price : 0;
  const col = T.up;
  return (
    <div
      style={{
        background: T.panel,
        border: `1px solid ${T.line}`,
        borderRadius: 12,
        padding: "18px 20px",
        display: "flex",
        gap: 20,
        alignItems: "center",
        flexWrap: "wrap",
      }}
    >
      <div style={{ flex: "1 1 220px" }}>
        <div style={{ fontSize: 11, color: T.mut, fontWeight: 600 }}>
          Lifetime settled on SOLUTIONIST
        </div>
        <div
          style={{
            fontFamily: mono,
            fontSize: 34,
            fontWeight: 600,
            letterSpacing: "-0.01em",
            marginTop: 2,
          }}
        >
          ${fmt0(Math.round(total))}
        </div>
        {lastTrade ? (
          <div
            style={{ fontSize: 12, color: col, fontWeight: 600, marginTop: 2 }}
          >
            ▲ ${fmt0(Math.round(lastVal))} last print{" "}
            <span style={{ color: T.mut2, fontWeight: 400 }}>
              · {lastTrade.at}
            </span>
          </div>
        ) : (
          <div style={{ fontSize: 12, color: T.mut2, marginTop: 2 }}>
            Your first settled trade will print here and to the tape.
          </div>
        )}
        {escrowHeld > 0 && (
          <div style={{ fontSize: 11.5, color: T.mut, marginTop: 6 }}>
            <span style={{ fontFamily: mono, color: T.warn }}>
              ${fmt0(Math.round(escrowHeld))}
            </span>{" "}
            protected in escrow on open orders
          </div>
        )}
      </div>
      <div style={{ flex: "1 1 260px", minWidth: 200 }}>
        {cum.length > 1 ? (
          <Spark vals={cum} color={col} w={320} h={72} />
        ) : (
          <div
            style={{
              height: 72,
              display: "grid",
              placeItems: "center",
              color: T.mut2,
              fontSize: 11,
              border: `1px dashed ${T.line}`,
              borderRadius: 8,
            }}
          >
            Settlement curve builds with every closed trade
          </div>
        )}
      </div>
    </div>
  );
}
// ─────────── Mobile app bottom navigation ───────────
function BottomNav({ tabs, tab, setTab, attn }) {
  return (
    <div
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 40,
        background: T.panel,
        borderTop: `1px solid ${T.line}`,
        display: "flex",
        overflowX: "auto",
        boxShadow: "0 -4px 16px rgba(20,27,34,0.08)",
      }}
    >
      {tabs.map(([k, l]) => {
        const active = tab === k;
        const n = attn[k] || 0;
        return (
          <button
            key={k}
            onClick={() => setTab(k)}
            style={{
              flex: "1 0 76px",
              padding: "9px 4px 11px",
              border: "none",
              background: "none",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 3,
              position: "relative",
            }}
          >
            <span
              style={{
                width: 26,
                height: 3,
                borderRadius: 2,
                background: active ? T.amber : "transparent",
              }}
            />
            <span
              style={{
                fontSize: 10.5,
                fontWeight: active ? 800 : 600,
                color: active ? T.amber : T.mut,
                whiteSpace: "nowrap",
              }}
            >
              {l}
              {n > 0 && (
                <span
                  style={{
                    marginLeft: 4,
                    background: T.amber,
                    color: "#fff",
                    borderRadius: 999,
                    padding: "0 5px",
                    fontSize: 9,
                    fontWeight: 800,
                  }}
                >
                  {n}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
// ─────────── Fulfillment flow map: the whole pipeline on one line ───────────
function FlowMap() {
  const steps = [
    {
      n: "1",
      t: "ACCEPT",
      who: "Both",
      doc: "PO issues · escrow funds",
      c: T.amber,
    },
    { n: "2", t: "PREP", who: "Seller", doc: "Weigh · tag · COA", c: T.amber },
    {
      n: "3",
      t: "MANIFEST",
      who: "Seller + Carrier",
      doc: "Metrc manifest · DO · Invoice",
      c: T.amber,
    },
    {
      n: "4",
      t: "DISPATCH",
      who: "Seller → Carrier",
      doc: "Custody transfers",
      c: T.amber,
    },
    {
      n: "5",
      t: "INTAKE",
      who: "Buyer",
      doc: "Weigh · verify · accept in Metrc",
      c: T.amber,
    },
    {
      n: "6",
      t: "SETTLE",
      who: "Escrow",
      doc: "Receipt · prints to tape",
      c: T.up,
    },
  ];
  return (
    <div
      style={{
        background: T.panel,
        border: `1px solid ${T.line}`,
        borderRadius: 8,
        padding: "12px 14px",
        overflowX: "auto",
      }}
    >
      <div
        style={{
          fontSize: 10,
          letterSpacing: "0.09em",
          fontWeight: 700,
          color: T.mut2,
          marginBottom: 10,
        }}
      >
        THE FULFILLMENT FLOW — ONE BUTTON PER STEP, THE PLATFORM HANDS IT
        BETWEEN PARTIES
      </div>
      <div style={{ display: "flex", gap: 0, minWidth: 620 }}>
        {steps.map((st, i) => (
          <div
            key={st.n}
            style={{
              flex: 1,
              display: "flex",
              alignItems: "flex-start",
              gap: 0,
            }}
          >
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 999,
                    background: st.c,
                    color: "#fff",
                    display: "grid",
                    placeItems: "center",
                    fontSize: 10,
                    fontWeight: 800,
                    fontFamily: mono,
                  }}
                >
                  {st.n}
                </span>
                <span
                  style={{
                    fontWeight: 800,
                    fontSize: 11,
                    letterSpacing: "0.04em",
                  }}
                >
                  {st.t}
                </span>
              </div>
              <div
                style={{
                  fontSize: 10,
                  color: T.mut,
                  marginTop: 4,
                  paddingLeft: 26,
                }}
              >
                {st.who}
              </div>
              <div
                style={{
                  fontSize: 9.5,
                  color: T.mut2,
                  marginTop: 1,
                  paddingLeft: 26,
                  lineHeight: 1.4,
                }}
              >
                {st.doc}
              </div>
            </div>
            {i < steps.length - 1 && (
              <span
                style={{ color: T.line, fontSize: 16, padding: "1px 6px 0 0" }}
              >
                ›
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
// ═══════════ AGENT MATCHING ENGINE ═══════════
// Deterministic, auditable scoring — every suggestion explains itself.
const TIERS_BY_CAT = {
  Flower: [
    "Any",
    "Indoor — Grade A",
    "Indoor — Grade B",
    "Greenhouse",
    "Outdoor",
  ],
  "Fresh Frozen": ["Any"],
  Trim: ["Any"],
  Biomass: ["Any"],
  "Crude Oil": ["Any"],
  Distillate: ["Any"],
  "Live Resin": ["Any"],
  Isolate: ["Any"],
};
const tierMatches = (tier, lot) => {
  if (!tier || tier === "Any") return true;
  if (tier === "Indoor — Grade A")
    return /Indoor/.test(lot.product) && /Grade A/.test(lot.product);
  if (tier === "Indoor — Grade B")
    return /Indoor/.test(lot.product) && /Grade B/.test(lot.product);
  if (tier === "Greenhouse") return /Greenhouse/.test(lot.product);
  if (tier === "Outdoor") return /Outdoor/.test(lot.product);
  return true;
};
const thcOf = (lot) => {
  const m = (lot.grade || "").match(/(\d+)\s*%/);
  return m ? +m[1] : null;
};
function scoreLotForSpec(spec, lot) {
  if (lot.cat !== spec.cat || lot.lbs <= 0) return null;
  if (spec.coaReq && lot.coa !== "Passed") return null;
  if (!tierMatches(spec.tier, lot)) return null;
  const reasons = [];
  let score = 0;
  // price fit (45 pts): at/under limit is full credit, scaled by savings
  if (lot.ask <= spec.priceLimit) {
    const save = (spec.priceLimit - lot.ask) / spec.priceLimit;
    score += 35 + Math.min(10, save * 100);
    reasons.push(`$${fmt(lot.ask)}/lb — ${
      save > 0.001 ? fmt(save * 100, 1) + "% under" : "at"
    }
your $${fmt(spec.priceLimit)} limit`);
  } else if (lot.ask <= spec.priceLimit * 1.05) {
    score += 18;
    reasons.push(
      `$${fmt(lot.ask)}/lb — ${fmt(
        ((lot.ask - spec.priceLimit) / spec.priceLimit) * 100,
        1
      )}% over limit (counter-offer likely lands)`
    );
  } else return null;
  // quantity fit (30 pts)
  const fill = Math.min(1, lot.lbs / spec.lbs);
  score += fill * 30;
  reasons.push(
    fill >= 1
      ? `Fills your full ${fmt0(spec.lbs)} lb`
      : `Fills ${fmt0(lot.lbs)} of
${fmt0(spec.lbs)} lb (${fmt(fill * 100, 0)}%)`
  );
  // THC (15 pts)
  const thc = thcOf(lot);
  if (spec.thcMin > 0) {
    if (thc === null) {
      score += 5;
      reasons.push("Potency unlisted — verify COA");
    } else if (thc >= spec.thcMin) {
      score += 15;
      reasons.push(`${thc}%+ THC meets your
${spec.thcMin}% floor`);
    } else return null;
  } else score += 15;
  // COA (10 pts)
  if (lot.coa === "Passed") {
    score += 10;
    reasons.push(`COA passed (${lot.coaId})`);
  }
  return { lot, score: Math.round(Math.min(99, score)), reasons };
}
const suggestForSpec = (spec, lots, meId) =>
  lots
    .filter((l) => l.ownerId !== meId)
    .map((l) => scoreLotForSpec(spec, l))
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
// demand the rest of the market is broadcasting, scored against my supply
function demandSignals(specs, myLots, meId) {
  return specs
    .filter((sp) => sp.active && sp.side === "buy" && sp.ownerId !== meId)
    .map((sp) => {
      const canFill = myLots
        .filter((l) => scoreLotForSpec(sp, l))
        .reduce((a, l) => a + Math.min(l.lbs, sp.lbs), 0);
      return { spec: sp, canFill };
    })
    .sort((a, b) => b.canFill - a.canFill);
}
// backtest: predict each print from a trailing window of prior prints in its class
function backtestEngine(prints) {
  let best = { window: 3, err: Infinity };
  for (let w = 2; w <= 5; w++) {
    let errSum = 0,
      n = 0;
    ALL_CATS.forEach((c) => {
      const ps = prints.filter((p) => p.cat === c);
      for (let i = w; i < ps.length; i++) {
        const pred = ps.slice(i - w, i).reduce((a, p) => a + p.price, 0) / w;
        errSum += Math.abs(pred - ps[i].price) / ps[i].price;
        n++;
      }
    });
    if (n && errSum / n < best.err) best = { window: w, err: errSum / n, n };
  }
  return {
    window: best.window,
    samples: best.n || 0,
    accuracy: best.n ? Math.round((1 - best.err) * 1000) / 10 : 0,
  };
}
function trendRows(specs, lots, prints, futures) {
  return ALL_CATS.map((c) => {
    const demand = specs
      .filter((s) => s.active && s.side === "buy" && s.cat === c)
      .reduce((a, s) => a + s.lbs, 0);
    const supply = lots
      .filter((l) => l.cat === c && l.lbs > 0)
      .reduce((a, l) => a + l.lbs, 0);
    const bids = specs.filter(
      (s) => s.active && s.side === "buy" && s.cat === c
    );
    const avgBid = bids.length
      ? bids.reduce((a, s) => a + s.priceLimit, 0) / bids.length
      : null;
    const asks = lots.filter((l) => l.cat === c && l.lbs > 0);
    const avgAsk = asks.length
      ? asks.reduce((a, l) => a + l.ask, 0) / asks.length
      : null;
    const ps = prints.filter((p) => p.cat === c);
    const last = ps.length ? ps[ps.length - 1].price : null;
    const fwd = futures.filter((f) => f.status === "open" && f.cat === c);
    if (!demand && !supply && !last && !fwd.length) return null;
    return {
      cat: c,
      demand,
      supply,
      avgBid,
      avgAsk,
      last,
      pressure: avgBid && avgAsk ? ((avgBid - avgAsk) / avgAsk) * 100 : null,
      balance: demand && supply ? demand / supply : null,
      fwdCount: fwd.length,
    };
  }).filter(Boolean);
}
// ═══════════ AGENT VIEW: specs, matches, demand, trends, calibration
function AgentView({
  me,
  specs,
  lots,
  prints,
  futures,
  contracts,
  acct,
  agent,
  onAddSpec,
  onToggle,
  onRemove,
  onTrain,
  onSendOffer,
  onAction,
  jump,
}) {
  const canBuy = ["buyer", "processor"].includes(me.role);
  const canSell = ["cultivator", "processor"].includes(me.role);
  const [showForm, setShowForm] = useState(false);
  const mySpecs = specs.filter((sp) => sp.ownerId === me.id);
  const myLots = lots.filter((l) => l.ownerId === me.id && l.lbs > 0);
  const signals = canSell ? demandSignals(specs, myLots, me.id) : [];
  const trends = trendRows(specs, lots, prints, futures);
  const ready = agent.accuracy >= 85;
  return (
    <div style={{ padding: 12, display: "grid", gap: 12 }}>
      <HowTo
        bare
        title="HOW THE AGENT WORKS"
        steps={[
          "Tell the Agent exactly what you want — every criterion is a dropdown: class, grade tier, potency floor, price limit, size, COA, window, and recurrence.",
          "The Agent combs the live board continuously and scores every lot 0–99 against your spec — and shows its reasoning on every match, line by line.",
          "One tap sends a pre-filled offer at your terms. " +
            (canSell
              ? "Sellers: the Agent also broadcasts what buyers are hunting for, so you can grow and list to real demand."
              : ""),
          "The engine backtests itself against the settled tape (Calibration, below) — it only carries the HIGH-VOLUME READY badge when its price model holds above 85% accuracy.",
        ]}
      />
      <AgentFeed
        me={me}
        lots={lots}
        prints={prints}
        specs={specs}
        futures={futures}
        agent={agent}
        acct={acct}
        onAction={onAction}
      />
      <NewsDesk
        prints={prints}
        specs={specs}
        lots={lots}
        futures={futures}
        contracts={contracts}
        agent={agent}
      />
      {/* calibration */}
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 8,
          padding: 14,
          display: "flex",
          gap: 18,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <div>
          <div
            style={{
              fontSize: 10,
              letterSpacing: "0.09em",
              fontWeight: 700,
              color: T.mut2,
            }}
          >
            AGENT CALIBRATION — SELF-TEST VS SETTLED TAPE
          </div>
          <div
            style={{
              display: "flex",
              gap: 18,
              marginTop: 8,
              fontFamily: mono,
              flexWrap: "wrap",
            }}
          >
            <Stat k="TRAINING CYCLES" v={agent.epochs} />
            <Stat k="TAPE SAMPLES" v={agent.samples} />
            <Stat
              k="PRICE-MODEL ACCURACY"
              v={fmt(agent.accuracy, 1) + "%"}
              up={ready}
            />
            <Stat k="LOOKBACK WINDOW" v={agent.window + " prints"} />
          </div>
          <div style={{ fontSize: 10.5, color: T.mut2, marginTop: 6 }}>
            Last self-test {agent.lastRun} · scheduled 3× daily (every 8h) —
            next auto-run in{" "}
            {(() => {
              const ms = Math.max(
                0,
                8 * 3600 * 1000 - (Date.now() - (agent.lastEpochMs || 0))
              );
              const h = Math.floor(ms / 3600000),
                m = Math.floor((ms % 3600000) / 60000);
              return h + "h " + m + "m";
            })()}{" "}
            · re-fits the lookback window against every settled print, validates
            out-of-sample, and posts results to the News Desk.
          </div>
          {(agent.history || []).length > 1 && (
            <div
              style={{
                display: "flex",
                gap: 12,
                marginTop: 8,
                alignItems: "center",
              }}
            >
              <Spark
                vals={agent.history.map((h) => h.accuracy)}
                color={T.up}
                w={140}
                h={28}
              />
              <span style={{ fontSize: 10.5, color: T.mut2, fontFamily: mono }}>
                accuracy across last {agent.history.length} self-tests:{" "}
                {fmt(agent.history[0].accuracy, 1)}% →{" "}
                {fmt(agent.history[agent.history.length - 1].accuracy, 1)}%
              </span>
            </div>
          )}
        </div>
        <div style={{ marginLeft: "auto", display: "grid", gap: 8 }}>
          <span
            style={{
              fontFamily: mono,
              fontSize: 11,
              fontWeight: 700,
              color: ready ? T.up : T.warn,
              border: `1px solid ${ready ? T.up : T.warn}`,
              borderRadius: 6,
              padding: "6px 12px",
              textAlign: "center",
            }}
          >
            {ready ? "✓ HIGH-VOLUME READY" : "◷ CALIBRATING"}
          </span>
          <button onClick={onTrain} style={btnGhost(T.amber)}>
            RUN TRAINING CYCLE
          </button>
        </div>
      </div>
      {/* my specs + matches */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <div
          style={{
            fontSize: 10,
            letterSpacing: "0.09em",
            fontWeight: 700,
            color: T.mut2,
          }}
        >
          MY SPECS · AGENT SCANS THE BOARD ON EVERY CHANGE
        </div>
        <button onClick={() => setShowForm(!showForm)} style={btnAmber}>
          {showForm ? "CANCEL" : "+ NEW SPEC"}
        </button>
      </div>
      {showForm && (
        <SpecForm
          me={me}
          canBuy={canBuy}
          canSell={canSell}
          lots={lots}
          prints={prints}
          agent={agent}
          onSubmit={(f) => {
            onAddSpec(f);
            setShowForm(false);
          }}
        />
      )}
      {mySpecs.length === 0 && (
        <Empty>
          No specs yet. Post one and the Agent starts hunting immediately.
        </Empty>
      )}
      {mySpecs.map((sp) => {
        const matches =
          sp.active && sp.side === "buy" ? suggestForSpec(sp, lots, me.id) : [];
        const buyerInterest =
          sp.active && sp.side === "sell"
            ? specs.filter(
                (o) =>
                  o.active &&
                  o.side === "buy" &&
                  o.ownerId !== me.id &&
                  o.cat === sp.cat &&
                  o.priceLimit >= sp.priceLimit
              ).length
            : 0;
        return (
          <div
            key={sp.id}
            style={{
              background: T.panel,
              border: `1px solid ${T.line}`,
              borderRadius: 8,
              padding: 14,
              opacity: sp.active ? 1 : 0.55,
            }}
          >
            <div
              style={{
                display: "flex",
                gap: 10,
                flexWrap: "wrap",
                alignItems: "baseline",
              }}
            >
              <span
                style={{ fontFamily: mono, color: T.amber, fontWeight: 700 }}
              >
                {sp.id}
              </span>
              <span
                style={{
                  fontWeight: 700,
                  color: sp.side === "buy" ? T.amber : T.up,
                }}
              >
                {sp.side.toUpperCase()}
              </span>
              <span style={{ fontWeight: 600 }}>
                {sp.cat}
                {sp.tier !== "Any" ? " · " + sp.tier : ""}
              </span>
              <span style={{ color: T.mut, fontSize: 12, fontFamily: mono }}>
                {fmt0(sp.lbs)} lb · {sp.side === "buy" ? "≤" : "≥"} $
                {fmt(sp.priceLimit)}/lb
                {sp.thcMin > 0 ? ` · ≥${sp.thcMin}% THC` : ""}
                {sp.coaReq ? " · COA req" : ""} · {sp.window} · {sp.recurring}
              </span>
              <span style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
                <button
                  onClick={() => onToggle(sp.id)}
                  style={{
                    background: "none",
                    border: "none",
                    color: T.mut,
                    fontSize: 11,
                  }}
                >
                  {sp.active ? "pause" : "resume"}
                </button>
                <button
                  onClick={() => onRemove(sp.id)}
                  style={{
                    background: "none",
                    border: "none",
                    color: T.mut2,
                    fontSize: 11,
                  }}
                >
                  delete
                </button>
              </span>
            </div>
            {sp.side === "buy" &&
              sp.active &&
              (matches.length ? (
                <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                  {matches.map((m) => (
                    <div
                      key={m.lot.id}
                      style={{
                        border: `1px solid ${T.line}`,
                        borderLeft: `3px solid
${m.score >= 80 ? T.up : T.amber}`,
                        borderRadius: 6,
                        padding: "10px 12px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          gap: 10,
                          flexWrap: "wrap",
                          alignItems: "baseline",
                        }}
                      >
                        <span
                          style={{
                            fontFamily: mono,
                            fontWeight: 800,
                            fontSize: 13,
                            color: m.score >= 80 ? T.up : T.amber,
                          }}
                        >
                          {m.score} MATCH
                        </span>
                        <span style={{ fontWeight: 600 }}>{m.lot.product}</span>
                        <span
                          style={{
                            fontFamily: mono,
                            fontSize: 11,
                            color: T.mut,
                          }}
                        >
                          {m.lot.id} ·{acct(m.lot.ownerId).handle} ·{" "}
                          {fmt0(m.lot.lbs)} lb @ ${fmt(m.lot.ask)}
                        </span>
                        <button
                          onClick={() =>
                            onSendOffer(m.lot, {
                              lbs: Math.min(sp.lbs, m.lot.lbs),
                              price: Math.min(sp.priceLimit, m.lot.ask),
                              window: sp.window,
                              payTerms: "Net 15",
                              note: `Agent match (${m.score}) to spec ${sp.id}`,
                            })
                          }
                          style={{
                            ...btnSolid(T.amber),
                            marginLeft: "auto",
                            padding: "8px 14px",
                            fontSize: 11,
                          }}
                        >
                          SEND OFFER · $
                          {fmt0(
                            Math.round(
                              Math.min(sp.lbs, m.lot.lbs) *
                                Math.min(sp.priceLimit, m.lot.ask)
                            )
                          )}
                        </button>
                      </div>
                      <ul
                        style={{
                          margin: "6px 0 0",
                          paddingLeft: 18,
                          color: T.mut,
                          fontSize: 11,
                          lineHeight: 1.6,
                        }}
                      >
                        {m.reasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ marginTop: 8, fontSize: 11.5, color: T.mut2 }}>
                  No qualifying lots on the board right now — the Agent keeps
                  scanning and your spec is broadcast to sellers as a demand
                  signal.
                </div>
              ))}
            {sp.side === "sell" && sp.active && (
              <div
                style={{
                  marginTop: 8,
                  fontSize: 11.5,
                  color: buyerInterest ? T.up : T.mut2,
                }}
              >
                {buyerInterest
                  ? `${buyerInterest} active buyer spec${
                      buyerInterest > 1 ? "s" : ""
                    } in ${sp.cat} can
clear at your floor — list the supply and the Agent will surface it to them.`
                  : "Broadcasting your planned supply to buyer specs — interest shows here the moment limits cross."}
              </div>
            )}
          </div>
        );
      })}
      {/* demand signals for suppliers */}
      {canSell && signals.length > 0 && (
        <div
          style={{
            background: T.panel,
            border: `1px solid ${T.line}`,
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          <div style={panelHead}>
            DEMAND SIGNALS — WHAT BUYERS ARE HUNTING RIGHT NOW
          </div>
          {signals.map(({ spec: sp, canFill }) => (
            <div
              key={sp.id}
              style={{
                borderTop: `1px solid ${T.line}`,
                padding: "11px 14px",
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
                alignItems: "baseline",
              }}
            >
              <span style={{ fontWeight: 600 }}>
                {sp.cat}
                {sp.tier !== "Any" ? " · " + sp.tier : ""}
              </span>
              <span style={{ fontFamily: mono, fontSize: 11.5, color: T.mut }}>
                {fmt0(sp.lbs)} lb wanted · up to ${fmt(sp.priceLimit)}/lb
                {sp.thcMin > 0
                  ? ` ·
≥${sp.thcMin}% THC`
                  : ""}{" "}
                · {sp.window} · {sp.recurring.toLowerCase()}
              </span>
              <span
                style={{
                  marginLeft: "auto",
                  fontFamily: mono,
                  fontSize: 11.5,
                  color: canFill ? T.up : T.warn,
                }}
              >
                {canFill
                  ? `You can fill ${fmt0(canFill)} lb today ✓`
                  : "Gap — nothing in your float qualifies"}
              </span>
              {!canFill && me.role === "cultivator" && (
                <button
                  onClick={() => jump("PRODUCTION")}
                  style={{
                    background: "none",
                    border: "none",
                    color: T.amber,
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                >
                  PLAN A BATCH ▸
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {/* live trends */}
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div style={panelHead}>
          MARKET TRENDS — CRITERIA, FLOAT & TAPE, ANALYZED LIVE
        </div>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontFamily: mono,
              fontSize: 11.5,
              minWidth: 720,
            }}
          >
            <thead>
              <tr style={{ color: T.mut2, fontSize: 10, textAlign: "left" }}>
                {[
                  "CLASS",
                  "DEMAND (SPECS)",
                  "SUPPLY (FLOAT)",
                  "D/S",
                  "AVG BID LIMIT",
                  "AVG ASK",
                  "BID PRESSURE",
                  "LAST PRINT",
                  "FWD",
                ].map((h) => (
                  <th key={h} style={tdS}>
                    {h}
                  </th>
                ))}{" "}
              </tr>
            </thead>
            <tbody>
              {trends.map((r) => (
                <tr key={r.cat} style={{ borderTop: `1px solid ${T.line}` }}>
                  <td style={{ ...tdS, fontFamily: disp, fontWeight: 600 }}>
                    {r.cat}
                  </td>
                  <td style={tdS}>{r.demand ? fmt0(r.demand) + " lb" : "—"}</td>
                  <td style={tdS}>{r.supply ? fmt0(r.supply) + " lb" : "—"}</td>
                  <td
                    style={{
                      ...tdS,
                      color: r.balance
                        ? r.balance > 1
                          ? T.up
                          : T.warn
                        : T.mut2,
                    }}
                  >
                    {r.balance ? fmt(r.balance, 1) + "×" : "—"}
                  </td>
                  <td style={tdS}>{r.avgBid ? "$" + fmt(r.avgBid) : "—"}</td>
                  <td style={tdS}>{r.avgAsk ? "$" + fmt(r.avgAsk) : "—"}</td>
                  <td
                    style={{
                      ...tdS,
                      color:
                        r.pressure == null
                          ? T.mut2
                          : r.pressure >= 0
                          ? T.up
                          : T.down,
                    }}
                  >
                    {r.pressure == null
                      ? "—"
                      : (r.pressure >= 0 ? "▲ +" : "▼ ") +
                        fmt(r.pressure, 1) +
                        "%"}
                  </td>
                  <td style={tdS}>{r.last ? "$" + fmt(r.last) : "—"}</td>
                  <td style={tdS}>{r.fwdCount || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div
          style={{
            padding: "8px 14px",
            borderTop: `1px solid ${T.line}`,
            fontSize: 10.5,
            color: T.mut2,
          }}
        >
          D/S over 1× = demand exceeds float (seller's market) · positive bid
          pressure = buyer limits sit above asks, so listings clear fast ·
          recalculated on every spec, listing, and print.
        </div>
      </div>
    </div>
  );
}
function SpecForm({ me, canBuy, canSell, lots, prints, agent, onSubmit }) {
  const [f, setF] = useState({
    side: canBuy ? "buy" : "sell",
    cat: "Flower",
    tier: "Any",
    thcMin: 0,
    priceLimit: 2000,
    lbs: 100,
    coaReq: true,
    window: "Jun 20–30",
    recurring: "One-time",
  });
  const set = (k) => (e) =>
    setF({
      ...f,
      [k]:
        e.target.type === "number"
          ? +e.target.value
          : e.target.type === "checkbox"
          ? e.target.checked
          : e.target.value,
    });
  const tiers = TIERS_BY_CAT[f.cat] || ["Any"];
  // live illustration of the spec as it's built
  const draft = {
    ...f,
    id: "draft",
    ownerId: me.id,
    state: me.state,
    active: true,
  };
  const liveMatches =
    f.side === "buy" ? suggestForSpec(draft, lots, me.id) : [];
  const fv = fairValue(f.cat, prints, (agent && agent.window) || 3);
  // nearest unlock: cheapest lot failing only on price, within +15%
  let unlock = null;
  if (f.side === "buy" && liveMatches.length === 0) {
    const near = lots
      .filter(
        (l) =>
          l.ownerId !== me.id &&
          l.cat === f.cat &&
          l.lbs > 0 &&
          tierMatches(f.tier, l) &&
          (!f.coaReq || l.coa === "Passed") &&
          (f.thcMin === 0 || (thcOf(l) || 0) >= f.thcMin) &&
          l.ask > f.priceLimit &&
          l.ask <= f.priceLimit * 1.15
      )
      .sort((a, b) => a.ask - b.ask)[0];
    if (near) unlock = near;
  }
  const sentence =
    `${f.side === "buy" ? "You want" : "You'll supply"}: ${fmt0(f.lbs)} lb of ${
      f.tier !== "Any" ? f.tier + " " : ""
    }${f.cat}` +
    (f.thcMin > 0 ? `, ≥${f.thcMin}% THC` : "") +
    (f.coaReq ? ", COA required" : "") +
    `, ${f.side === "buy" ? "at or under" : "at or above"} $${fmt(
      f.priceLimit
    )}/lb, delivered
${f.window}` +
    (f.recurring !== "One-time"
      ? `, repeating ${f.recurring.toLowerCase()}`
      : "") +
    ".";
  return (
    <div
      style={{
        background: T.panel,
        border: `1px solid ${T.line}`,
        borderRadius: 8,
        padding: 14,
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: 10,
        }}
      >
        <label style={lbl}>
          Side
          <select style={inp} value={f.side} onChange={set("side")}>
            {canBuy && <option value="buy">BUY — I want product</option>}
            {canSell && <option value="sell">SELL — I'll have supply</option>}
          </select>
        </label>
        <label style={lbl}>
          Class
          <select
            style={inp}
            value={f.cat}
            onChange={(e) => setF({ ...f, cat: e.target.value, tier: "Any" })}
          >
            {ALL_CATS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label style={lbl}>
          Grade tier
          <select style={inp} value={f.tier} onChange={set("tier")}>
            {tiers.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label style={lbl}>
          Potency floor
          <select style={inp} value={f.thcMin} onChange={set("thcMin")}>
            <option value={0}>Any potency</option>
            <option value={15}>≥ 15% THC</option>
            <option value={20}>≥ 20% THC</option>
            <option value={25}>≥ 25% THC</option>
            <option value={27}>≥ 27% THC</option>
          </select>
        </label>
        <label style={lbl}>
          Quantity (lb)
          <select style={inp} value={f.lbs} onChange={set("lbs")}>
            {[25, 50, 100, 200, 300, 500, 1000, 2000].map((n) => (
              <option key={n} value={n}>
                {fmt0(n)}
                lb
              </option>
            ))}
          </select>
        </label>
        <label style={lbl}>
          {f.side === "buy"
            ? "Price limit ($/lb max)"
            : "Price floor ($/lb min)"}
          <input
            style={inp}
            type="number"
            value={f.priceLimit}
            onChange={set("priceLimit")}
          />
        </label>
        <label style={lbl}>
          Delivery window
          <select style={inp} value={f.window} onChange={set("window")}>
            {["Jun 15–25", "Jun 20–30", "Jul 2026", "Aug 2026", "Flexible"].map(
              (w) => (
                <option key={w}>{w}</option>
              )
            )}
          </select>
        </label>
        <label style={lbl}>
          Recurrence
          <select style={inp} value={f.recurring} onChange={set("recurring")}>
            {["One-time", "Weekly", "Monthly", "Quarterly"].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label
          style={{
            ...lbl,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            alignSelf: "end",
            paddingBottom: 10,
          }}
        >
          <input
            type="checkbox"
            checked={f.coaReq}
            onChange={set("coaReq")}
            style={{ width: 18, height: 18 }}
          />{" "}
          Passing COA required
        </label>
      </div>
      {/* live illustration */}
      <div
        style={{
          marginTop: 12,
          border: `1px dashed ${T.amber}`,
          borderRadius: 8,
          padding: "11px 13px",
        }}
      >
        <div
          style={{
            fontSize: 10,
            letterSpacing: "0.08em",
            fontWeight: 800,
            color: T.amber,
            fontFamily: mono,
          }}
        >
          ◈ AGENT READS YOUR SPEC LIVE
        </div>
        <div
          style={{
            fontSize: 12.5,
            color: T.text,
            marginTop: 5,
            lineHeight: 1.55,
          }}
        >
          {sentence}
        </div>
        <div
          style={{
            fontSize: 11.5,
            color: T.mut,
            marginTop: 6,
            lineHeight: 1.6,
          }}
        >
          {fv && (
            <>
              Market value in {f.cat}:{" "}
              <b style={{ fontFamily: mono, color: T.text }}>${fmt(fv.fv)}</b>
              /lb ({fv.basis}) — your {f.side === "buy" ? "limit" : "floor"} is{" "}
              <b
                style={{
                  fontFamily: mono,
                  color:
                    Math.abs(((f.priceLimit - fv.fv) / fv.fv) * 100) < 3
                      ? T.up
                      : T.warn,
                }}
              >
                {f.priceLimit >= fv.fv ? "+" : ""}
                {fmt(((f.priceLimit - fv.fv) / fv.fv) * 100, 1)}%
              </b>{" "}
              vs market.{" "}
            </>
          )}
          {f.side === "buy" &&
            (liveMatches.length ? (
              <b style={{ color: T.up }}>
                The Agent sees {liveMatches.length} qualifying lot
                {liveMatches.length > 1 ? "s" : ""} right now — post to see them
                scored.
              </b>
            ) : unlock ? (
              <b style={{ color: T.warn }}>
                0 lots qualify at these parameters — raising your limit to $
                {fmt(unlock.ask)} unlocks {unlock.product} ({fmt0(unlock.lbs)}{" "}
                lb).{" "}
              </b>
            ) : (
              <span>
                0 lots qualify right now — your spec will broadcast to sellers
                as a demand signal and the Agent keeps sweeping.
              </span>
            ))}
          {f.side === "buy" && unlock && (
            <button
              onClick={() => setF({ ...f, priceLimit: unlock.ask })}
              style={{
                ...btnGhost(T.amber),
                padding: "6px 10px",
                fontSize: 10.5,
                marginLeft: 6,
              }}
            >
              ADOPT ${fmt(unlock.ask)}
            </button>
          )}
        </div>
      </div>
      <button
        onClick={() => onSubmit(f)}
        style={{ ...btnSolid(T.amber), marginTop: 12 }}
      >
        POST SPEC — AGENT STARTS SCANNING
      </button>
    </div>
  );
}
// ═══════════ FUTURES DESK ═══════════
function FuturesView({
  me,
  futures,
  contracts,
  prints,
  acct,
  onPost,
  onCancel,
  onDeliver,
}) {
  const [f, setF] = useState({
    side: me.role === "cultivator" ? "sell" : "buy",
    cat: "Flower",
    tier: "Indoor — Grade A",
    lbs: 100,
    price: 2300,
    month: "Aug 2026",
  });
  const months = [
    "Jul 2026",
    "Aug 2026",
    "Sep 2026",
    "Oct 2026",
    "Nov 2026",
    "Dec 2026",
  ];
  const tiers = TIERS_BY_CAT[f.cat] || ["Any"];
  const openBook = futures.filter(
    (x) => x.status === "open" && x.state === me.state
  );
  const myFx = futures.filter((x) => x.ownerId === me.id);
  const myContracts = contracts.filter(
    (c) => c.buyerId === me.id || c.sellerId === me.id
  );
  const spot = (() => {
    const ps = prints.filter((p) => p.cat === f.cat);
    return ps.length ? ps[ps.length - 1].price : null;
  })();
  // forward curve for selected class
  const curve = months.map((m) => {
    const fs = futures.filter(
      (x) => x.cat === f.cat && x.month === m && x.status === "open"
    );
    return {
      m,
      avg: fs.length ? fs.reduce((a, x) => a + x.price, 0) / fs.length : null,
      n: fs.length,
    };
  });
  return (
    <div style={{ padding: 12, display: "grid", gap: 12 }}>
      <HowTo
        bare
        title="HOW FUTURES WORK — IN PLAIN ENGLISH"
        steps={[
          "A futures contract is a simple promise: lock a price today for product delivered in a future month. Growers lock revenue before harvest; buyers lock cost before they need it.",
          "Post your side — class, grade, pounds, your price, delivery month. The Agent instantly checks the book for a crossing counter-order and matches at the midpoint.",
          "No match yet? Your order rests on the book, walled behind your handle, until one arrives. Cancel any time before matching.",
          "When the delivery month arrives, either party taps INITIATE DELIVERY — the contract converts to a physical order at the locked price and runs the exact same fulfillment pipeline: manifest, carrier, intake, escrow.",
        ]}
      />
      <div className="split" style={{ display: "grid", gap: 12 }}>
        {/* order ticket */}
        <div
          style={{
            background: T.panel,
            border: `1px solid ${T.line}`,
            borderRadius: 8,
            padding: 14,
          }}
        >
          <div style={miniHead}>PLACE A FUTURES ORDER</div>
          <div
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}
          >
            <label style={lbl}>
              I want to
              <select
                style={inp}
                value={f.side}
                onChange={(e) => setF({ ...f, side: e.target.value })}
              >
                <option value="buy">BUY — lock my cost</option>
                <option value="sell">SELL — lock my revenue</option>
              </select>
            </label>
            <label style={lbl}>
              Class
              <select
                style={inp}
                value={f.cat}
                onChange={(e) =>
                  setF({
                    ...f,
                    cat: e.target.value,
                    tier: (TIERS_BY_CAT[e.target.value] || ["Any"])[0],
                  })
                }
              >
                {ALL_CATS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label style={lbl}>
              Grade tier
              <select
                style={inp}
                value={f.tier}
                onChange={(e) =>
                  setF({
                    ...f,
                    tier: e.target.value,
                  })
                }
              >
                {tiers.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label style={lbl}>
              Delivery month
              <select
                style={inp}
                value={f.month}
                onChange={(e) => setF({ ...f, month: e.target.value })}
              >
                {months.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label style={lbl}>
              Quantity
              <select
                style={inp}
                value={f.lbs}
                onChange={(e) => setF({ ...f, lbs: +e.target.value })}
              >
                {[50, 100, 200, 300, 500, 1000].map((n) => (
                  <option key={n} value={n}>
                    {fmt0(n)} lb
                  </option>
                ))}
              </select>
            </label>
            <label style={lbl}>
              Your price ($/lb)
              <input
                style={inp}
                type="number"
                value={f.price}
                onChange={(e) => setF({ ...f, price: +e.target.value })}
              />
            </label>
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontFamily: mono,
              fontSize: 11,
              color: T.mut,
              marginTop: 10,
            }}
          >
            <span>
              {spot
                ? `Last spot print: $${fmt(spot)} (${
                    f.price > spot ? "+" : ""
                  }${fmt(((f.price - spot) / spot) * 100, 1)}% vs your price)`
                : "No spot prints in this class yet"}
            </span>
            <span style={{ color: T.text }}>
              Notional ${fmt0(Math.round(f.lbs * f.price))}
            </span>
          </div>
          <button
            onClick={() => onPost(f)}
            style={{
              ...btnSolid(f.side === "buy" ? T.amber : T.up),
              width: "100%",
              marginTop: 10,
            }}
          >
            {f.side === "buy" ? "POST BUY" : "POST SELL"} · {fmt0(f.lbs)} LB{" "}
            {f.cat.toUpperCase()}· {f.month.toUpperCase()} · ${fmt(f.price)}
          </button>
          <div
            style={{
              fontSize: 10,
              color: T.mut2,
              marginTop: 8,
              lineHeight: 1.55,
            }}
          >
            The Agent matches crossing orders at the midpoint instantly. Matched
            contracts settle physically through the standard escrowed pipeline
            at delivery — same protections, locked price.
          </div>
        </div>
        {/* forward curve + book */}
        <div style={{ display: "grid", gap: 12 }}>
          <div
            style={{
              background: T.panel,
              border: `1px solid ${T.line}`,
              borderRadius: 8,
              padding: 14,
            }}
          >
            <div style={miniHead}>FORWARD CURVE · {f.cat.toUpperCase()}</div>
            <div
              style={{ display: "flex", gap: 6, alignItems: "end", height: 84 }}
            >
              {curve.map((p) => {
                const max = Math.max(
                  ...curve.map((x) => x.avg || 0),
                  spot || 0,
                  1
                );
                return (
                  <div key={p.m} style={{ flex: 1, textAlign: "center" }}>
                    <div
                      style={{
                        height: p.avg ? Math.max(8, (p.avg / max) * 60) : 4,
                        borderRadius: 3,
                        background: p.avg ? T.amber : T.line,
                        opacity: p.avg ? 0.9 : 0.6,
                      }}
                    />
                    <div
                      style={{
                        fontSize: 8.5,
                        color: T.mut2,
                        marginTop: 4,
                        fontFamily: mono,
                      }}
                    >
                      {p.m.split(" ")[0].toUpperCase()}
                    </div>
                    <div
                      style={{
                        fontSize: 9,
                        color: p.avg ? T.text : T.mut2,
                        fontFamily: mono,
                      }}
                    >
                      {p.avg ? "$" + fmt0(p.avg) : "·"}
                    </div>
                  </div>
                );
              })}
            </div>
            {spot && (
              <div
                style={{
                  fontSize: 10,
                  color: T.mut2,
                  marginTop: 6,
                  fontFamily: mono,
                }}
              >
                spot ${fmt(spot)} · bars = avg resting price by delivery month
              </div>
            )}
          </div>
          <div
            style={{
              background: T.panel,
              border: `1px solid ${T.line}`,
              borderRadius: 8,
              overflow: "hidden",
            }}
          >
            <div style={panelHead}>
              OPEN BOOK · {me.state} · {openBook.length}
            </div>
            {openBook.length === 0 && (
              <Empty>The book is empty — post the first order.</Empty>
            )}
            {openBook.map((x) => (
              <div
                key={x.id}
                style={{
                  borderTop: `1px solid ${T.line}`,
                  padding: "9px 14px",
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                  alignItems: "baseline",
                  fontFamily: mono,
                  fontSize: 11.5,
                }}
              >
                <span
                  style={{
                    fontWeight: 800,
                    color: x.side === "buy" ? T.amber : T.up,
                  }}
                >
                  {x.side.toUpperCase()}
                </span>
                <span style={{ fontFamily: disp }}>
                  {x.cat}
                  {x.tier !== "Any" ? " · " + x.tier : ""}
                </span>
                <span>
                  {fmt0(x.lbs)} lb @ ${fmt(x.price)}
                </span>
                <span style={{ color: T.mut }}>{x.month}</span>
                <span style={{ color: T.mut2 }}>
                  {x.ownerId === me.id ? "YOU" : acct(x.ownerId).handle}
                </span>
                {x.ownerId === me.id && (
                  <button
                    onClick={() => onCancel(x.id)}
                    style={{
                      marginLeft: "auto",
                      background: "none",
                      border: "none",
                      color: T.mut2,
                      fontSize: 10.5,
                    }}
                  >
                    cancel
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      {/* my contracts */}
      {myContracts.length > 0 && (
        <div
          style={{
            background: T.panel,
            border: `1px solid ${T.line}`,
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          <div style={panelHead}>
            MY MATCHED CONTRACTS · {myContracts.length}
          </div>
          {myContracts.map((c) => {
            const sold = c.sellerId === me.id;
            return (
              <div
                key={c.id}
                style={{
                  borderTop: `1px solid ${T.line}`,
                  padding: "11px 14px",
                  display: "flex",
                  gap: 12,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <span
                  style={{ fontFamily: mono, color: T.amber, fontWeight: 700 }}
                >
                  {c.id}
                </span>
                <span style={{ fontWeight: 700, color: sold ? T.up : T.amber }}>
                  {sold ? "SOLD FWD" : "BOUGHT FWD"}
                </span>
                <span>
                  {c.tier !== "Any" ? c.tier + " " : ""}
                  {c.cat}
                </span>
                <span style={{ fontFamily: mono, fontSize: 11.5 }}>
                  {fmt0(c.lbs)} lb @ ${fmt(c.price)}
                  locked · {c.month}
                </span>
                <span style={{ fontFamily: mono, fontSize: 11, color: T.mut }}>
                  vs {acct(sold ? c.buyerId : c.sellerId).handle}
                </span>
                <span style={{ marginLeft: "auto" }}>
                  {c.status === "open" ? (
                    <button
                      onClick={() => onDeliver(c)}
                      style={{
                        ...btnSolid(T.amber),
                        padding: "9px 14px",
                        fontSize: 11,
                      }}
                    >
                      INITIATE DELIVERY ▸
                    </button>
                  ) : (
                    <span
                      style={{ fontFamily: mono, fontSize: 11, color: T.up }}
                    >
                      IN FULFILLMENT —{c.dealId}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
          <div
            style={{
              padding: "8px 14px",
              borderTop: `1px solid ${T.line}`,
              fontSize: 10.5,
              color: T.mut2,
            }}
          >
            Delivery converts the contract to a physical order at the locked
            price — Metrc manifest, carrier, intake, and escrow all apply
            exactly as on a spot trade.
          </div>
        </div>
      )}
    </div>
  );
}
// ═══════════ WALLET: payment methods, escrow ledger, payouts ═══════════
const PM_META = {
  card: {
    icon: "💳",
    name: "Card",
    note: "Tokenized — full number never stored",
  },
  ach: {
    icon: "🏦",
    name: "Bank / ACH",
    note: "The industry-standard cannabis payment rail",
  },
  applepay: {
    icon: "📱",
    name: "Apple Pay / Mobile",
    note: "Device-level biometrics, tokenized",
  },
  crypto: {
    icon: "⛓",
    name: "Crypto Wallet",
    note: "Stablecoin link — pay/receive by wallet address",
  },
};
function WalletView({
  me,
  deals,
  prints,
  acct,
  cur,
  onAdd,
  onVerify,
  onRemove,
  onDefault,
  onPayout,
}) {
  const [adding, setAdding] = useState(null); // type being added
  const [form, setForm] = useState({});
  const pm = me.payments || { methods: [], defaultId: null, payoutId: null };
  const mine = deals.filter((d) => d.sellerId === me.id || d.buyerId === me.id);
  const inEscrowBuy = mine
    .filter(
      (d) =>
        d.buyerId === me.id &&
        ["accepted", "manifested", "transit", "received"].includes(d.status)
    )
    .reduce((a, d) => {
      const t = cur(d);
      return a + t.lbs * t.price;
    }, 0);
  const receivable = mine
    .filter(
      (d) =>
        d.sellerId === me.id &&
        ["accepted", "manifested", "transit", "received"].includes(d.status)
    )
    .reduce((a, d) => {
      const t = cur(d);
      return a + t.lbs * t.price;
    }, 0);
  const myPrints = prints.filter(
    (p) => p.sellerId === me.id || p.buyerId === me.id
  );
  const fields = {
    card: [
      ["label", "Cardholder / nickname"],
      ["number", "Card number"],
      ["exp", "MM/YY"],
      ["cvv", "CVV"],
    ],
    ach: [
      ["label", "Bank & account nickname"],
      ["routing", "Routing number"],
      ["account", "Account number"],
    ],
    applepay: [["label", "Device nickname"]],
    crypto: [
      ["label", "Wallet nickname"],
      ["addr", "Wallet address (USDC/USDT)"],
    ],
  };
  function submitAdd() {
    const last4 =
      adding === "crypto"
        ? (form.addr || "").slice(0, 6) + "…" + (form.addr || "").slice(-4)
        : adding === "applepay"
        ? ""
        : (form.number || form.account || "").slice(-4);
    onAdd({ type: adding, label: form.label || PM_META[adding].name, last4 });
    setAdding(null);
    setForm({});
  }
  return (
    <div style={{ padding: 12, display: "grid", gap: 12 }}>
      <HowTo
        bare
        title="HOW WALLET & SETTLEMENT WORK"
        steps={[
          "Add a funding method once. When you accept a deal, the full amount moves to platform escrow from your default method — the seller sees secured funds, never your details.",
          "Sellers choose a payout method; escrow releases there automatically the moment the buyer's intake clears. No invoicing chase, no net-terms risk.",
          "All methods are tokenized: card and account numbers are never stored in full, and crypto settlement uses linked wallet addresses for stablecoin transfers.",
          "Heads-up on cards: major card networks restrict cannabis transactions in most cases — ACH is the industry rail, which is why it's the recommended default here.",
        ]}
      />
      {/* balances */}
      <div
        style={{
          display: "grid",
          gap: 10,
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
        }}
      >
        {[
          [
            "IN ESCROW (YOUR FUNDS)",
            "$" + fmt0(Math.round(inEscrowBuy)),
            "Protecting your open purchases",
          ],
          [
            "RECEIVABLE (SECURED)",
            "$" + fmt0(Math.round(receivable)),
            "Escrowed for you, releases on intake",
          ],
          [
            "SETTLED LIFETIME",
            "$" +
              fmt0(
                Math.round(myPrints.reduce((a, p) => a + p.lbs * p.price, 0))
              ),
            myPrints.length + " trades printed",
          ],
        ].map(([k, v, n]) => (
          <div
            key={k}
            style={{
              background: T.panel,
              border: `1px solid ${T.line}`,
              borderRadius: 8,
              padding: "12px 14px",
            }}
          >
            <div
              style={{
                fontSize: 9.5,
                letterSpacing: "0.09em",
                color: T.mut2,
                fontWeight: 700,
              }}
            >
              {k}
            </div>
            <div style={{ fontFamily: mono, fontSize: 19, marginTop: 4 }}>
              {v}
            </div>
            <div style={{ fontSize: 10.5, color: T.mut2, marginTop: 2 }}>
              {n}
            </div>
          </div>
        ))}
      </div>
      {/* methods */}
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div style={panelHead}>PAYMENT METHODS</div>
        {pm.methods.length === 0 && (
          <Empty>
            No methods yet — add one below to fund escrow and receive payouts.
          </Empty>
        )}
        {pm.methods.map((m) => (
          <div
            key={m.id}
            style={{
              borderTop: `1px solid ${T.line}`,
              padding: "11px 14px",
              display: "flex",
              gap: 12,
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            <span style={{ fontSize: 17 }}>{PM_META[m.type].icon}</span>
            <span style={{ fontWeight: 600 }}>
              {m.label}
              {m.last4 && (
                <span style={{ color: T.mut, fontFamily: mono }}>
                  {" "}
                  ••{m.last4}
                </span>
              )}
            </span>
            <span
              style={{
                fontFamily: mono,
                fontSize: 10.5,
                color: m.verified ? T.up : T.warn,
              }}
            >
              {m.verified ? "✓ VERIFIED" : "◷ MICRO-DEPOSITS PENDING"}
            </span>
            {pm.defaultId === m.id && (
              <span style={{ ...pillS, color: T.amber }}>FUNDING DEFAULT</span>
            )}
            {pm.payoutId === m.id && (
              <span style={{ ...pillS, color: T.up }}>PAYOUT</span>
            )}
            <span style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
              {!m.verified && (
                <button
                  onClick={() => onVerify(m.id)}
                  style={{
                    background: "none",
                    border: "none",
                    color: T.amber,
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                >
                  confirm deposits
                </button>
              )}
              {pm.defaultId !== m.id && m.verified && (
                <button
                  onClick={() => onDefault(m.id)}
                  style={{
                    background: "none",
                    border: "none",
                    color: T.mut,
                    fontSize: 11,
                  }}
                >
                  set funding
                </button>
              )}
              {pm.payoutId !== m.id && m.verified && m.type !== "card" && (
                <button
                  onClick={() => onPayout(m.id)}
                  style={{
                    background: "none",
                    border: "none",
                    color: T.mut,
                    fontSize: 11,
                  }}
                >
                  set payout
                </button>
              )}
              <button
                onClick={() => onRemove(m.id)}
                style={{
                  background: "none",
                  border: "none",
                  color: T.mut2,
                  fontSize: 11,
                }}
              >
                remove
              </button>
            </span>
          </div>
        ))}
        <div style={{ borderTop: `1px solid ${T.line}`, padding: 14 }}>
          {!adding ? (
            <div
              style={{
                display: "grid",
                gap: 8,
                gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
              }}
            >
              {" "}
              {Object.entries(PM_META).map(([k, v]) => (
                <button
                  key={k}
                  onClick={() => {
                    setAdding(k);
                    setForm({});
                  }}
                  style={{
                    ...btnGhost(T.mut),
                    textAlign: "left",
                    display: "flex",
                    flexDirection: "column",
                    gap: 3,
                    padding: "11px 13px",
                  }}
                >
                  {" "}
                  <span style={{ fontWeight: 700, color: T.text }}>
                    {v.icon} Add {v.name}
                    {k === "card" ? " *" : ""}
                  </span>{" "}
                  <span
                    style={{
                      fontSize: 10,
                      color: T.mut2,
                      fontWeight: 400,
                      lineHeight: 1.4,
                    }}
                  >
                    {v.note}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div>
              <div style={miniHead}>
                ADD {PM_META[adding].name.toUpperCase()} — ENCRYPTED & TOKENIZED
                ON ENTRY
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                  gap: 8,
                }}
              >
                {fields[adding].map(([k, ph]) => (
                  <input
                    key={k}
                    style={inp}
                    placeholder={ph}
                    value={form[k] || ""}
                    type={
                      ["number", "account", "cvv"].includes(k)
                        ? "password"
                        : "text"
                    }
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  />
                ))}
              </div>
              {adding === "ach" && (
                <div style={{ fontSize: 10.5, color: T.mut2, marginTop: 6 }}>
                  Two micro-deposits arrive in 1–2 business days — confirm them
                  to verify the account.
                </div>
              )}
              {adding === "card" && (
                <div style={{ fontSize: 10.5, color: T.warn, marginTop: 6 }}>
                  * Card networks restrict cannabis transactions in most
                  jurisdictions — this method may be unavailable for trade
                  funding and is provided for permitted uses (e.g., membership
                  fees).
                </div>
              )}
              {adding === "crypto" && (
                <div style={{ fontSize: 10.5, color: T.mut2, marginTop: 6 }}>
                  Settlement by stablecoin transfer to/from this address;
                  transaction hashes attach to the trade record.
                </div>
              )}
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button
                  onClick={submitAdd}
                  disabled={
                    !form.label &&
                    !form.addr &&
                    !form.number &&
                    !form.account &&
                    adding !== "applepay"
                  }
                  style={btnSolid(T.amber)}
                >
                  SAVE METHOD
                </button>
                <button onClick={() => setAdding(null)} style={btnGhost(T.mut)}>
                  CANCEL
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      <div
        style={{
          fontSize: 10.5,
          color: T.mut2,
          lineHeight: 1.6,
          fontFamily: mono,
        }}
      >
        SECURITY: methods tokenized at entry · full card/account numbers never
        stored · escrow moves only on the two contract events (acceptance in,
        intake-cleared out) · every movement is written to the sealed trade log.
      </div>
    </div>
  );
}
// ═══════════ PROACTIVE AGENT: market-value engine & live feed ═══════════
function fairValue(cat, prints, window) {
  const ps = prints.filter((p) => p.cat === cat);
  if (!ps.length) return null;
  const w = Math.min(window || 3, ps.length);
  const fv = ps.slice(-w).reduce((a, p) => a + p.price, 0) / w;
  return {
    fv: Math.round(fv * 100) / 100,
    basis: `avg of last ${w} settled print${w > 1 ? "s" : ""}`,
  };
}
// the constant sweep: every opportunity the Agent can see for this member, with one-tap actions
function agentOpportunities(me, { lots, prints, specs, futures, agent }) {
  const w = (agent && agent.window) || 3;
  const canSell = ["cultivator", "processor"].includes(me.role);
  const canBuy = ["buyer", "processor"].includes(me.role);
  const out = [];
  // 1) Reprice my listings toward market value
  if (canSell)
    lots
      .filter((l) => l.ownerId === me.id && l.lbs > 0)
      .forEach((l) => {
        const fv = fairValue(l.cat, prints, w);
        if (!fv) return;
        const d = ((l.ask - fv.fv) / fv.fv) * 100;
        if (d <= -3)
          out.push({
            title: `${l.id} is priced ${fmt(
              -d,
              1
            )}% under market — raise to capture value`,
            detail: `${l.product} asks $${fmt(l.ask)} while ${
              l.cat
            } fair value is $${fmt(fv.fv)} (${fv.basis}).
The Agent suggests $${fmt(fv.fv)}.`,
            action: { type: "reprice", lotId: l.id, ask: fv.fv },
            actionLabel: `REPRICE TO $${fmt(fv.fv)}`,
            act: `Your ask moves to fair value; on ${fmt0(
              l.lbs
            )} lb that is $${fmt0(
              Math.round((fv.fv - l.ask) * l.lbs)
            )} more if it clears at ask.`,
          });
        else if (d >= 6)
          out.push({
            title: `${l.id} sits ${fmt(
              d,
              1
            )}% above market — a trim should clear it`,
            detail: `${l.product} asks $${fmt(l.ask)} vs fair value $${fmt(
              fv.fv
            )}. Cutting to $${fmt(
              fv.fv * 1.02
            )} keeps a premium while re-entering buyers' limits.`,
            action: {
              type: "reprice",
              lotId: l.id,
              ask: Math.round(fv.fv * 1.02 * 100) / 100,
            },
            actionLabel: `REPRICE TO $${fmt(fv.fv * 1.02)}`,
            act: "Your lot re-enters buyer limits at a 2% premium to market instead of sitting unsold above them.",
          });
      });
  // 2) Value alerts for buyers: lots under fair value
  if (canBuy)
    lots
      .filter((l) => l.ownerId !== me.id && l.lbs > 0 && l.coa === "Passed")
      .forEach((l) => {
        const fv = fairValue(l.cat, prints, w);
        if (!fv) return;
        const d = ((l.ask - fv.fv) / fv.fv) * 100;
        if (d <= -4)
          out.push({
            title: `Value alert: ${l.product} asking ${fmt(
              -d,
              1
            )}% under market`,
            detail: `${l.id} floats ${fmt0(l.lbs)} lb at $${fmt(
              l.ask
            )} vs fair value $${fmt(fv.fv)} (${fv.basis}).
At ask, a ${fmt0(l.minLbs)} lb minimum order saves $${fmt0(
              Math.round((fv.fv - l.ask) * l.minLbs)
            )} vs market.`,
            action: {
              type: "offer",
              lot: l,
              f: {
                lbs: l.minLbs,
                price: l.ask,
                window: "Flexible",
                payTerms: "Net 15",
                note: "Agent value alert — offering at ask",
              },
            },
            actionLabel: `OFFER AT ASK · $${fmt0(
              Math.round(l.ask * l.minLbs)
            )}`,
            act: "A pre-filled offer at the seller's own ask goes out — the highest-probability fill the Agent can construct.",
          });
      });
  // 3) Unlock stalled buy specs with a minimal limit adjustment
  specs
    .filter((sp) => sp.ownerId === me.id && sp.active && sp.side === "buy")
    .forEach((sp) => {
      if (suggestForSpec(sp, lots, me.id).length) return;
      const near = lots
        .filter(
          (l) =>
            l.ownerId !== me.id &&
            l.cat === sp.cat &&
            l.lbs > 0 &&
            tierMatches(sp.tier, l) &&
            (!sp.coaReq || l.coa === "Passed") &&
            (sp.thcMin === 0 || (thcOf(l) || 0) >= sp.thcMin) &&
            l.ask > sp.priceLimit &&
            l.ask <= sp.priceLimit * 1.12
        )
        .sort((a, b) => a.ask - b.ask)[0];
      if (near)
        out.push({
          title: `Spec ${sp.id} is ${fmt(
            ((near.ask - sp.priceLimit) / sp.priceLimit) * 100,
            1
          )}% from its
first match`,
          detail: `Nothing qualifies at ≤$${fmt(sp.priceLimit)}, but ${
            near.product
          } (${fmt0(near.lbs)} lb)
asks $${fmt(near.ask)}. Adjust the limit and the Agent matches instantly.`,
          action: { type: "spec", id: sp.id, patch: { priceLimit: near.ask } },
          actionLabel: `RAISE LIMIT
TO $${fmt(near.ask)}`,
          act: "Your spec immediately scores its first live match instead of waiting on new supply.",
        });
    });
  // 4) Resting forward bids my supply could lock in
  if (canSell) {
    const myCats = new Set(
      lots.filter((l) => l.ownerId === me.id).map((l) => l.cat)
    );
    futures
      .filter(
        (x) =>
          x.status === "open" &&
          x.side === "buy" &&
          x.ownerId !== me.id &&
          x.state === me.state &&
          myCats.has(x.cat)
      )
      .forEach((x) =>
        out.push({
          title: `Forward bid resting: ${fmt0(x.lbs)} lb ${x.cat} for ${
            x.month
          } @ $${fmt(x.price)}`,
          detail: `A verified buyer wants ${x.cat} delivered ${
            x.month
          }. Post a matching sell at or
under $${fmt(
            x.price
          )} and the Agent locks the contract at the midpoint — guaranteed revenue
before you grow it.`,
          action: { type: "jump", tab: "FUTURES" },
          actionLabel: "OPEN FUTURES DESK ▸",
          act: "Posting a crossing sell locks the contract at the midpoint — revenue guaranteed before harvest.",
        })
      );
  }
  return out.slice(0, 6);
}
function AgentFeed({
  me,
  lots,
  prints,
  specs,
  futures,
  agent,
  acct,
  onAction,
  compact,
}) {
  const [, force] = useState(0);
  const [pulse, setPulse] = useState(false);
  useEffect(() => {
    const id = setInterval(() => {
      setPulse(true);
      force((n) => n + 1);
      setTimeout(() => setPulse(false), 600);
    }, 9000);
    return () => clearInterval(id);
  }, []);
  const opps = agentOpportunities(me, { lots, prints, specs, futures, agent });
  const shown = compact ? opps.slice(0, 3) : opps;
  return (
    <div
      style={{
        background: T.panel,
        border: `1px solid ${T.line}`,
        borderRadius: 8,
        overflow: "hidden",
      }}
    >
      <div
        style={{ ...panelHead, display: "flex", alignItems: "center", gap: 8 }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: 999,
            background: T.up,
            boxShadow: pulse ? `0 0 0 4px rgba(21,128,61,0.18)` : "none",
            transition: "box-shadow .4s",
          }}
        />
        AGENT SWEEP — SCANNING THE MARKET CONTINUOUSLY
        <span
          style={{
            marginLeft: "auto",
            fontWeight: 400,
            letterSpacing: 0,
            color: T.mut2,
          }}
        >
          re-reads on every listing, spec, print & forward
        </span>
      </div>
      {shown.length === 0 && (
        <div style={{ padding: "14px", fontSize: 11.5, color: T.mut2 }}>
          ✓ No edges found this sweep — your prices track market value and your
          specs are matched or broadcasting. The Agent keeps sweeping.
        </div>
      )}
      {shown.map((o, i) => (
        <div
          key={i}
          style={{ borderTop: `1px solid ${T.line}`, padding: "11px 14px" }}
        >
          <div
            style={{
              display: "flex",
              gap: 10,
              alignItems: "baseline",
              flexWrap: "wrap",
            }}
          >
            <span
              style={{
                fontFamily: mono,
                color: T.amber,
                fontWeight: 800,
                fontSize: 11,
              }}
            >
              ◈
            </span>
            <span style={{ fontWeight: 700, fontSize: 12.5 }}>{o.title}</span>
            <button
              onClick={() => onAction(o.action)}
              style={{
                ...btnSolid(T.amber),
                marginLeft: "auto",
                padding: "8px 13px",
                fontSize: 10.5,
              }}
            >
              {o.actionLabel}
            </button>
          </div>
          <div
            style={{
              fontSize: 11.5,
              color: T.mut,
              marginTop: 5,
              lineHeight: 1.55,
            }}
          >
            <b
              style={{ color: T.mut2, fontSize: 9.5, letterSpacing: "0.07em" }}
            >
              WHY ·{" "}
            </b>
            {o.detail}
          </div>
          {o.act && (
            <div
              style={{
                fontSize: 11.5,
                color: T.mut,
                marginTop: 3,
                lineHeight: 1.55,
              }}
            >
              <b
                style={{
                  color: T.mut2,
                  fontSize: 9.5,
                  letterSpacing: "0.07em",
                }}
              >
                IF YOU ACT ·
              </b>
              {o.act}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
// ═══════════ AGENT NEWS DESK: live market interpretation ═══════════
// The Agent writes the tape like a market news channel — every bulletin
// is generated from real platform data and explains what moved and why.
function agentBulletins({ prints, specs, lots, futures, contracts, agent }) {
  const parseAt = (at) => {
    const t = Date.parse((at || "").replace(",", "") + " 2026");
    return isNaN(t) ? 0 : t;
  };
  const out = [];
  const trends = trendRows(specs, lots, prints, futures);
  const trendOf = (c) => trends.find((r) => r.cat === c);
  // PRICE ACTION — interpret each of the last 6 prints in context
  const recent = prints.slice(-6);
  recent.forEach((p) => {
    const prior = [...prints]
      .reverse()
      .find((q) => q.code === p.code && q.seq < p.seq);
    const tr = trendOf(p.cat);
    let body;
    if (!prior)
      body = `First print on the tape for ${p.code} — $${fmt(
        p.price
      )} sets the opening
mark for ${fmt0(p.lbs)} lb.`;
    else {
      const chg = ((p.price - prior.price) / prior.price) * 100;
      const dir =
        chg >= 0.3 ? "firms" : chg <= -0.3 ? "softens" : "holds steady";
      body = `${p.code} ${dir} ${
        Math.abs(chg) >= 0.3 ? fmt(Math.abs(chg), 1) + "% " : ""
      }on
${fmt0(p.lbs)} lb settled.`;
      if (tr && tr.pressure != null)
        body += ` Bid limits are running ${
          tr.pressure >= 0
            ? fmt(tr.pressure, 1) + "% over"
            : fmt(-tr.pressure, 1) + "% under"
        } asks${
          tr.pressure >= 2
            ? " — buyers are reaching, expect follow-through"
            : tr.pressure <= -2
            ? " — sellers will need to come in to clear"
            : ""
        }.`;
      if (tr && tr.balance != null)
        body += ` Demand is ${fmt(tr.balance, 1)}× the float${
          tr.balance > 1.2
            ? " — a seller's tape in this class"
            : tr.balance < 0.8
            ? " — supply-heavy, favors patient buyers"
            : ""
        }.`;
    }
    out.push({
      t: parseAt(p.at),
      at: p.at,
      tag: "PRICE ACTION",
      color: "#166E4F",
      head: `${p.code}
prints $${fmt(p.price)}`,
      body,
    });
  });
  // CLASS WATCH — flag the most imbalanced classes right now
  trends
    .filter(
      (r) =>
        (r.pressure != null && Math.abs(r.pressure) >= 2) ||
        (r.balance != null && (r.balance >= 1.2 || r.balance <= 0.8))
    )
    .slice(0, 3)
    .forEach((r) => {
      let body = "";
      if (r.balance != null)
        body += `Open demand specs total ${fmt0(r.demand)} lb against
${fmt0(r.supply)} lb floating (${fmt(r.balance, 1)}×). `;
      if (r.pressure != null)
        body += `Average buyer limit $${fmt(r.avgBid)} vs average ask
$${fmt(r.avgAsk)} — ${
          r.pressure >= 0
            ? "limits clear asks; listings at market move fast"
            : "asks sit above limits; reprices or counters will bridge the gap"
        }.`;
      out.push({
        t: Date.now(),
        at: "now",
        tag: "CLASS WATCH",
        color: "#B45309",
        head: `${r.cat}:
${
  r.balance != null && r.balance > 1
    ? "demand outruns supply"
    : r.pressure != null && r.pressure < 0
    ? "bid-ask gap widening"
    : "buyers pressing"
}`,
        body,
      });
    });
  // FORWARDS — matched contracts and notable resting interest
  contracts.forEach((c) =>
    out.push({
      t: parseAt(c.matchedAt),
      at: c.matchedAt,
      tag: "FORWARDS",
      color: "#1D4ED8",
      head: `${fmt0(c.lbs)} lb ${c.cat} locked for ${c.month} @ $${fmt(
        c.price
      )}`,
      body: `The Agent crossed resting orders at the midpoint. ${(() => {
        const ps = prints.filter((p) => p.cat === c.cat);
        const spot = ps.length ? ps[ps.length - 1].price : null;
        return spot
          ? `That is
${fmt(((c.price - spot) / spot) * 100, 1)}% ${
              c.price >= spot ? "over" : "under"
            } the last spot print
— the market's read on ${c.month}.`
          : "No spot reference yet in this class.";
      })()}`,
    })
  );
  futures
    .filter((x) => x.status === "open")
    .slice(0, 2)
    .forEach((x) =>
      out.push({
        t: parseAt(x.created + " 09:00"),
        at: x.created,
        tag: "FORWARDS",
        color: "#1D4ED8",
        head: `Resting ${x.side.toUpperCase()}: ${fmt0(x.lbs)} lb ${x.cat} · ${
          x.month
        } @
$${fmt(x.price)}`,
        body:
          x.side === "buy"
            ? "A verified buyer wants future delivery at this price — suppliers can lock it by posting a crossing sell."
            : "A supplier is offering forward delivery — buyers can lock cost by posting a crossing bid.",
      })
    ); // DEMAND — newest active buy specs, anonymized
  specs
    .filter((sp) => sp.active && sp.side === "buy")
    .slice(0, 3)
    .forEach((sp) =>
      out.push({
        t: parseAt(sp.created + " 08:00"),
        at: sp.created,
        tag: "DEMAND",
        color: "#9333EA",
        head: `Buyer hunting ${fmt0(sp.lbs)} lb ${
          sp.tier !== "Any" ? sp.tier + " " : ""
        }${sp.cat}`,
        body: `Limit $${fmt(sp.priceLimit)}/lb${
          sp.thcMin ? `, ≥${sp.thcMin}% THC` : ""
        }${sp.coaReq ? ", COA required" : ""}, ${
          sp.window
        }, ${sp.recurring.toLowerCase()}. ${(() => {
          const fv = fairValue(sp.cat, prints, agent.window || 3);
          return fv
            ? `Limit sits ${fmt(((sp.priceLimit - fv.fv) / fv.fv) * 100, 1)}% ${
                sp.priceLimit >= fv.fv ? "above" : "below"
              } fair value — ${
                sp.priceLimit >= fv.fv
                  ? "fillable today for any qualifying supply"
                  : "needs a motivated seller or a market dip"
              }.`
            : "";
        })()}`,
      })
    );
  // CALIBRATION — the Agent reports on its own self-tests
  (agent.history || []).forEach((h, i, arr) =>
    out.push({
      t: parseAt(h.at),
      at: h.at,
      tag: "CALIBRATION",
      color: "#525C69",
      head: `Self-test #${h.epochs}: ${fmt(
        h.accuracy,
        1
      )}% price-model accuracy`,
      body: `Backtested against ${
        h.samples
      } settled tape samples, out-of-sample. ${
        i > 0
          ? `${h.accuracy >= arr[i - 1].accuracy ? "Up" : "Down"} ${fmt(
              Math.abs(h.accuracy - arr[i - 1].accuracy),
              1
            )} pts from the prior run. `
          : ""
      }${
        h.accuracy >= 85
          ? "Engine remains HIGH-VOLUME READY."
          : "Below the 85% threshold — suggestions carry wider bands until the next pass."
      }`,
    })
  );
  return out.sort((a, b) => b.t - a.t).slice(0, 14);
}
function NewsDesk({ prints, specs, lots, futures, contracts, agent, compact }) {
  const [tagFilter, setTagFilter] = useState("ALL");
  const items = agentBulletins({
    prints,
    specs,
    lots,
    futures,
    contracts,
    agent,
  });
  const tags = ["ALL", ...new Set(items.map((i) => i.tag))];
  const shown = (
    tagFilter === "ALL" ? items : items.filter((i) => i.tag === tagFilter)
  ).slice(0, compact ? 4 : 14);
  return (
    <div
      style={{
        background: T.panel,
        border: `1px solid ${T.line}`,
        borderRadius: 8,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          ...panelHead,
          display: "flex",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <span style={{ color: T.down, fontSize: 9 }}>●</span> AGENT NEWS DESK —
        LIVE MARKET INTERPRETATION
        {!compact && (
          <span style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
            {tags.map((tg) => (
              <button
                key={tg}
                onClick={() => setTagFilter(tg)}
                style={{
                  border: `1px solid ${tagFilter === tg ? T.amber : T.line}`,
                  background: "none",
                  borderRadius: 5,
                  color: tagFilter === tg ? T.amber : T.mut2,
                  fontSize: 8.5,
                  fontWeight: 700,
                  letterSpacing: "0.05em",
                  padding: "3px 7px",
                }}
              >
                {tg}
              </button>
            ))}
          </span>
        )}
      </div>
      {shown.map((b, i) => (
        <div
          key={i}
          style={{
            borderTop: `1px solid ${T.line}`,
            padding: "10px 14px",
            display: "grid",
            gridTemplateColumns: "84px 1fr",
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontFamily: mono, fontSize: 10, color: T.mut2 }}>
              {b.at}
            </div>
            <div
              style={{
                display: "inline-block",
                marginTop: 4,
                fontSize: 8,
                fontWeight: 800,
                letterSpacing: "0.07em",
                color: "#fff",
                background: b.color,
                borderRadius: 4,
                padding: "2px 6px",
              }}
            >
              {b.tag}
            </div>
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 12.5 }}>{b.head}</div>
            <div
              style={{
                fontSize: 11.5,
                color: T.mut,
                lineHeight: 1.55,
                marginTop: 2,
              }}
            >
              {b.body}
            </div>
          </div>
        </div>
      ))}
      <div
        style={{
          padding: "7px 14px",
          borderTop: `1px solid ${T.line}`,
          fontSize: 10,
          color: T.mut2,
        }}
      >
        Every bulletin is written by the Agent from live platform data — prints,
        specs, float, forwards, and its own self-tests. No outside feeds, no
        speculation it can't source.
      </div>
    </div>
  );
}
// ═══════════ METRC REGISTER & SYNC LAYER ═══════════
// Computes, from each transaction's state, exactly what has been (or will
// be) written to Metrc — organized as a per-transaction system of record.
function metrcLedger(d, rules, acct) {
  const findAt = (sub) => {
    const e = d.log.find((x) => x.ev.includes(sub));
    return e ? e.at : null;
  };
  const reached = (st) => STATUSES.indexOf(d.status) >= STATUSES.indexOf(st);
  const rows = [];
  rows.push({
    at: findAt("Terms accepted") || findAt("Futures contract"),
    ev: "License verification — origin & destination",
    api: "GET /facilities · license status check vs state registry",
    st: reached("accepted") ? "SYNCED" : "QUEUED",
  });
  rows.push({
    at: d.manifest ? d.manifest.createdAt : null,
    ev: `Packages created & tagged${
      d.manifest
        ? `
(×${d.manifest.packages.length})`
        : ""
    }`,
    api: "POST /packages/v1/create — tag, item, net & gross weight per package",
    st: d.manifest ? "SYNCED" : "QUEUED",
  });
  rows.push({
    at: d.manifest ? d.manifest.createdAt : null,
    ev: `Transfer manifest registered${
      d.manifest
        ? `
— №${d.manifest.num}`
        : ""
    }`,
    api: "POST /transfers/v1/external/outgoing — licensees, transporter, route, packages",
    st: d.manifest ? "SYNCED" : "QUEUED",
  });
  rows.push({
    at: findAt("Custody"),
    ev: "Departure — custody to licensed carrier",
    api: "PUT /transfers/v1/{id} — driver, vehicle, actual departure",
    st: reached("transit") ? "SYNCED" : "QUEUED",
  });
  rows.push({
    at: findAt("Intake complete"),
    ev: "Intake reconciliation — received weights, accept/reject per package",
    api: "POST /transfers/v1/{id}/receive — gross/net received, discrepancies flagged",
    st: reached("received") ? "SYNCED" : "QUEUED",
  });
  rows.push({
    at: findAt("Escrow released"),
    ev: "Transfer finalized — record sealed",
    api: "Transfer status: Accepted · audit record closed",
    st: d.status === "closed" ? "SYNCED" : "QUEUED",
  });
  return rows;
}
function docRegister(d, rules) {
  const findAt = (sub) => {
    const e = d.log.find((x) => x.ev.includes(sub));
    return e ? e.at : null;
  };
  return [
    {
      num: "PO-" + d.id,
      name: "Purchase Order",
      trigger: "Acceptance — terms lock & escrow funds",
      at: findAt("Terms accepted") || findAt("Futures contract"),
      ready: d.status !== "offer",
    },
    {
      num: d.manifest ? d.manifest.num : "—",
      name: rules.tts + " Transfer Manifest",
      trigger: "Prep complete + carrier secured",
      at: d.manifest ? d.manifest.createdAt : null,
      ready: !!d.manifest,
    },
    {
      num: "DO-" + d.id,
      name: "Delivery Order",
      trigger: "Issues with the manifest",
      at: d.manifest ? d.manifest.createdAt : null,
      ready: !!d.manifest,
    },
    {
      num: "INV-" + d.id,
      name: "Invoice",
      trigger: "Issues at shipment",
      at: d.manifest ? d.manifest.createdAt : null,
      ready: !!d.manifest,
    },
    {
      num: "TL-" + d.id,
      name: "Transport Log",
      trigger: "Builds through custody events",
      at: findAt("Custody"),
      ready: !!d.manifest,
    },
    {
      num: "RCT-" + d.id,
      name: "Settled Account Receipt",
      trigger: "Escrow release",
      at: findAt("Escrow released"),
      ready: d.status === "closed",
    },
  ];
}
function MetrcPanel({ deal: d, acct }) {
  const seller = acct(d.sellerId),
    buyer = acct(d.buyerId);
  const rules = rulesFor(seller.state);
  const led = metrcLedger(d, rules, acct);
  const docs = docRegister(d, rules);
  const t = d.thread[d.thread.length - 1];
  const rec = parseFloat(d.intake.receivedLbs) || null;
  const pkgStatus =
    d.status === "closed" || d.status === "received"
      ? "RECEIVED ✓"
      : d.status === "transit"
      ? "IN TRANSFER"
      : d.manifest
      ? "TAGGED"
      : "—";
  return (
    <div
      style={{
        background: T.panel,
        border: `1.5px solid ${T.amber}`,
        borderRadius: 8,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          ...panelHead,
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        {rules.tts.toUpperCase()} REGISTER · {d.id}
        <span style={{ fontWeight: 400, color: T.mut2 }}>
          · {d.snap.product} · {fmt0(t.lbs)} lb
        </span>
        <span
          style={{
            marginLeft: "auto",
            color: led.every((r) => r.st === "SYNCED") ? T.up : T.warn,
          }}
        >
          {led.filter((r) => r.st === "SYNCED").length}/{led.length} EVENTS
          SYNCED
        </span>
      </div>
      {/* license chain */}
      <div
        style={{
          padding: "11px 14px",
          borderBottom: `1px solid ${T.line}`,
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          alignItems: "center",
          fontFamily: mono,
          fontSize: 11,
        }}
      >
        <span
          style={{
            fontSize: 9.5,
            letterSpacing: "0.08em",
            fontWeight: 700,
            color: T.mut2,
          }}
        >
          LICENSE CHAIN
        </span>
        <span
          style={{
            border: `1px solid ${T.line}`,
            borderRadius: 5,
            padding: "4px 9px",
          }}
        >
          {seller.lic}
          <span style={{ color: T.mut2 }}> origin</span>
        </span>
        <span style={{ color: T.mut2 }}>→</span>
        <span
          style={{
            border: `1px solid ${T.line}`,
            borderRadius: 5,
            padding: "4px 9px",
          }}
        >
          {d.transporter.lic || "carrier pending"}
          <span style={{ color: T.mut2 }}> transport</span>
        </span>
        <span style={{ color: T.mut2 }}>→</span>
        <span
          style={{
            border: `1px solid ${T.line}`,
            borderRadius: 5,
            padding: "4px 9px",
          }}
        >
          {buyer.lic}
          <span style={{ color: T.mut2 }}> destination</span>
        </span>
        <span style={{ marginLeft: "auto", color: T.mut2 }}>
          COA {d.manifest ? d.manifest.coaId : "—"} ·{" "}
          {rules.regulator.match(/\(([^)]+)\)/)
            ? rules.regulator.match(/\(([^)]+)\)/)[1]
            : rules.regulator}
        </span>
      </div>
      {/* package register */}
      {d.manifest && (
        <div style={{ borderBottom: `1px solid ${T.line}` }}>
          <div
            style={{
              padding: "9px 14px 0",
              fontSize: 9.5,
              letterSpacing: "0.08em",
              fontWeight: 700,
              color: T.mut2,
            }}
          >
            PACKAGE REGISTER · MANIFEST №{d.manifest.num}
          </div>
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontFamily: mono,
                fontSize: 11,
                minWidth: 560,
              }}
            >
              <thead>
                <tr style={{ color: T.mut2, fontSize: 9.5, textAlign: "left" }}>
                  {[
                    rules.tts.toUpperCase() + " TAG",
                    "NET (LB)",
                    "GROSS (LB)",
                    "STATUS",
                  ].map((h) => (
                    <th key={h} style={tdS}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.manifest.packages.map((p) => (
                  <tr key={p.tag} style={{ borderTop: `1px solid ${T.line}` }}>
                    <td style={tdS}>{p.tag}</td>
                    <td style={tdS}>{fmt(p.net, 1)}</td>
                    <td style={tdS}>{fmt(p.gross, 1)}</td>
                    <td
                      style={{
                        ...tdS,
                        color: pkgStatus.startsWith("RECEIVED")
                          ? T.up
                          : pkgStatus === "IN TRANSFER"
                          ? T.warn
                          : T.mut,
                      }}
                    >
                      {pkgStatus}
                    </td>
                  </tr>
                ))}
                {rec !== null && (
                  <tr
                    style={{
                      borderTop: `1px solid ${T.line}`,
                      fontWeight: 700,
                    }}
                  >
                    <td style={tdS}>INTAKE RECONCILIATION</td>
                    <td style={tdS}>{fmt(rec, 1)} received</td>
                    <td
                      style={{
                        ...tdS,
                        color:
                          Math.abs((rec - t.lbs) / t.lbs) > 0.01
                            ? T.down
                            : T.up,
                      }}
                    >
                      {((rec - t.lbs) / t.lbs) * 100 >= 0 ? "+" : ""}
                      {fmt(((rec - t.lbs) / t.lbs) * 100)}% var
                    </td>
                    <td style={{ ...tdS, color: T.up }}>
                      {d.status === "closed" || d.status === "received"
                        ? "ACCEPTED IN " + rules.tts.toUpperCase()
                        : ""}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {/* sync ledger */}
      <div style={{ borderBottom: `1px solid ${T.line}` }}>
        <div
          style={{
            padding: "9px 14px 4px",
            fontSize: 9.5,
            letterSpacing: "0.08em",
            fontWeight: 700,
            color: T.mut2,
          }}
        >
          {rules.tts.toUpperCase()} SYNC LEDGER — PLATFORM ↔ TRACK-AND-TRACE
        </div>
        {led.map((r, i) => (
          <div
            key={i}
            style={{
              display: "grid",
              gridTemplateColumns: "84px 1fr auto",
              gap: 10,
              padding: "6px 14px",
              borderTop: i ? `1px solid ${T.line}` : "none",
              fontSize: 11,
              alignItems: "baseline",
            }}
          >
            <span style={{ fontFamily: mono, color: T.mut2, fontSize: 10 }}>
              {r.at || "—"}
            </span>
            <span>
              <span style={{ color: T.text }}>{r.ev}</span>
              <span
                style={{
                  display: "block",
                  fontFamily: mono,
                  fontSize: 9.5,
                  color: T.mut2,
                  marginTop: 1,
                }}
              >
                {r.api}
              </span>
            </span>
            <span
              style={{
                fontFamily: mono,
                fontSize: 10,
                fontWeight: 700,
                color: r.st === "SYNCED" ? T.up : T.mut2,
              }}
            >
              {r.st === "SYNCED" ? "✓ SYNCED" : "◷ QUEUED"}
            </span>
          </div>
        ))}
      </div>
      {/* document register */}
      <div>
        <div
          style={{
            padding: "9px 14px 4px",
            fontSize: 9.5,
            letterSpacing: "0.08em",
            fontWeight: 700,
            color: T.mut2,
          }}
        >
          ◈ AGENT DOCUMENT REGISTER — ASSEMBLED AUTOMATICALLY AT EACH TRIGGER
        </div>
        {docs.map((doc, i) => (
          <div
            key={i}
            style={{
              display: "grid",
              gridTemplateColumns: "120px 1fr auto",
              gap: 10,
              padding: "6px 14px",
              borderTop: i ? `1px solid ${T.line}` : "none",
              fontSize: 11,
              alignItems: "baseline",
            }}
          >
            <span
              style={{
                fontFamily: mono,
                fontSize: 10.5,
                color: doc.ready ? T.amber : T.mut2,
              }}
            >
              {doc.num}
            </span>
            <span>
              <span style={{ color: T.text }}>{doc.name}</span>
              <span
                style={{
                  display: "block",
                  fontSize: 10,
                  color: T.mut2,
                  marginTop: 1,
                }}
              >
                Trigger:
                {doc.trigger}
                {doc.at ? ` · generated ${doc.at}` : ""}
              </span>
            </span>
            <span
              style={{
                fontFamily: mono,
                fontSize: 10,
                fontWeight: 700,
                color: doc.ready ? T.up : T.mut2,
              }}
            >
              {doc.ready ? "✓ ISSUED" : "◷ PENDING"}
            </span>
          </div>
        ))}
        <div
          style={{
            padding: "8px 14px",
            borderTop: `1px solid ${T.line}`,
            fontSize: 10,
            color: T.mut2,
            lineHeight: 1.55,
          }}
        >
          In production this ledger maps one-to-one onto a certified {rules.tts}{" "}
          API integration ({rules.regulator}) — the platform writes each event
          as it seals, so the commodity system and the state system of record
          never diverge. Open any deal's Chain-of-Custody Documents to view the
          full instruments.
        </div>
      </div>
    </div>
  );
}
