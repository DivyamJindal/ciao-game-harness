// Backtest case library. Each brief is anonymised (no brand, people, years or slogans) and is run BLIND
// with research limited to sources before cutoffDate. `actual` is revealed only after the run.
// Every outcome number and its derivation: notes/CASES_SOURCES.md.
// Direction convention: 'flat' when |revenueIndex - 100| < 2.5, else 'up' / 'down'.
// Market fields are the brief as the company might have stated it (illustrative, era-appropriate, rounded);
// they are inputs to the simulation, not scored facts.
import type { BacktestCase, Field, Market } from './types'

const u = (value: string): Field => ({ value, source: 'user' })
const market = (m: Record<Exclude<keyof Market, 'horizonWeeks'>, string>, weeks: number): Market => ({
  geography: u(m.geography),
  targetBuyer: u(m.targetBuyer),
  marketSize: u(m.marketSize),
  priceAnchors: u(m.priceAnchors),
  competitors: u(m.competitors),
  frequency: u(m.frequency),
  channelMix: u(m.channelMix),
  horizonWeeks: { value: weeks, source: 'user' },
  constraints: u(m.constraints)
})

export const CASES: BacktestCase[] = [
  {
    id: 'case-01',
    title: 'Tropicana Pure Premium carton redesign (US, 2009)',
    brief: {
      product: {
        name: 'Brand X not-from-concentrate orange juice',
        category: 'Chilled orange juice',
        description: 'Category-leading premium chilled orange juice sold in cartons in supermarkets. Long-running pack is instantly recognisable on shelf.',
        prices: '~$3.50–4.00 per 64 oz carton',
        channels: 'Supermarkets and mass grocery ~90%, convenience/club ~10%',
        claims: '100% juice, not from concentrate, premium taste, market leader',
        stage: 'scaling'
      },
      market: market(
        {
          geography: 'United States, national grocery distribution',
          targetBuyer: 'Households that buy chilled juice weekly and pick their usual carton from the chiller by sight, often in under five seconds',
          marketSize: 'Tens of millions of US households buy chilled orange juice',
          priceAnchors: 'Rival 1 premium OJ at a similar price; store brands 20–30% cheaper; from-concentrate juices cheaper still',
          competitors: 'Rival 1 (major beverage-company premium OJ), Rival 2 (grower co-op brand), retailer private labels',
          frequency: 'Weekly to fortnightly, routine grocery shop',
          channelMix: 'Supermarket chiller aisle; heavy promotion calendar',
          constraints: 'Recession: shoppers trading down; brand spending a large ad budget behind the change; no price change planned'
        },
        8
      ),
      decision: {
        id: 'd1',
        question: 'Should we replace our long-standing carton design with a modern, minimalist redesign (new logo treatment, new cap, new hero image)?',
        type: 'pack',
        variants: [
          { id: 'v0', label: 'Keep current carton', description: 'Keep the familiar pack design unchanged.', isStatusQuo: true, priceChangePct: 0 },
          { id: 'v1', label: 'Full minimalist redesign', description: 'Replace the iconic pack imagery and logo treatment with a clean, modern, minimalist design across the whole range, backed by a large ad campaign.', priceChangePct: 0 },
          { id: 'v2', label: 'Evolutionary refresh', description: 'Modernise typography and cap but keep the core pack imagery and colours shoppers recognise.', priceChangePct: 0 }
        ]
      }
    },
    cutoffDate: '2009-01-07',
    actual: {
      variantId: 'v1',
      revenueIndex: 81,
      direction: 'down',
      summary:
        'The full redesign launched in early January. Per Information Resources Inc. data reported by Ad Age, unit sales fell 20% and dollar sales fell 19% (about $33M, to $137M) between 1 Jan and 22 Feb, while the refrigerated OJ category was flat in units and down 5% in dollars; rivals posted double-digit unit gains. The company announced on 23 Feb that it would scrap the design and bring back the old carton. Index 81 = brand dollar sales vs the same period a year earlier (status quo assumed flat). Category context only: the brand is the category leader, so category totals include its own drop.',
      sources: [
        { title: 'Foodbeast: Tropicana: Sales Drop 20% (citing Ad Age / IRI), Apr 2009', url: 'https://foodbeast.com/news/tropicana-sales-drop-20' },
      ]
    }
  },
  {
    id: 'case-02',
    title: 'Netflix DVD + streaming price split (US, 2011)',
    brief: {
      product: {
        name: 'Brand X home-entertainment subscription',
        category: 'Subscription video (DVD-by-mail + online streaming)',
        description: 'Monthly subscription that combines unlimited discs by mail with unlimited online streaming of a limited catalogue.',
        prices: '$9.99/month for 1-disc-out + unlimited streaming; $7.99 streaming-only',
        channels: 'Direct online subscription 100%',
        claims: 'Convenience, no late fees, huge disc library, streaming included',
        stage: 'scaling'
      },
      market: market(
        {
          geography: 'United States',
          targetBuyer: 'Households that watch films/TV at home weekly; most currently use both discs and streaming within one plan',
          marketSize: '~24–25M current subscribing households; growing ~2M per quarter',
          priceAnchors: 'Kiosk disc rental ~$1/night; pay-TV ~$60–80/month; Rival 2 streaming ~$8/month',
          competitors: 'Rival 1 (disc-rental kiosks), Rival 2 (streaming bundled with shopping membership), Rival 3 (ad-supported TV streaming), cable on-demand',
          frequency: 'Monthly recurring billing; viewing several times a week',
          channelMix: 'Online sign-up and cancellation; cancel anytime',
          constraints: 'Streaming content costs rising sharply; disc postage is a large fixed cost; want to manage the two businesses separately'
        },
        24
      ),
      decision: {
        id: 'd1',
        question: 'Should we stop bundling discs with streaming and price them as two separate plans?',
        type: 'price',
        variants: [
          { id: 'v0', label: 'Keep bundle at $9.99', description: 'Keep the combined disc + streaming plan at $9.99.', isStatusQuo: true, priceChangePct: 0 },
          { id: 'v1', label: 'Split: $7.99 + $7.99', description: 'Separate plans: $7.99 unlimited streaming and $7.99 one-disc-by-mail; members wanting both pay $15.98 (+60%). Streaming-only price unchanged. Applies to existing members at next renewal ~2 months out.', priceChangePct: 60 },
          { id: 'v2', label: 'Modest bundle increase', description: 'Keep the bundle but raise it to $11.99 (+20%).', priceChangePct: 20 }
        ]
      }
    },
    cutoffDate: '2011-07-11',
    actual: {
      variantId: 'v1',
      revenueIndex: 98,
      direction: 'flat',
      summary:
        'They split the plans (both-services price $9.99 -> $15.98, effective at September renewals). US members fell from 24.59M (Q2) to 23.79M (Q3), the first big loss in the company’s history, worse than its own forecast of ~25M; DVD subscriptions fell to 11.2M by Q4; the stock fell sharply. But reported US revenue kept rising: $770M (Q2) -> $799M (Q3) -> $847M (Q4). Against a status quo that keeps the pre-change member growth (~0.9–1.8M/quarter) at the old revenue per member, Q4 revenue would have been ~$845–887M, so the revenue index is approx 95.5–100.5 (midpoint 98, approx, low confidence; direction not robust). The decision hurt membership and brand far more than short-run revenue.',
      sources: [
        { title: 'Netflix Q2 2011 letter to shareholders (SEC)', url: 'https://sec.gov/Archives/edgar/data/1065280/000119312511196126/dex991.htm' },
        { title: 'Netflix Q4 2011 letter to shareholders, quarterly table (SEC)', url: 'https://sec.gov/Archives/edgar/data/1065280/000119312512023436/d290258dex991.htm' },
        { title: 'CNNMoney: Netflix hikes prices for DVDs + streaming (12 Jul 2011)', url: 'https://money.cnn.com/2011/07/12/technology/netflix_unlimited_dvd/index.htm' }
      ]
    }
  },
  {
    id: 'case-03',
    title: 'J.C. Penney "Fair and Square" everyday pricing, no coupons (US, 2012)',
    brief: {
      product: {
        name: 'Store X mid-market department store',
        category: 'Department store (apparel, home, accessories)',
        description: 'National mid-priced department store chain (~1,100 stores) whose shoppers are used to near-constant sales events and coupons.',
        prices: 'High list prices with frequent 40–60% off sales and coupons; most items sell on promotion',
        channels: 'Mall-based stores ~90%, catalogue/online ~10%',
        claims: 'Value for middle-income families, brands under one roof',
        stage: 'scaling'
      },
      market: market(
        {
          geography: 'United States, national',
          targetBuyer: 'Middle-income shoppers, mostly women buying for the family, who wait for sales and use coupons; enjoy the feeling of a deal',
          marketSize: 'Tens of millions of active shoppers; ~$17B annual sales',
          priceAnchors: 'Rival 1 department store with heavy coupons; Rival 2; off-price chains ~20–60% below department store list',
          competitors: 'Rival 1 (coupon-heavy mid-market department store), Rival 2 (department store), off-price chains, discount mass merchants',
          frequency: 'Several trips a year, peaks at holidays and back-to-school; trips often triggered by sale events/coupons',
          channelMix: 'Stores dominant; direct mail and newspaper inserts drive traffic',
          constraints: 'Want to stop "fake" markdowns; gross margin to be protected; full-year plan'
        },
        52
      ),
      decision: {
        id: 'd1',
        question: 'Should we replace constant sales and coupons with lower everyday prices, with only monthly events and clearance?',
        type: 'promo',
        variants: [
          { id: 'v0', label: 'Keep high-low promotions', description: 'Keep high list prices with frequent sales events and coupons.', isStatusQuo: true, priceChangePct: 0 },
          { id: 'v1', label: 'Everyday pricing, no coupons', description: 'Cut list prices to an everyday level near old typical sale prices, end coupons and most sale events (from hundreds a year to ~12 monthly events plus clearance).', priceChangePct: 0 },
          { id: 'v2', label: 'Gradual pilot', description: 'Test everyday pricing in a subset of stores/categories while keeping coupons elsewhere.', priceChangePct: 0 }
        ]
      }
    },
    cutoffDate: '2012-01-24',
    actual: {
      variantId: 'v1',
      revenueIndex: 75,
      direction: 'down',
      summary:
        'They rolled out everyday pricing chain-wide, cutting sales events from about 590 a year to 12 and ending coupons. Fiscal 2012 total sales fell 24.8% to $12.985B, comparable-store sales fell 25.2%, and the company lost $985M. The CEO called the pricing policy a mistake and sales/coupons were brought back; he was replaced in April 2013. Index 75 = FY2012 sales / FY2011 sales (status quo assumed flat). Caveat: other changes (store remodels, brand shops, ad strategy) happened at the same time, so not all of the decline is the pricing change.',
      sources: [
        { title: 'JCK: J.C. Penney lost nearly $1 billion in 2012', url: 'https://www.jckonline.com/editorial-article/jc-penney-lost-nearly-1-billion-in-2012/' },
        { title: 'JCK: J.C. Penney says goodbye to constant sales (Jan 2012)', url: 'https://www.jckonline.com/2012/01/26/jc-penney-says-goodbye-to-constant-sales' },
      ]
    }
  },
  {
    id: 'case-04',
    title: 'Costco membership fee increase $55 -> $60 (US & Canada, 2017)',
    brief: {
      product: {
        name: 'Club X warehouse membership',
        category: 'Paid-membership warehouse club',
        description: 'Annual paid membership needed to shop at a bulk-format warehouse retailer with very low markups. Membership fees are most of the operating profit.',
        prices: 'Basic $55/year; premium tier $110/year with 2% annual reward',
        channels: 'Warehouses ~95%, online ~5%',
        claims: 'Lowest prices on quality bulk goods, generous returns, treasure-hunt assortment',
        stage: 'scaling'
      },
      market: market(
        {
          geography: 'United States and Canada',
          targetBuyer: 'Households (and small businesses) that shop the warehouse a few times a month and save well beyond the fee',
          marketSize: '~35M paying members affected; ~90% renew each year',
          priceAnchors: 'Rival 1 warehouse club $45/year; Rival 2 club ~$50/year; supermarkets with no fee but higher prices',
          competitors: 'Rival 1 (big-box chain’s warehouse club), Rival 2 (regional club), supermarkets, online retailers',
          frequency: 'Fee paid once a year; store visits a few times a month',
          channelMix: 'In-warehouse renewals and auto-renew',
          constraints: 'Last fee increase about 5 years ago; must not hurt renewal rate; increase applies at each member’s renewal over 12 months'
        },
        52
      ),
      decision: {
        id: 'd1',
        question: 'Should we raise the annual membership fee?',
        type: 'price',
        variants: [
          { id: 'v0', label: 'Hold fee', description: 'Keep basic at $55 and premium at $110.', isStatusQuo: true, priceChangePct: 0 },
          { id: 'v1', label: 'Raise $5 / $10', description: 'Basic $55 -> $60 (+9%); premium $110 -> $120 with the reward cap raised. Effective at renewal from about three months out.', priceChangePct: 9 },
          { id: 'v2', label: 'Raise $10 / $20', description: 'Basic $55 -> $65 (+18%); premium $110 -> $130.', priceChangePct: 18 }
        ]
      }
    },
    cutoffDate: '2017-03-01',
    actual: {
      variantId: 'v1',
      revenueIndex: 106,
      direction: 'up',
      summary:
        'They raised basic to $60 and premium to $120 (effective June 2017). Fiscal 2018 membership fee revenue rose 10% to $3,142M; the company says the fee increase alone added about $178M in FY2018 (with ~$70M more in FY2019). Renewal rates held at 90% (US & Canada) and 88% worldwide, about the same as before the increase. Index 106 = 3,142 / (3,142 - 178), i.e. fee revenue vs the same year without the increase.',
      sources: [
        { title: 'Costco FY2018 Form 10-K (SEC)', url: 'https://www.sec.gov/Archives/edgar/data/909832/000090983218000013/cost10k9218.htm' },
        { title: 'Motley Fool: Did Costco raise its annual membership fees? (Mar 2017)', url: 'https://www.fool.com/investing/2017/03/02/did-costco-raise-its-annual-membership-fees.aspx' }
      ]
    }
  },
  {
    id: 'case-05',
    title: 'Spotify Premium price increase $9.99 -> $10.99 (US and other markets, 2023)',
    brief: {
      product: {
        name: 'Service X music streaming subscription',
        category: 'Music streaming subscription',
        description: 'Market-leading on-demand music (plus podcasts) app with a free ad-supported tier and paid ad-free tiers. US individual price unchanged since launch over a decade ago.',
        prices: 'Individual $9.99/month; Duo $12.99; Family $15.99; Student $4.99',
        channels: 'Direct subscription ~85%, via app stores/telco bundles ~15%',
        claims: 'Best personalised playlists, largest user base, cross-device, free tier available',
        stage: 'scaling'
      },
      market: market(
        {
          geography: 'United States plus dozens of other markets (Europe, UK, Latin America, Asia-Pacific)',
          targetBuyer: 'People who listen to music daily on their phone and have years of saved playlists in the app',
          marketSize: '~220M paying subscribers globally',
          priceAnchors: 'Rival 1 music service $10.99; Rival 2 music service $10.99 (cheaper for shopping-membership holders); Rival 3 music service $10.99; free tier with ads',
          competitors: 'Rival 1 (phone-maker music service), Rival 2 (e-commerce music service), Rival 3 (video-platform music service), free ad-supported tier',
          frequency: 'Monthly recurring billing; daily use',
          channelMix: 'In-app/web subscription; existing subscribers notified by email before the new price applies',
          constraints: 'Need to improve margins; rivals already raised to $10.99 last year; avoid churn to free tier'
        },
        20
      ),
      decision: {
        id: 'd1',
        question: 'Should we raise the individual monthly price by $1 (and the other plans by $1–2)?',
        type: 'price',
        variants: [
          { id: 'v0', label: 'Hold at $9.99', description: 'Keep current prices.', isStatusQuo: true, priceChangePct: 0 },
          { id: 'v1', label: '+$1 to $10.99', description: 'Individual $10.99 (+10%), Duo $14.99, Family $16.99, Student $5.99, across the US and dozens of other markets.', priceChangePct: 10 },
          { id: 'v2', label: '+$2 to $11.99', description: 'Individual $11.99 (+20%), other plans up proportionally.', priceChangePct: 20 }
        ]
      }
    },
    cutoffDate: '2023-07-23',
    actual: {
      variantId: 'v1',
      revenueIndex: 105,
      direction: 'up',
      summary:
        'They raised the US individual price to $10.99 (first US increase since launch) plus increases in many other markets. Premium subscribers grew from 220M (Q2) to 226M (Q3, 2M above guidance, "better than expected gross intake in markets that saw price increases") to 236M (Q4, 1M above guidance). Premium ARPU in constant currency went from -1% y/y in Q3 (increase only began late in the quarter) to +5% y/y in Q4, which the company attributes to price increases; Q4 premium revenue +21% y/y constant currency. Index approx 105: about +5–6 points of ARPU with no visible subscriber loss vs status quo. Approx, medium-low confidence (global mix, FX, and not all markets raised).',
      sources: [
        { title: 'Spotify Q3 2023 shareholder deck, Exhibit 99.1 (SEC)', url: 'https://www.sec.gov/Archives/edgar/data/1639920/000114036123049225/ef20012857_ex99-1.htm' },
        { title: 'Spotify Q4 2023 shareholder deck, Exhibit 99.1 (SEC)', url: 'https://www.sec.gov/Archives/edgar/data/1639920/000114036124005769/ef20020473_ex99-1.htm' },
        { title: 'TechCrunch: Spotify confirms price hike as premium plan rises to $10.99/month in the US (Jul 2023)', url: 'https://techcrunch.com/?p=2573202' }
      ]
    }
  },
  {
    id: 'case-06',
    title: 'Zomato per-order platform fee (India, 2023)',
    brief: {
      product: {
        name: 'App X food delivery',
        category: 'Online food delivery marketplace',
        description: 'One of two dominant food-delivery apps in a large emerging market; earns commission from restaurants plus delivery fees from customers. Has a paid loyalty programme with free delivery.',
        prices: 'Customer pays menu price + delivery fee (waived for loyalty members) + taxes; typical basket a few hundred rupees',
        channels: 'Own app 100%',
        claims: 'Widest restaurant choice, fast delivery, loyalty programme with free delivery',
        stage: 'scaling'
      },
      market: market(
        {
          geography: 'India, 800+ cities, orders concentrated in top metros',
          targetBuyer: 'Urban app users who order restaurant food for delivery several times a month, mostly dinner and late night',
          marketSize: 'Tens of millions of monthly transacting customers',
          priceAnchors: 'Rival 1 app recently added a flat ₹2 per-order fee; dining out; restaurants’ own delivery; cooking at home',
          competitors: 'Rival 1 (the other dominant delivery app, already charging a ₹2 fee), restaurants’ own apps, smaller delivery apps',
          frequency: 'Several orders a month per active customer; weekend and dinner peaks',
          channelMix: 'In-app ordering, online and cash payment',
          constraints: 'Under pressure to stay profitable; do not want to dent order growth; fee must also apply to loyalty members'
        },
        34
      ),
      decision: {
        id: 'd1',
        question: 'Should we add a small flat platform fee to every order, including loyalty members?',
        type: 'price',
        variants: [
          { id: 'v0', label: 'No platform fee', description: 'Keep current customer fees.', isStatusQuo: true, priceChangePct: 0 },
          { id: 'v1', label: '₹2 flat fee per order', description: 'Add a flat ₹2 platform fee on every order regardless of basket size, for all users incl. loyalty members; raise gradually if demand holds.' },
          { id: 'v2', label: '₹5 flat fee per order', description: 'Add a flat ₹5 platform fee on every order.' }
        ]
      }
    },
    cutoffDate: '2023-08-01',
    actual: {
      variantId: 'v1',
      revenueIndex: 102,
      direction: 'flat',
      summary:
        'They piloted a ₹2 per-order fee in early August, extended it to all orders and later raised it (₹3 in some cities, up to ₹6 in key markets within FY24, higher later). Food delivery GOV grew 20% y/y in the quarter it launched, driven by order volume with flat order values; management said the fee had no meaningful impact on demand elasticity (company claim, no independent volume test). The annual report shows ₹83 crore of platform fee collected Aug 2023–Mar 2024; against FY24 food-delivery revenue of ₹6,361 crore (≈₹4,500 crore over those ~8 months), that is ~1.8% of revenue. Index approx 102 (fee revenue added, no visible volume loss); labelled flat under the ±2.5 rule. Approx, medium-low confidence.',
      sources: [
        { title: 'Inc42: Zomato pilots platform fee of INR 2 per order (Aug 2023)', url: 'https://inc42.com/buzz/zomato-takes-a-leaf-out-of-swiggys-playbook-pilots-platform-fee-of-inr-2-per-order' },
        { title: 'Inc42: Zomato Q2 FY24 highlights (GOV +20%, fee had no impact on demand elasticity)', url: 'https://inc42.com/buzz/zomato-q2-highlights-profit-streak-continues-all-verticals-deliver-growth' },
        { title: 'Outlook Business: Zomato collected ₹83 crore as platform fee till March (annual report)', url: 'https://www.outlookbusiness.com/corporate/zomato-collected-rs-83-crore-as-platform-fee-from-customers-till-march-says-report' },
        { title: 'Motilal Oswal: Zomato Q4 FY24 review (food delivery revenue FY24 ₹6,361 crore)', url: 'https://www.motilaloswal.com/learning-centre/2024/5/zomato-q4-review-of-financial-result' }
      ]
    }
  }
]
