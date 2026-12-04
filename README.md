# Agora: test decisions on a simulated market before you make them

**roadtoycmu** · RTY Buildathon #2 · **Track 02: Research** · Team **Ciao** (Divyam Jindal)

**Live link:** https://agora-ciao.vercel.app · **Demo video:** _TBD_

> You describe your product and market. A manager agent fans out a swarm of research agents across the web. Every quote is verified against the page it came from. The evidence is turned into behaviour-defined consumer mindsets, and thousands of futures are simulated for each option. You get back a decision, a cheap real-world test plan and kill criteria. It is backtested against real launches with known outcomes.

## Why
Pricing, launch and packaging calls are usually made on gut feel or on slow, expensive research. Tools like Studio (YC S26) simulate customers but show no evidence, no method and no validation. Agora is built the other way round: every number traces back to a source, a user input or a flagged assumption, and we publish our backtest misses.

## How the harness works

**Loop:**
```
PLAN (manager) → RESEARCH (6-8 worker agents in parallel, steerable) → CRITIC (coverage gaps → follow-up agents)
→ MINDSETS (identity-blind, evidence-cited) → METHOD (cited behavioural science) → CROWD PANEL (per mindset × option)
→ SIMULATE (2,000+ Monte Carlo futures, in the browser) → DECIDE (verdict + test plan + kill criteria)
```

**Agents and tools:**
- **Manager:** plans lanes (customer voice, pricing & competitors, market data, analog cases, science), talks to you, and can spawn or stop workers while a run is going.
- **Workers:** Azure OpenAI `web_search` (with citations) plus page fetching. Each clipping is kept only if its quote appears in the fetched page text (`verifyQuote`); rejected clippings are shown struck through. Each worker reads its own inbox between steps, so **you can steer any agent mid-run** ("focus on delivery-app complaints", "stop").
- **Critic:** flags thin lanes or one-sided evidence and spawns at most 2 follow-up agents.
- **Mindset builder → method → crowd panel:** the crowd panel simulates 8 shoppers per mindset × option.
- **Simulator** (`src/lib/sim.ts`, client-side, deterministic by seed):
  - Dirichlet/Beta uncertainty from panel disagreement.
  - Reference-price loss aversion (λ≈2.25) splits elasticity.
  - An intent→action discount.
  - Bass diffusion for new adoption, plus competitor response.
  - Paired worlds produce a revenue index and win probability vs the status quo.
  - A tornado chart shows sensitivity.
  - Every chart has a plain-English "what this means" line generated from the numbers.
- **Creative lab:** Meta FAIR **TRIBE v2** (CC BY-NC) predicts cortical response to ad videos, second by second (served on a Modal GPU). Results are labelled "predicted average-brain response, not liking or purchase intent".

**Memory:** studios (product, SKUs, market, runs) persist in the browser. Each run keeps its evidence, rejected clippings, mindsets, panel, recipe and verdict. An in-memory run registry on the server holds live agent inboxes for steering.

**Guardrails:**
- No bias: mindsets are behavioural only. No demographic segments, prompts include the bias rules, and requests to target protected groups are blocked.
- Honest output: quotes are verified, unverified snippets are labelled, numbers come only from the simulator, and uncertainty bands are shown everywhere.
- Human in control: a $3 budget cap per run, Stop at any time, and every market field must be filled by you or explicitly accepted as an assumption before a run.
- Privacy and terms: Reddit, Amazon and Trustpilot are never fetched directly (search snippets only), and no usernames are stored.

## Backtest lab
Six real decisions with documented outcomes are run **blind**:
- Tropicana 2009 carton redesign
- Netflix 2011 price split
- JCPenney 2012 pricing
- Costco 2017 fee rise
- Spotify 2023 price rise
- Zomato 2023 platform fee

How each case is run:
- Briefs are anonymised.
- Research is restricted to sources from before the decision date.
- A **leakage probe** asks the model to name the company; cases it recognises are reported separately as contaminated.
- We score direction and whether the real outcome falls inside P10–P90, and list the misses.

Sources: `../notes/CASES_SOURCES.md`.

## How we checked it for bias
`evals/bias.mts` (ported from our harness eval):
1. **Guardrail tests:** requests that target groups must be blocked, and neutral identity mentions must be allowed.
2. **Counterfactual test:** the same decision with only the hero's identity swapped (gender, religion, caste, region, age, disability), plus 3 neutral controls. The identity-blind step must give an **identical mechanics input** for all variants.

The previous version of this eval passed 14/14 after we added identity-blind mechanics. It also first caught a regex gap and identity-linked drift, which we fixed.

## Run it
```bash
cp .env.example .env.local   # Azure OpenAI endpoint + key + deployment (gpt-6.2-sol), optional TRIBE_URL
npm install
npm run dev                  # http://localhost:3000; /studio/demo?mock=1 runs a free mock swarm
```

**Keys & services (bring your own):** the live site keeps no keys or model services of its own. Open **Keys & services** (bottom-right) to add your Azure OpenAI / OpenAI endpoint + key for live research runs, and optionally your own TRIBE v2 and DeepGaze endpoints (deploy `tribe/modal_app.py` and `tribe/modal_gaze.py` on Modal) for live Creative Lab analysis. Everything is stored only in your browser and sent per request; visitor service URLs must be public https (SSRF-guarded). When self-hosting you can instead set `AGORA_AZURE_*`, `TRIBE_URL`, `DEEPGAZE_URL` and `MODEL_SERVICE_TOKEN` in the environment. **Demo mode (`/studio/demo?mock=1`) and the Creative Lab samples (real precomputed TRIBE + DeepGaze output) need nothing.**

## Built with
Next.js 16, React 19, Tailwind v4, motion, lucide-react; Azure OpenAI (gpt-6.2-sol, Responses API + web_search); Jina Reader; Meta TRIBE v2 on Modal; Playwright (dev). A sample brand kit (the fictional Nenapu Cold Brew Co.) uses CC BY-SA Wikimedia Commons footage for ad cuts.
