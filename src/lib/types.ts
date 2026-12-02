// Agora shared contract (server harness <-> UI <-> simulator). See notes/SPEC.md.
// Studios persist client-side (localStorage). Server routes are stateless and stream NDJSON RunEvents.

// ---------- Studio (one per product) ----------
export type SourceTag = 'user' | 'researched' | 'assumed'
export type Field<T = string> = { value: T; source: SourceTag; evidence?: string[] } // evidence ids when researched

export type Product = {
  name: string
  category: string
  description: string
  prices: string // e.g. "₹250 regular, ₹320 large"
  channels: string // e.g. "Own cafés 40%, Swiggy/Zomato 60%"
  claims: string // key features / positioning
  stage: 'idea' | 'launched' | 'scaling'
  knownNumbers?: string // optional real metrics, free text: "~9k cups/week, 38% repeat"
  /** Product photos (data URLs, downscaled client-side to <=800px). */
  images?: string[]
  /** Models / SKUs / variants of the product the user sells today. */
  skus?: { id: string; name: string; price: number; currency?: string; image?: string; notes?: string }[]
}

export type Market = {
  geography: Field
  targetBuyer: Field // behavioural, not demographic
  marketSize: Field // e.g. "1.2M addressable buyers"
  priceAnchors: Field // competitors/substitutes with prices
  competitors: Field
  frequency: Field // purchase frequency & occasion
  channelMix: Field
  horizonWeeks: Field<number>
  constraints: Field // budget, margin floor...
}
export const MARKET_FIELDS: { key: keyof Market; label: string; hint: string }[] = [
  { key: 'geography', label: 'Geography', hint: 'Where you sell, e.g. Bengaluru + Pune, urban' },
  { key: 'targetBuyer', label: 'Target buyer', hint: 'Describe by behaviour, e.g. buys café coffee 3+ times a week' },
  { key: 'marketSize', label: 'Market size', hint: 'Addressable buyers, e.g. 1.2M' },
  { key: 'priceAnchors', label: 'Price anchors', hint: 'What buyers compare you to, with prices' },
  { key: 'competitors', label: 'Competitors', hint: 'Names, prices, positioning' },
  { key: 'frequency', label: 'Purchase frequency', hint: 'How often and when they buy' },
  { key: 'channelMix', label: 'Channel mix', hint: 'Where purchases happen' },
  { key: 'horizonWeeks', label: 'Horizon (weeks)', hint: 'How far to simulate, e.g. 12' },
  { key: 'constraints', label: 'Constraints', hint: 'Budget, margin floor, anything off-limits' }
]

export type Variant = { id: string; label: string; description: string; isStatusQuo?: boolean; priceChangePct?: number }
export type DecisionQ = { id: string; question: string; type: 'price' | 'launch' | 'pack' | 'promo' | 'channel' | 'creative' | 'feature' | 'other'; variants: Variant[] }

export type Studio = {
  id: string
  createdAt: number
  product: Product
  market: Market
  runs: RunRecord[]
}

// ---------- Research ----------
export type Lane = 'voice' | 'pricing' | 'market' | 'analogs' | 'science'
export const LANES: { id: Lane; label: string }[] = [
  { id: 'voice', label: 'Voice of customer' },
  { id: 'pricing', label: 'Price & competitors' },
  { id: 'market', label: 'Market data' },
  { id: 'analogs', label: 'Analog cases' },
  { id: 'science', label: 'Science' }
]

export type Evidence = {
  id: string // "E1"
  lane: Lane
  title: string
  url: string
  quote: string // exact text found on the fetched page (verified) or search snippet
  claim: string // what it tells us, one line
  stance: 'supports' | 'against' | 'neutral' // relative to the decision's main variant
  date?: string
  verified: boolean // quote found in fetched page text
}

// ---------- Mindsets & psychology ----------
export type Mindset = {
  id: string // "M1"
  name: string // "Habit loyalist"
  share: number // 0..1, all sum to 1
  description: string
  jobs: string[] // jobs-to-be-done
  triggers: string[] // switching triggers
  channel: string
  evidence: string[] // evidence ids
  confidence: 'low' | 'medium' | 'high'
  psych: {
    refPrice: number // reference price in local currency units (0 if n/a)
    lossAversion: number // λ, ~2.25 default (Kahneman–Tversky)
    elasticity: [number, number] // price elasticity band, negative numbers e.g. [-1.8, -0.9]
    habit: number // 0..1 probability of sticking with status quo absent strong trigger
    bassP: number // innovation coefficient, ~0.01-0.05
    bassQ: number // imitation coefficient, ~0.2-0.5
  }
}

/** Crowd-panel reaction distribution for one mindset x variant (stated intent). */
export type PanelCell = {
  mindsetId: string
  variantId: string
  probs: { more: number; same: number; less: number; switch: number } // sums to 1 (mean)
  spread: number // 0..1 disagreement across panel samples (drives uncertainty)
  samples: number
  quotes: string[] // 1-3 short first-person quotes (simulated, labelled as such)
}

export type Citation = { id: string; title: string; url: string; why: string } // science lane papers used for the method

export type Recipe = {
  summary: string // how we simulate this decision and why
  intentToAction: number // 0..1 discount applied to stated "more/less/switch" intent
  competitorMatchProb: number // chance a competitor responds
  citations: Citation[]
}

// ---------- Simulation (client-side Monte Carlo) ----------
export type Band = { p10: number; p50: number; p90: number }
export type SimInput = {
  mindsets: Mindset[]
  panel: PanelCell[]
  variants: Variant[]
  recipe: Recipe
  marketSize: number // buyers
  basePrice: number
  weeks: number
  worlds: number // e.g. 2000
  knobs?: { priceDeltaPct?: number; promoDepthPct?: number; competitorMatchProb?: number }
}
export type VariantSim = {
  variantId: string
  weekly: { buyers: Band[]; revenue: Band[] } // per week
  totalRevenue: Band
  revenueIndex: Band // vs status quo = 100
  retention: Band // share of baseline buyers still buying
  winProb: number // P(total revenue > status quo) across worlds
  perMindset: { mindsetId: string; retention: number; switchRate: number }[]
  sampleWorlds: number[][] // ~40 sample weekly-revenue paths for the fan/spaghetti chart
}
export type Sensitivity = { param: string; low: number; high: number } // revenue index swing for tornado
export type SimOutput = { variants: VariantSim[]; sensitivity: Sensitivity[]; bestVariantId: string; ms: number }

// ---------- Decision ----------
export type Verdict = {
  headline: string // "Go with V2 (₹279): beats today in 74% of futures"
  recommendedVariantId: string
  confidence: 'low' | 'medium' | 'high'
  why: string[] // cite [E#] and mechanism
  risks: string[]
  whatWouldChangeThis: string[]
  testPlan: { step: string; metric: string; duration: string }[]
  killCriteria: string[]
}

export type RunRecord = {
  id: string
  at: number
  decision: DecisionQ
  evidence: Evidence[]
  rejected: Evidence[]
  mindsets: Mindset[]
  panel: PanelCell[]
  recipe?: Recipe
  verdict?: Verdict
}

// ---------- Streamed events (POST /api/run) ----------
export type Stage = 'plan' | 'research' | 'critique' | 'mindsets' | 'recipe' | 'panel' | 'done' | 'error'
/** A worker agent the manager spawned. Each is individually visible and steerable. */
export type AgentInfo = {
  id: string // "A3"
  lane: Lane | 'mindsets' | 'panel' | 'critic'
  title: string // "Zomato & Swiggy reviews"
  goal: string
  status: 'queued' | 'working' | 'waiting' | 'done' | 'stopped' | 'failed'
}
/** One line in an agent's live feed (what it's doing right now). */
export type AgentStep = {
  agentId: string
  kind: 'think' | 'search' | 'read' | 'clip' | 'reject' | 'report' | 'steer' | 'error'
  text: string
  url?: string
}

export type RunEvent =
  | { t: 'run'; runId: string } // first event; use runId for /api/steer
  | { t: 'manager'; text: string } // the main agent talking to the user (coordination, summaries)
  | { t: 'spawn'; agent: AgentInfo } // manager created a worker
  | { t: 'agent_status'; agentId: string; status: AgentInfo['status']; note?: string }
  | { t: 'step'; step: AgentStep } // a worker's live feed line
  | { t: 'stage'; stage: Stage; note?: string }
  | { t: 'log'; text: string }
  | { t: 'plan'; lanes: { lane: Lane; queries: string[] }[] }
  | { t: 'agent'; id: string; lane: Lane; query: string; status: 'searching' | 'reading' | 'done' | 'failed'; found?: number; pages?: number }
  | { t: 'evidence'; item: Evidence } // accepted clipping
  | { t: 'rejected'; item: Evidence; reason: string } // failed verification
  | { t: 'critique'; gaps: string[]; followups: string[] }
  | { t: 'variants'; items: Variant[] }
  | { t: 'mindsets'; items: Mindset[] }
  | { t: 'recipe'; recipe: Recipe }
  | { t: 'panel'; cell: PanelCell }
  | { t: 'cost'; usd: number }
  | { t: 'error'; message: string }

// ---------- API request shapes ----------
/** POST /api/steer: talk to the manager (agentId omitted) or steer one worker.
 *  Workers read their inbox between steps. Commands: free text redirects the agent; "stop" stops it.
 *  Talking to the manager can spawn new workers ("also look at Blinkit reviews") or stop the run. */
export type SteerRequest = { runId: string; agentId?: string; text: string }
export type RunRequest = { product: Product; market: Market; decision: DecisionQ; cutoffDate?: string; anonymized?: boolean }
export type SuggestRequest = { product: Product; market: Partial<Market> } // -> { market: Market } with source 'researched'|'assumed'
export type DecideRequest = { product: Product; market: Market; decision: DecisionQ; evidence: Evidence[]; mindsets: Mindset[]; sim: SimOutput }

// ---------- Backtest ----------
export type BacktestCase = {
  id: string
  title: string // revealed AFTER the run, e.g. "Tropicana carton redesign (2009)"
  brief: { product: Product; market: Market; decision: DecisionQ } // anonymised: no brand, people or dates
  cutoffDate: string // research may only use sources before this
  actual: {
    variantId: string // which variant the company actually chose
    revenueIndex: number // realised outcome vs counterfactual status quo = 100 (approx)
    direction: 'up' | 'down' | 'flat'
    summary: string
    sources: { title: string; url: string }[]
  }
}
export type BacktestScore = {
  caseId: string
  leaked: boolean // model could name the company from the anonymised brief
  leakGuess?: string
  predictedDirection: 'up' | 'down' | 'flat'
  directionCorrect: boolean
  withinBand: boolean
  predicted: Band
  actualIndex: number
}
