// Backtest scoring: compare a blind simulation of an anonymised case with what really happened.
import type { BacktestCase, BacktestScore, SimOutput } from './types'

/** Same rule the case library uses: flat when |index − 100| < 2.5. */
export const direction = (index: number): 'up' | 'down' | 'flat' => (Math.abs(index - 100) < 2.5 ? 'flat' : index > 100 ? 'up' : 'down')

/** Text the leakage probe sees: exactly what the research agents see. */
export function briefText(c: BacktestCase): string {
  const { product, market, decision } = c.brief
  return [
    `${product.name} — ${product.category}. ${product.description}. Prices: ${product.prices}. Channels: ${product.channels}.`,
    `Market: ${market.geography.value}; buyers: ${market.targetBuyer.value}; competitors: ${market.competitors.value}.`,
    `Decision: ${decision.question}`,
    ...decision.variants.map((v) => `- ${v.label}: ${v.description}`)
  ].join('\n')
}

export function score(c: BacktestCase, sim: SimOutput, leak: { leaked: boolean; guess?: string }): BacktestScore {
  const v = sim.variants.find((x) => x.variantId === c.actual.variantId)
  const band = v?.revenueIndex ?? { p10: 100, p50: 100, p90: 100 }
  const predictedDirection = direction(band.p50)
  return {
    caseId: c.id,
    leaked: leak.leaked,
    leakGuess: leak.guess,
    predictedDirection,
    directionCorrect: predictedDirection === c.actual.direction,
    withinBand: c.actual.revenueIndex >= band.p10 && c.actual.revenueIndex <= band.p90,
    predicted: band,
    actualIndex: c.actual.revenueIndex
  }
}

/** Headline numbers for the scorecard; contaminated (leaked) cases are reported separately. */
export function summary(scores: BacktestScore[]): { clean: number; direction: number; band: number; leaked: number; mae: number } {
  const clean = scores.filter((s) => !s.leaked)
  const n = clean.length || 1
  return {
    clean: clean.length,
    direction: clean.filter((s) => s.directionCorrect).length / n,
    band: clean.filter((s) => s.withinBand).length / n,
    leaked: scores.length - clean.length,
    mae: clean.reduce((a, s) => a + Math.abs(s.predicted.p50 - s.actualIndex), 0) / n
  }
}
