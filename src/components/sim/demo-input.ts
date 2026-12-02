// Realistic sample SimInput: a Bengaluru specialty coffee brand deciding on cold brew pricing (₹250 today).
// Lets the app shell render the playground without the research backend.
import type { Mindset, PanelCell, SimInput, Variant } from '@/lib/types'

export const DEMO_VARIANTS: Variant[] = [
  { id: 'V0', label: 'Keep ₹250', description: 'Status quo: cold brew stays at ₹250', isStatusQuo: true, priceChangePct: 0 },
  { id: 'V1', label: '₹299', description: 'Raise cold brew to ₹299', priceChangePct: 19.6 },
  { id: 'V2', label: '₹279', description: 'Raise cold brew to ₹279, just under the ₹280 café anchor', priceChangePct: 11.6 },
  { id: 'V3', label: '₹299 + loyalty', description: '₹299 with a 10th-cup-free card (effective ≈₹272 for regulars)', priceChangePct: 8.8 }
]

const ps = (refPrice: number, lossAversion: number, elasticity: [number, number], habit: number, bassP: number, bassQ: number) =>
  ({ refPrice, lossAversion, elasticity, habit, bassP, bassQ })

export const DEMO_MINDSETS: Mindset[] = [
  { id: 'M1', name: 'Habit loyalists', share: 0.28, description: 'Same café, same order, most weekday mornings.', jobs: ['Start the workday'], triggers: ['Store closes', 'Quality drop'], channel: 'Own cafés', evidence: ['E2', 'E5'], confidence: 'high', psych: ps(260, 2.0, [-0.7, -0.3], 0.8, 0.02, 0.3) },
  { id: 'M2', name: 'Deal hunters', share: 0.22, description: 'Order via Swiggy/Zomato when there is a coupon.', jobs: ['Cheap caffeine fix'], triggers: ['Coupon elsewhere', 'Price rise'], channel: 'Aggregators', evidence: ['E1', 'E7'], confidence: 'medium', psych: ps(230, 2.6, [-2.2, -1.4], 0.3, 0.03, 0.35) },
  { id: 'M3', name: 'Quality upgraders', share: 0.18, description: 'Pay for single-origin, read the bean notes.', jobs: ['Treat myself', 'Try new origins'], triggers: ['New roaster buzz'], channel: 'Own cafés', evidence: ['E3', 'E9'], confidence: 'medium', psych: ps(320, 1.6, [-0.6, -0.2], 0.5, 0.04, 0.45) },
  { id: 'M4', name: 'Office regulars', share: 0.17, description: 'Team orders to the office 2–3× a week.', jobs: ['Fuel afternoon meetings'], triggers: ['Delivery delays', 'Expense caps'], channel: 'Aggregators', evidence: ['E4'], confidence: 'medium', psych: ps(270, 2.25, [-1.3, -0.7], 0.6, 0.02, 0.3) },
  { id: 'M5', name: 'Weekend explorers', share: 0.1, description: 'Café-hop on weekends, post on Instagram.', jobs: ['Discover places'], triggers: ['Novelty', 'Friends’ posts'], channel: 'Own cafés', evidence: ['E6', 'E8'], confidence: 'low', psych: ps(290, 2.0, [-1.2, -0.6], 0.2, 0.05, 0.5) },
  { id: 'M6', name: 'Skeptics', share: 0.05, description: 'Think ₹250 is already too much for coffee.', jobs: ['Occasional indulgence'], triggers: ['Any price rise'], channel: 'Mixed', evidence: ['E1'], confidence: 'low', psych: ps(200, 2.8, [-2.5, -1.5], 0.4, 0.01, 0.2) }
]

// [more, same, less, switch] per mindset for V0..V3 (stated intent from a simulated crowd panel).
const P: Record<string, [number, number, number, number][]> = {
  M1: [[0.06, 0.9, 0.03, 0.01], [0.02, 0.58, 0.24, 0.16], [0.03, 0.83, 0.11, 0.03], [0.12, 0.7, 0.13, 0.05]],
  M2: [[0.08, 0.78, 0.09, 0.05], [0.01, 0.22, 0.32, 0.45], [0.02, 0.5, 0.3, 0.18], [0.05, 0.38, 0.3, 0.27]],
  M3: [[0.1, 0.85, 0.03, 0.02], [0.06, 0.8, 0.1, 0.04], [0.08, 0.84, 0.06, 0.02], [0.14, 0.76, 0.07, 0.03]],
  M4: [[0.05, 0.88, 0.05, 0.02], [0.02, 0.5, 0.28, 0.2], [0.03, 0.78, 0.14, 0.05], [0.1, 0.64, 0.17, 0.09]],
  M5: [[0.12, 0.78, 0.06, 0.04], [0.04, 0.62, 0.18, 0.16], [0.09, 0.74, 0.11, 0.06], [0.15, 0.68, 0.1, 0.07]],
  M6: [[0.02, 0.82, 0.1, 0.06], [0, 0.32, 0.3, 0.38], [0.01, 0.45, 0.32, 0.22], [0.02, 0.38, 0.3, 0.3]]
}
const SPREAD: Record<string, number> = { M1: 0.2, M2: 0.35, M3: 0.25, M4: 0.3, M5: 0.45, M6: 0.4 }

export const DEMO_PANEL: PanelCell[] = DEMO_MINDSETS.flatMap(m =>
  DEMO_VARIANTS.map((v, i) => {
    const [more, same, less, sw] = P[m.id][i]
    return { mindsetId: m.id, variantId: v.id, probs: { more, same, less, switch: sw }, spread: SPREAD[m.id], samples: 8, quotes: [] }
  })
)

export const DEMO_INPUT: SimInput = {
  mindsets: DEMO_MINDSETS,
  panel: DEMO_PANEL,
  variants: DEMO_VARIANTS,
  recipe: {
    summary: 'Panel-led Monte Carlo with reference-price loss aversion around the ₹280 café anchor.',
    intentToAction: 0.55,
    competitorMatchProb: 0.3,
    citations: []
  },
  marketSize: 90000,
  basePrice: 250,
  weeks: 12,
  worlds: 2000
}
