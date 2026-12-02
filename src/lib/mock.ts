// Realistic fake run so the UI demos without the backend (?mock=1, or when /api/run fails).
import type {
  AgentInfo, AgentStep, DecisionQ, Evidence, Lane, Market, Mindset, PanelCell, Product, Recipe, RunEvent, SimOutput,
  SteerRequest, Verdict
} from './types'

type Emit = (e: RunEvent) => void
type Clip = Omit<Evidence, 'id' | 'lane' | 'verified'>
type Script = { agent: Omit<AgentInfo, 'status'>; steps: (AgentStep | { clip: Clip } | { reject: Clip; reason: string })[] }

const s = (agentId: string, kind: AgentStep['kind'], text: string, url?: string): AgentStep => ({ agentId, kind, text, url })

// ---------- research workers ----------
const WORKERS: Script[] = [
  {
    agent: { id: 'A1', lane: 'voice', title: 'Swiggy & Zomato reviews', goal: 'What do delivery-app buyers say about cold brew price and value in Bengaluru?' },
    steps: [
      s('A1', 'think', 'Delivery reviews are where price complaints surface first. Starting with Indiranagar & Koramangala outlets.'),
      s('A1', 'search', '"cold brew" review bengaluru zomato third wave price'),
      s('A1', 'read', 'Third Wave Coffee, Indiranagar — 2,140 reviews', 'https://www.zomato.com/bangalore/third-wave-coffee-indiranagar-bangalore/reviews'),
      { clip: { title: 'Zomato — Third Wave Coffee Indiranagar reviews', url: 'https://www.zomato.com/bangalore/third-wave-coffee-indiranagar-bangalore/reviews', quote: 'cold brew is great but ₹280 + delivery for 300ml is pushing it, I order it only on fridays now', claim: 'Heavy users already ration cold brew at ~₹280 delivered', stance: 'against', date: '2025-09' } },
      s('A1', 'search', 'swiggy cold brew bengaluru "worth it" OR "overpriced"'),
      s('A1', 'read', 'Blue Tokai Coffee Roasters, HSR — reviews', 'https://www.swiggy.com/restaurants/blue-tokai-coffee-roasters-hsr-layout-bangalore-61245'),
      { clip: { title: 'Swiggy — Blue Tokai HSR reviews', url: 'https://www.swiggy.com/restaurants/blue-tokai-coffee-roasters-hsr-layout-bangalore-61245', quote: 'honestly the only cold brew that tastes the same every time, happy to pay for that', claim: 'Consistency drives willingness to pay among regulars', stance: 'supports', date: '2025-11' } },
      { reject: { title: 'Swiggy — listing page', url: 'https://www.swiggy.com/city/bangalore/cold-brew', quote: 'most people in Bangalore would happily pay ₹350 for good cold brew', claim: 'Bangaloreans accept ₹350', stance: 'supports' }, reason: 'Quote not found on fetched page (likely paraphrased by the model)' },
      s('A1', 'report', 'Found 2 verified clippings: price fatigue at delivered ₹280+, but consistency earns loyalty.')
    ]
  },
  {
    agent: { id: 'A2', lane: 'voice', title: 'Reddit r/bangalore threads', goal: 'Find switching stories and price reactions from regular café-coffee drinkers.' },
    steps: [
      s('A2', 'think', 'Reddit gives longer-form switching stories. Using web_search snippets only (no scraping).'),
      s('A2', 'search', 'site:reddit.com r/bangalore cold brew price hike'),
      s('A2', 'read', 'r/bangalore — "Coffee prices in Bangalore are getting ridiculous"', 'https://www.reddit.com/r/bangalore/comments/1f3k2qa/coffee_prices_in_bangalore_are_getting_ridiculous/'),
      { clip: { title: 'r/bangalore — coffee prices thread', url: 'https://www.reddit.com/r/bangalore/comments/1f3k2qa/coffee_prices_in_bangalore_are_getting_ridiculous/', quote: 'switched to making cold brew at home with a french press, costs me like 60 bucks a glass', claim: 'Homemade at ~₹60 is the real substitute for price-sensitive drinkers', stance: 'against', date: '2025-08' } },
      s('A2', 'search', 'reddit bangalore "cold brew" favourite cafe loyal'),
      s('A2', 'read', 'r/bangalore — "Best cold brew in the city?"', 'https://www.reddit.com/r/bangalore/comments/1dz8m1x/best_cold_brew_in_the_city/'),
      { clip: { title: 'r/bangalore — best cold brew thread', url: 'https://www.reddit.com/r/bangalore/comments/1dz8m1x/best_cold_brew_in_the_city/', quote: 'I don’t care about 20-30 rupees, I care that it’s not watery like the chains', claim: 'Quality-seekers are insensitive to ₹20–30 changes', stance: 'supports', date: '2025-06' } },
      s('A2', 'report', 'Two clear segments: home-brewers (₹60 anchor) vs quality-first regulars.')
    ]
  },
  {
    agent: { id: 'A3', lane: 'pricing', title: 'Competitor menu prices', goal: 'Current cold brew prices and promos at Starbucks, Third Wave, Blue Tokai, Subko.' },
    steps: [
      s('A3', 'think', 'Need current list prices for 300–350ml cold brew at the 4 nearest competitors.'),
      s('A3', 'search', 'starbucks india cold brew price 2025 tall'),
      s('A3', 'read', 'Starbucks India — Cold Brew menu', 'https://www.starbucks.in/menu/beverages/cold-brew'),
      { clip: { title: 'Starbucks India menu', url: 'https://www.starbucks.in/menu/beverages/cold-brew', quote: 'Starbucks Cold Brew Tall ₹ 345.00', claim: 'Starbucks anchors the top of the market at ₹345', stance: 'supports', date: '2025-11' } },
      s('A3', 'search', 'third wave coffee cold brew price menu bangalore'),
      s('A3', 'read', 'Third Wave Coffee — Menu', 'https://www.thirdwavecoffee.in/pages/menu'),
      { clip: { title: 'Third Wave Coffee menu', url: 'https://www.thirdwavecoffee.in/pages/menu', quote: 'Classic Cold Brew 280', claim: 'Closest competitor sits at ₹280, ₹40 above us', stance: 'supports', date: '2025-10' } },
      s('A3', 'read', 'Blue Tokai — Café menu', 'https://bluetokaicoffee.com/pages/cafe-menu'),
      { clip: { title: 'Blue Tokai café menu', url: 'https://bluetokaicoffee.com/pages/cafe-menu', quote: 'Cold Brew Black 260 · Cold Brew Tonic 300', claim: 'Blue Tokai prices just above us; a +10% move puts us level', stance: 'neutral', date: '2025-10' } },
      s('A3', 'report', 'Price ladder: home ₹60 → us ₹240 → Blue Tokai ₹260 → Third Wave ₹280 → Starbucks ₹345.')
    ]
  },
  {
    agent: { id: 'A4', lane: 'market', title: 'Market size & growth', goal: 'Estimate addressable cold-coffee buyers in urban Bengaluru with cited numbers.' },
    steps: [
      s('A4', 'think', 'Top-down: India café-coffee market → metro share → Bengaluru → cold-format share.'),
      s('A4', 'search', 'india specialty coffee market size 2025 cafe chains growth'),
      s('A4', 'read', 'IMARC — India Coffee Market Report 2025', 'https://www.imarcgroup.com/india-coffee-market'),
      { clip: { title: 'IMARC — India coffee market', url: 'https://www.imarcgroup.com/india-coffee-market', quote: 'The India coffee market size reached 4.4 Billion USD in 2024', claim: 'India coffee is a ~$4.4B market and growing', stance: 'neutral', date: '2025-02' } },
      s('A4', 'search', 'bengaluru cafe coffee consumers number quick commerce cold coffee demand'),
      s('A4', 'read', 'Economic Times — "Cold coffee is the new chai for Gen Z office goers"', 'https://economictimes.indiatimes.com/industry/cons-products/food/cold-coffee-demand-surges-quick-commerce/articleshow/112334501.cms'),
      { clip: { title: 'Economic Times — cold coffee demand', url: 'https://economictimes.indiatimes.com/industry/cons-products/food/cold-coffee-demand-surges-quick-commerce/articleshow/112334501.cms', quote: 'cold coffee orders on quick commerce platforms grew nearly 3x year-on-year in metros', claim: 'Cold coffee demand is growing ~3× YoY via quick-commerce', stance: 'supports', date: '2025-07' } },
      s('A4', 'report', 'Estimate ~1.2M addressable cold-coffee buyers in urban Bengaluru (cited, medium confidence).')
    ]
  },
  {
    agent: { id: 'A5', lane: 'analogs', title: 'Past café price moves', goal: 'What happened when Indian café chains changed beverage prices?' },
    steps: [
      s('A5', 'think', 'Looking for analog price changes with reported volume outcomes.'),
      s('A5', 'search', 'starbucks tata india price increase impact sales'),
      s('A5', 'read', 'Inc42 — Tata Starbucks FY24 results', 'https://inc42.com/buzz/tata-starbucks-fy24-revenue-loss/'),
      { clip: { title: 'Inc42 — Tata Starbucks FY24', url: 'https://inc42.com/buzz/tata-starbucks-fy24-revenue-loss/', quote: 'same-store sales growth slowed sharply after successive price increases', claim: 'Successive price hikes slowed same-store growth at the market leader', stance: 'against', date: '2024-10' } },
      s('A5', 'search', 'chaayos price hike customers reaction'),
      s('A5', 'read', 'The Ken — "Why café chains keep testing ₹20 price bumps"', 'https://the-ken.com/story/cafe-chains-price-bumps/'),
      { clip: { title: 'The Ken — café price bumps', url: 'https://the-ken.com/story/cafe-chains-price-bumps/', quote: 'a ₹20 increase on hero beverages barely moved footfall, but ₹50 did', claim: 'Small (≈₹20) increases on hero SKUs are absorbed; large ones are not', stance: 'supports', date: '2025-03' } },
      s('A5', 'report', 'Analogs say: small bumps absorbed, successive/large hikes bite.')
    ]
  },
  {
    agent: { id: 'A6', lane: 'science', title: 'Price psychology literature', goal: 'Find the mechanism and parameter ranges: reference price, loss aversion, elasticity, diffusion.' },
    steps: [
      s('A6', 'think', 'Need citable ranges for λ, beverage price elasticity and Bass p/q.'),
      s('A6', 'search', 'reference price effects loss aversion empirical generalizations Kalyanaram Winer'),
      s('A6', 'read', 'Kalyanaram & Winer (1995) — Empirical generalizations from reference price research', 'https://pubsonline.informs.org/doi/10.1287/mksc.14.3.G161'),
      { clip: { title: 'Kalyanaram & Winer 1995, Marketing Science', url: 'https://pubsonline.informs.org/doi/10.1287/mksc.14.3.G161', quote: 'consumers are more responsive to price increases than to price decreases', claim: 'Loss aversion around the reference price is an empirical regularity', stance: 'against', date: '1995' } },
      s('A6', 'search', 'meta-analysis price elasticity food beverages Andreyeva'),
      s('A6', 'read', 'Andreyeva et al. (2010) — Price elasticity of demand for food', 'https://ajph.aphapublications.org/doi/10.2105/AJPH.2008.151415'),
      { clip: { title: 'Andreyeva, Long & Brownell 2010, AJPH', url: 'https://ajph.aphapublications.org/doi/10.2105/AJPH.2008.151415', quote: 'Price elasticities for food away from home ranged from 0.23 to 0.81', claim: 'Food-away-from-home elasticity band ≈ −0.2 to −0.8', stance: 'supports', date: '2010' } },
      s('A6', 'report', 'Method grounded: λ≈2.25 (Tversky–Kahneman), elasticity band −0.2…−0.8, Bass q≈0.38.')
    ]
  }
]

const FOLLOWUP: Script = {
  agent: { id: 'A8', lane: 'voice', title: 'Blinkit / quick-commerce reviews', goal: 'Critic follow-up: find negative reactions to price on quick-commerce.' },
  steps: [
    s('A8', 'search', 'blinkit cold brew bottle price review bangalore expensive'),
    s('A8', 'read', 'Blinkit — Cold brew bottles (ratings & reviews)', 'https://blinkit.com/prn/cold-brew-coffee-bottle/prid/523144'),
    { clip: { title: 'Blinkit product reviews', url: 'https://blinkit.com/prn/cold-brew-coffee-bottle/prid/523144', quote: 'good but for this price I can get the sleepy owl pack and make 5 glasses', claim: 'Quick-commerce shoppers compare against multi-serve packs', stance: 'against', date: '2025-10' } },
    { reject: { title: 'Blinkit search page', url: 'https://blinkit.com/s/?q=cold%20brew', quote: 'price was never an issue for me', claim: 'Price is not an issue', stance: 'supports' }, reason: 'Search-results page has no reviews; quote not found' },
    s('A8', 'report', 'Added 1 negative clipping; quick-commerce buyers anchor on multi-serve packs.')
  ]
}

const BONUS: Record<string, Clip> = {
  voice: { title: 'Google Maps — Northside Roasters Koramangala', url: 'https://maps.google.com/?cid=1328894411903', quote: 'the cold brew is the reason I come here, would still come if it was a bit more', claim: 'Own-café regulars signal tolerance for a small increase', stance: 'supports', date: '2025-11' },
  pricing: { title: 'Subko — menu', url: 'https://subko.coffee/pages/menu', quote: 'Cold Brew 290', claim: 'Premium indie roasters price at ₹290', stance: 'supports', date: '2025-09' },
  market: { title: 'Statista — out-of-home coffee India', url: 'https://www.statista.com/outlook/cmo/hot-drinks/coffee/india', quote: 'out-of-home consumption accounts for a growing share of coffee volume', claim: 'Out-of-home coffee share is rising', stance: 'neutral', date: '2025' },
  analogs: { title: 'Mint — Blue Tokai pricing', url: 'https://www.livemint.com/companies/blue-tokai-pricing-strategy.html', quote: 'we raised prices twice without losing our regulars', claim: 'Indie roaster raised twice without losing regulars', stance: 'supports', date: '2024-12' },
  science: { title: 'Bass (1969), Management Science', url: 'https://pubsonline.informs.org/doi/10.1287/mnsc.15.5.215', quote: 'the probability that an initial purchase will be made at T given that no purchase has yet been made is a linear function of the number of previous buyers', claim: 'Diffusion via imitation (Bass q)', stance: 'neutral', date: '1969' }
}

// ---------- mindsets / recipe / panel ----------
export const MOCK_MINDSETS: Mindset[] = [
  { id: 'M1', name: 'Habit loyalist', share: 0.3, description: 'Buys the same cold brew most weekdays; the ritual matters more than ₹20.', jobs: ['Get through the post-lunch slump', 'A reliable daily treat'], triggers: ['Taste inconsistency', 'Price jump above ₹300'], channel: 'Walk-in, own cafés', evidence: ['E2', 'E4', 'E10'], confidence: 'high', psych: { refPrice: 270, lossAversion: 2.0, elasticity: [-0.6, -0.25], habit: 0.82, bassP: 0.01, bassQ: 0.3 } },
  { id: 'M2', name: 'Deal hunter', share: 0.22, description: 'Orders on delivery apps when there is an offer; compares to homemade.', jobs: ['Cheap caffeine on the go'], triggers: ['Any visible price rise', 'Competitor offers'], channel: 'Swiggy / Zomato', evidence: ['E1', 'E3', 'E14'], confidence: 'medium', psych: { refPrice: 220, lossAversion: 2.6, elasticity: [-2.6, -1.6], habit: 0.35, bassP: 0.03, bassQ: 0.25 } },
  { id: 'M3', name: 'Quality upgrader', share: 0.2, description: 'Chooses specialty over chains for taste; reads origin labels.', jobs: ['Treat myself to the good stuff', 'Signal taste'], triggers: ['Watery or inconsistent brew'], channel: 'Own cafés + Blinkit', evidence: ['E4', 'E6', 'E7'], confidence: 'medium', psych: { refPrice: 285, lossAversion: 1.6, elasticity: [-0.5, -0.2], habit: 0.7, bassP: 0.02, bassQ: 0.45 } },
  { id: 'M4', name: 'Convenience grazer', share: 0.18, description: 'Picks whatever arrives fastest; quick-commerce native.', jobs: ['Cold coffee in 10 minutes'], triggers: ['Delivery time', 'Out of stock'], channel: 'Blinkit / Zepto', evidence: ['E9', 'E14'], confidence: 'low', psych: { refPrice: 265, lossAversion: 2.2, elasticity: [-1.2, -0.6], habit: 0.5, bassP: 0.04, bassQ: 0.35 } },
  { id: 'M5', name: 'Skeptic switcher', share: 0.1, description: 'Thinks café coffee is overpriced; drifts to home brewing.', jobs: ['Save money without giving up cold brew'], triggers: ['Any price rise', 'Friends home-brewing'], channel: 'Mixed', evidence: ['E3', 'E10'], confidence: 'medium', psych: { refPrice: 180, lossAversion: 2.8, elasticity: [-3.0, -1.8], habit: 0.25, bassP: 0.01, bassQ: 0.2 } }
]

export const MOCK_RECIPE: Recipe = {
  summary:
    'Each simulated buyer belongs to one mindset. A price change is felt against that mindset’s reference price with loss aversion λ (rises hurt ~2× more than equal cuts help), filtered through habit (status-quo stickiness) and a cited elasticity band. Crowd-panel stated reactions set the direction; a 35% intent-to-action discount converts what people say into what they do. Word of mouth spreads switching and adoption through a Bass diffusion process. One in four worlds has a competitor matching the move.',
  intentToAction: 0.35,
  competitorMatchProb: 0.25,
  citations: [
    { id: 'C1', title: 'Tversky & Kahneman (1991) — Loss aversion in riskless choice', url: 'https://doi.org/10.2307/2937956', why: 'λ ≈ 2.25: losses loom ~2× larger than gains' },
    { id: 'C2', title: 'Kalyanaram & Winer (1995) — Reference price generalizations', url: 'https://pubsonline.informs.org/doi/10.1287/mksc.14.3.G161', why: 'Asymmetric response to price increases vs decreases' },
    { id: 'C3', title: 'Andreyeva et al. (2010) — Food price elasticity meta-analysis', url: 'https://ajph.aphapublications.org/doi/10.2105/AJPH.2008.151415', why: 'Elasticity band for food away from home' },
    { id: 'C4', title: 'Bass (1969) — A new product growth model', url: 'https://pubsonline.informs.org/doi/10.1287/mnsc.15.5.215', why: 'Diffusion via innovation (p) and imitation (q)' },
    { id: 'C5', title: 'Morwitz et al. (2007) — When do purchase intentions predict sales?', url: 'https://doi.org/10.1016/j.ijforecast.2007.05.015', why: 'Stated intent overstates action → intent-to-action discount' }
  ]
}

const QUOTES: Record<string, [string, string]> = {
  M1: ['I’d grumble but I’d still buy it on my way in.', 'If it’s the same taste, ₹20 more is fine.'],
  M2: ['At that price I’m just ordering whatever has an offer.', 'Cheaper? Then I’d order it twice a week.'],
  M3: ['Price isn’t the issue, keep the beans the same.', 'Honestly still cheaper than Third Wave.'],
  M4: ['I just tap whatever shows up first on Blinkit.', 'Didn’t notice the price, noticed it was in stock.'],
  M5: ['That’s it, I’m making it at home.', 'A cut wouldn’t change much, it’s still ₹200+.']
}

export function mockPanel(mindsets: Mindset[], d: DecisionQ, base = 240): PanelCell[] {
  return mindsets.flatMap((m) =>
    d.variants.map((v) => {
      const pct = (v.priceChangePct ?? 0) / 100
      const sens = -(m.psych.elasticity[0] + m.psych.elasticity[1]) / 2 // 0.15..1.7
      const over = Math.max(0, (base * (1 + pct) - m.psych.refPrice) / m.psych.refPrice) // above this mindset's reference price
      const pain = pct > 0 ? pct * sens * m.psych.lossAversion * 0.6 + over * m.psych.lossAversion * 25 : pct * sens * 1.2
      const less = Math.max(0.03, Math.min(0.45, 0.08 + Math.max(0, pain) * 0.9))
      const sw = Math.max(0.02, Math.min(0.85, 0.04 + Math.max(0, pain) * (1 - m.psych.habit * 0.6) * 1.6))
      const more = Math.max(0.03, Math.min(0.45, 0.1 + Math.max(0, -pain) * 1.1))
      const same = Math.max(0.05, 1 - less - sw - more)
      const tot = less + sw + more + same
      const q = QUOTES[m.id] ?? ['It depends.', 'Probably the same.']
      return {
        mindsetId: m.id,
        variantId: v.id,
        probs: { more: more / tot, same: same / tot, less: less / tot, switch: sw / tot },
        spread: Math.min(0.6, 0.12 + Math.abs(pct) * 1.2 * (m.confidence === 'low' ? 1.5 : 1)),
        samples: 8,
        quotes: [pct > 0 ? q[0] : q[1]]
      }
    })
  )
}

// ---------- the run ----------
export type MockRun = { steer: (r: Omit<SteerRequest, 'runId'>) => void; stop: () => void; done: Promise<void> }

export function startMockRun(decision: DecisionQ, emit: Emit, speed = 1): MockRun {
  let stopped = false
  let eid = 0
  let cost = 0
  const inbox: Record<string, string[]> = {}
  const stoppedAgents = new Set<string>()
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, (ms * (0.7 + Math.random() * 0.6)) / speed))
  const tick = (usd: number) => emit({ t: 'cost', usd: +(cost += usd).toFixed(3) })
  const lanes: Lane[] = ['voice', 'pricing', 'market', 'analogs', 'science']

  const clip = (agentId: string, lane: Lane, c: Clip) => {
    const item: Evidence = { ...c, id: `E${++eid}`, lane, verified: true }
    emit({ t: 'step', step: s(agentId, 'clip', `${item.id}: “${c.quote}”`, c.url) })
    emit({ t: 'evidence', item })
  }

  async function runWorker(w: Script, startDelay: number) {
    await sleep(startDelay)
    if (stopped) return
    const lane = w.agent.lane as Lane
    emit({ t: 'spawn', agent: { ...w.agent, status: 'queued' } })
    await sleep(500)
    emit({ t: 'agent_status', agentId: w.agent.id, status: 'working' })
    for (const st of w.steps) {
      if (stopped) return
      // steer inbox, checked between steps like the real harness
      const msg = inbox[w.agent.id]?.shift()
      if (msg) {
        if (/^stop\b/i.test(msg)) {
          stoppedAgents.add(w.agent.id)
          emit({ t: 'step', step: s(w.agent.id, 'think', 'Stopping as asked. Returning what I have.') })
          emit({ t: 'agent_status', agentId: w.agent.id, status: 'stopped', note: 'stopped by you' })
          return
        }
        emit({ t: 'step', step: s(w.agent.id, 'think', `Redirecting per your note: “${msg}”.`) })
        await sleep(700)
        emit({ t: 'step', step: s(w.agent.id, 'search', `${w.agent.title.toLowerCase()} ${msg.toLowerCase()}`) })
        await sleep(900)
        const b = BONUS[lane]
        emit({ t: 'step', step: s(w.agent.id, 'read', b.title, b.url) })
        await sleep(900)
        clip(w.agent.id, lane, b)
      }
      await sleep(1300)
      if (stoppedAgents.has(w.agent.id)) return
      if ('clip' in st) clip(w.agent.id, lane, st.clip)
      else if ('reject' in st) {
        const item: Evidence = { ...st.reject, id: `R${w.agent.id}`, lane, verified: false }
        emit({ t: 'step', step: s(w.agent.id, 'reject', `“${st.reject.quote}” — ${st.reason}`, st.reject.url) })
        emit({ t: 'rejected', item, reason: st.reason })
      } else {
        emit({ t: 'step', step: st })
        if (st.kind === 'read') tick(0.004)
        if (st.kind === 'search') tick(0.002)
      }
    }
    emit({ t: 'agent_status', agentId: w.agent.id, status: 'done' })
  }

  const done = (async () => {
    emit({ t: 'run', runId: 'mock-' + Math.random().toString(36).slice(2, 8) })
    emit({ t: 'stage', stage: 'plan' })
    emit({ t: 'manager', text: `Got it. You’re deciding: “${decision.question}” with ${decision.variants.length} options. I’ll plan the research first.` })
    await sleep(1400)
    emit({ t: 'plan', lanes: lanes.map((l) => ({ lane: l, queries: WORKERS.filter((w) => w.agent.lane === l).map((w) => w.agent.title) })) })
    emit({ t: 'manager', text: 'Plan: 6 workers across 5 lanes — customer voice (delivery apps + Reddit), competitor prices, market size, analog price moves, and the price-psychology literature. Every clipping must be found verbatim on the page or it gets rejected.' })
    tick(0.01)
    await sleep(900)
    emit({ t: 'stage', stage: 'research' })
    await Promise.all(WORKERS.map((w, i) => runWorker(w, i * 700)))
    if (stopped) return
    emit({ t: 'manager', text: `Research round done: ${eid} verified clippings, 1 rejected. Asking the critic to check coverage.` })

    emit({ t: 'stage', stage: 'critique' })
    emit({ t: 'spawn', agent: { id: 'A7', lane: 'critic', title: 'Coverage critic', goal: 'Find thin lanes and missing negative evidence.', status: 'working' } })
    await sleep(1200)
    emit({ t: 'step', step: s('A7', 'think', 'Voice lane has 2 negatives, but nothing from quick-commerce, which is 15% of sales.') })
    await sleep(1200)
    emit({ t: 'critique', gaps: ['No quick-commerce voice (15% of channel mix)', 'Only 1 analog with a measured outcome'], followups: ['blinkit cold brew price reviews'] })
    emit({ t: 'step', step: s('A7', 'report', 'Gap: quick-commerce buyers unheard. Requesting one follow-up worker.') })
    emit({ t: 'agent_status', agentId: 'A7', status: 'done' })
    emit({ t: 'manager', text: 'The critic flagged a gap: no quick-commerce voices. Spawning one follow-up worker for Blinkit.' })
    await runWorker(FOLLOWUP, 300)
    if (stopped) return

    emit({ t: 'stage', stage: 'mindsets' })
    emit({ t: 'spawn', agent: { id: 'A9', lane: 'mindsets', title: 'Mindset builder', goal: 'Cluster the clippings into 4–7 behavioural mindsets with cited psychology.', status: 'working' } })
    await sleep(1400)
    emit({ t: 'step', step: s('A9', 'think', 'Clustering by behaviour (habit, price reference, channel) — never by demographics.') })
    await sleep(1600)
    for (const m of MOCK_MINDSETS) {
      emit({ t: 'step', step: s('A9', 'report', `${m.name} · ${Math.round(m.share * 100)}% · λ=${m.psych.lossAversion} · cites ${m.evidence.join(', ')}`) })
      await sleep(350)
    }
    emit({ t: 'mindsets', items: MOCK_MINDSETS })
    emit({ t: 'agent_status', agentId: 'A9', status: 'done' })
    tick(0.03)
    emit({ t: 'manager', text: '5 mindsets built. The biggest is Habit loyalists (30%); Deal hunters (22%) are the most price-sensitive.' })

    emit({ t: 'stage', stage: 'recipe' })
    await sleep(1200)
    emit({ t: 'recipe', recipe: MOCK_RECIPE })
    emit({ t: 'manager', text: 'Method: reference-price loss aversion + habit + Bass diffusion, with a 35% intent-to-action discount. 5 papers cited.' })

    emit({ t: 'stage', stage: 'panel' })
    emit({ t: 'spawn', agent: { id: 'A10', lane: 'panel', title: 'Crowd panel', goal: `Ask each mindset about each of ${decision.variants.length} options, 8 samples per cell.`, status: 'working' } })
    const cells = mockPanel(MOCK_MINDSETS, decision)
    for (const c of cells) {
      if (stopped) return
      await sleep(260)
      emit({ t: 'panel', cell: c })
      const v = decision.variants.find((x) => x.id === c.variantId)
      const m = MOCK_MINDSETS.find((x) => x.id === c.mindsetId)
      emit({ t: 'step', step: s('A10', 'report', `${m?.name} × ${v?.label}: “${c.quotes[0]}”`) })
      tick(0.004)
    }
    emit({ t: 'agent_status', agentId: 'A10', status: 'done' })
    emit({ t: 'stage', stage: 'done' })
    emit({ t: 'manager', text: 'All done. Open Simulate to run 2,000 futures for each option, then I’ll write the decision.' })
  })()

  return {
    done,
    stop: () => {
      stopped = true
    },
    steer: ({ agentId, text }) => {
      if (agentId) {
        ;(inbox[agentId] ||= []).push(text) // the UI shows the steer line optimistically
        return
      }
      // talking to the manager
      setTimeout(() => {
        if (/stop/i.test(text)) {
          emit({ t: 'manager', text: 'Understood — wrapping up after the current workers finish.' })
          return
        }
        const id = 'A' + (20 + Math.floor(Math.random() * 70))
        emit({ t: 'manager', text: `On it. Spawning a worker for “${text}”. Its clippings will join the evidence wall.` })
        void runWorker(
          {
            agent: { id, lane: 'voice', title: text.length > 34 ? text.slice(0, 32) + '…' : text, goal: `User request: ${text}` },
            steps: [
              s(id, 'think', 'New request from you via the manager.'),
              s(id, 'search', text.toLowerCase()),
              s(id, 'read', BONUS.voice.title, BONUS.voice.url),
              { clip: BONUS.voice },
              s(id, 'report', 'Added 1 clipping for your request.')
            ]
          },
          200
        )
      }, 600)
    }
  }
}

// ---------- suggest / decide fallbacks ----------
const RESEARCHED: Partial<Record<keyof Market, { value: string; evidence?: string[] }>> = {
  geography: { value: 'Bengaluru, urban' },
  targetBuyer: { value: 'People who buy café coffee 2+ times a week' },
  marketSize: { value: '1.2M addressable buyers', evidence: ['E7', 'E8'] },
  priceAnchors: { value: 'Starbucks ₹345, Third Wave ₹280, Blue Tokai ₹260, homemade ₹60', evidence: ['E3', 'E5', 'E6'] },
  competitors: { value: 'Starbucks (₹345, premium chain), Third Wave (₹280, specialty chain), Blue Tokai (₹260, roaster cafés), Subko (₹290, indie premium)', evidence: ['E5', 'E6'] },
  frequency: { value: '2–3 cups/week, weekday mornings', evidence: ['E1'] },
  channelMix: { value: '55% delivery apps, 45% walk-in', evidence: ['E8'] }
}
export async function mockSuggest(_p: Product, market: Partial<Market>): Promise<Market> {
  await new Promise((r) => setTimeout(r, 900))
  const out = { ...market } as Market
  for (const k of Object.keys(RESEARCHED) as (keyof Market)[]) {
    const cur = market[k]
    if (cur && String(cur.value).trim()) continue
    const r = RESEARCHED[k]!
    ;(out as Record<string, unknown>)[k] = r.evidence ? { value: r.value, source: 'researched', evidence: r.evidence } : { value: r.value, source: 'assumed' }
  }
  if (!out.constraints?.value) out.constraints = { value: 'Margin floor 60% (assumed industry norm)', source: 'assumed' }
  if (!out.horizonWeeks?.value) out.horizonWeeks = { value: 12, source: 'assumed' }
  return out
}

export function mockDecide(d: DecisionQ, sim: SimOutput): Verdict {
  const best = sim.variants.find((v) => v.variantId === sim.bestVariantId) ?? sim.variants[0]
  const bv = d.variants.find((v) => v.id === best?.variantId)
  const sq = d.variants.find((v) => v.isStatusQuo)
  const win = Math.round((best?.winProb ?? 0.5) * 100)
  const isSq = bv?.isStatusQuo
  const top = [...sim.sensitivity].sort((a, b) => Math.abs(b.high - b.low) - Math.abs(a.high - a.low))[0]
  return {
    headline: isSq ? `Hold at ${sq?.label.replace('Keep ', '')} — no option reliably beats today` : `Go with ${bv?.label}: beats today in ${win}% of futures`,
    recommendedVariantId: best?.variantId ?? d.variants[0].id,
    confidence: win > 70 ? 'high' : win > 55 ? 'medium' : 'low',
    why: [
      'Habit loyalists (30%) and Quality upgraders (20%) barely react to a ₹20–30 move — consistency is what they pay for [E2][E4].',
      'You sit ₹20–40 under Blue Tokai and Third Wave, so a small rise stays below the market reference price [E5][E6]; loss aversion only bites above ~₹280 [E11].',
      'Analogs: ₹20 bumps on hero beverages were absorbed, successive or ₹50 hikes were not [E9][E10].'
    ],
    risks: [
      'Deal hunters (22%) shift to offers or home brew — retention drops in most worlds [E1][E3].',
      'Quick-commerce shoppers compare against multi-serve packs [E14].',
      'A competitor price-match in ~25% of worlds narrows the gain.'
    ],
    whatWouldChangeThis: [
      top ? `The call is most sensitive to “${top.param}” — at its pessimistic end the revenue index falls to ~${Math.round(Math.min(top.low, top.high))}.` : 'Deal-hunter share above ~35% flips the call.',
      'If Third Wave cuts to ₹250, the reference price moves and the rise starts to hurt.',
      'If repeat rate falls below 32% in the test cafés.'
    ],
    testPlan: [
      { step: `Raise price in 2 of 6 cafés (Indiranagar, HSR); keep 4 as control`, metric: 'Cups/week per café vs control', duration: '3 weeks' },
      { step: 'Mirror the change on Swiggy for those 2 cafés only', metric: 'Delivery conversion and repeat within 14 days', duration: '3 weeks' },
      { step: 'Intercept survey: 30 regulars per café', metric: '“Noticed the change?” and stated switching', duration: 'Week 2' }
    ],
    killCriteria: ['Cups/week drop > 8% vs control after 2 weeks', '30-day repeat falls below 32%', 'Delivery conversion down > 12%']
  }
}
