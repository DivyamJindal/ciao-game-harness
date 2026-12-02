// Layout for the Market spread map: one soft blob per mindset (area ∝ share) packed into the canvas, filled with a
// jittered hex grid of dots, plus each dot's fixed adoption rank and fate rank. Pure and deterministic; no DOM.
// Positions are illustrative only, not geography.
const LABEL = 34 // px reserved above each blob for its label
/** Names are ellipsized past a cap so one long mindset name cannot starve the packing. */
export const labelText = (name: string, w: number) => { const cap = w < 640 ? 18 : 28; return name.length > cap ? name.slice(0, cap - 1).trimEnd() + '…' : name }
/** Estimated half-width of a blob's label (12px semibold name over a 10px mono count line). Narrow maps drop the share from the count line. */
const labelHW = (name: string, w: number) => Math.max(labelText(name, w).length * 3.5 + 12, w < 640 ? 44 : 82)

export type Blob = { cx: number; cy: number; R: number; a: number; b: number; c: number }
export type Region = { n: number; nB: number; order: Uint32Array; fate: Uint32Array }
export type Layout = { w: number; h: number; r: number; blobs: Blob[]; x: Float32Array; y: Float32Array; region: Uint8Array; pos: Uint32Array; parent: Int32Array; hash: Float32Array; regions: Region[] }

function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
}
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
export const edge = (b: Blob, th: number) => b.R * (1 + 0.07 * Math.sin(2 * th + b.a) + 0.045 * Math.sin(3 * th + b.b) + 0.025 * Math.sin(5 * th + b.c))

/** Pack one circle per mindset (area ∝ share) into the box, as large as fits. Deterministic relaxation. */
export function pack(shares: number[], names: string[], w: number, h: number) {
  const n = shares.length
  const rad = shares.map(s => Math.sqrt(Math.max(s, 0.004)))
  const order = shares.map((_, i) => i).sort((p, q) => shares[q] - shares[p])
  const WOB = 1.12, GAP = 10
  const hw = shares.map((_, i) => labelHW(names[i] ?? '', w))
  const attempt = (S: number, labels: boolean) => {
    const R = rad.map(x => x * S), px = new Float64Array(n), py = new Float64Array(n)
    for (const Ri of R) if (Ri * WOB * 2 + 12 > w || Ri * WOB * 2 + LABEL + 6 > h) return null
    order.forEach((i, k) => {
      px[i] = w / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (w / (n + 1))
      py[i] = h / 2 + (k % 4 < 2 ? 1 : -1) * h * 0.12
    })
    let worst = 0
    for (let it = 0; it < 500; it++) {
      worst = 0
      const g = 1 - it / 500
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        let dx = px[j] - px[i], dy = py[j] - py[i]
        if (!dx && !dy) { dx = 0.5; dy = 0.3 }
        const d = Math.hypot(dx, dy), need = (R[i] + R[j]) * WOB + GAP
        if (d < need) {
          const push = (need - d) / 2
          px[i] -= (dx / d) * push; py[i] -= (dy / d) * push; px[j] += (dx / d) * push; py[j] += (dy / d) * push
          worst = Math.max(worst, need - d)
        }
      }
      // keep every other blob clear of this blob's label box (sits just above it)
      if (labels) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if (i === j) continue
        const ly = py[i] - R[i] * 1.08 - LABEL / 2
        const qx = clamp(px[j], px[i] - hw[i], px[i] + hw[i]), qy = clamp(py[j], ly - LABEL / 2, ly + LABEL / 2)
        const dx = px[j] - qx; let dy = py[j] - qy
        if (!dx && !dy) dy = -1
        const d = Math.hypot(dx, dy), need = R[j] * WOB + 4
        if (d < need) {
          const push = (need - d) / 2
          px[i] -= (dx / d) * push; py[i] -= (dy / d) * push; px[j] += (dx / d) * push; py[j] += (dy / d) * push
          worst = Math.max(worst, need - d)
        }
      }
      for (let i = 0; i < n; i++) {
        px[i] += (w / 2 - px[i]) * 0.004 * g; py[i] += (h / 2 + LABEL / 2 - py[i]) * 0.02 * g
        const mx = Math.max(R[i] * WOB + 6, Math.min(hw[i] + 4, w / 2))
        px[i] = clamp(px[i], mx, w - mx)
        py[i] = clamp(py[i], R[i] * WOB + LABEL, h - R[i] * WOB - 6)
      }
    }
    return worst < 1.5 ? { px, py, R } : null
  }
  // Feasibility is not monotone in scale (one unlucky relaxation can fail), so scan down instead of bisecting.
  // If the labels cannot all be kept clear (many mindsets in a narrow box), let them overlap rather than shrink to nothing.
  for (const labels of [true, false]) {
    const floor = labels ? Math.sqrt((0.2 * w * h) / Math.PI) : 12 // with labels kept clear, blobs must still cover 20% of the box
    for (let S = Math.min(w, h); S > floor; S *= 0.95) {
      const res = attempt(S, labels)
      if (res) return res
    }
  }
  return null
}

export function buildLayout(shares: number[], baseFrac: number[], names: string[], w: number, h: number): Layout | null {
  const p = pack(shares, names, w, h)
  if (!p) return null
  const r0 = rng(11)
  const blobs: Blob[] = shares.map((_, i) => ({ cx: p.px[i], cy: p.py[i], R: p.R[i], a: r0() * 6.28, b: r0() * 6.28, c: r0() * 6.28 }))
  const area = blobs.reduce((s, b) => s + Math.PI * b.R * b.R, 0)
  const d = Math.sqrt(area / (clamp(Math.round(area / 55), 3000, 3900) * 0.866))
  const xs: number[] = [], ys: number[] = [], rs: number[] = []
  const rj = rng(5)
  for (let row = 0, y = d / 2; y < h; y += d * 0.866, row++) {
    for (let x = (row % 2 ? d : d / 2); x < w; x += d) {
      const jx = x + (rj() - 0.5) * d * 0.3, jy = y + (rj() - 0.5) * d * 0.3
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i], dx = jx - b.cx, dy = jy - b.cy
        if (Math.hypot(dx, dy) < edge(b, Math.atan2(dy, dx)) - d * 0.55) { xs.push(jx); ys.push(jy); rs.push(i); break }
      }
    }
  }
  const N = xs.length
  const L: Layout = {
    w, h, r: Math.max(1.3, d * 0.31), blobs, x: Float32Array.from(xs), y: Float32Array.from(ys), region: Uint8Array.from(rs),
    pos: new Uint32Array(N), parent: new Int32Array(N).fill(-1), hash: new Float32Array(N), regions: []
  }
  const rh = rng(3)
  for (let i = 0; i < N; i++) L.hash[i] = rh()
  blobs.forEach((_, m) => {
    const r = rng(101 + m * 17)
    const idx: number[] = []
    for (let i = 0; i < N; i++) if (rs[i] === m) idx.push(i)
    const n = idx.length
    // today's buyers sit in a few patches around "early adopter" seeds; adoption spreads outward from them
    const seeds = Array.from({ length: clamp(Math.round(n / 140), 2, 6) }, () => idx[Math.floor(r() * n)] ?? 0)
    const score = new Map<number, number>()
    for (const i of idx) {
      let best = Infinity
      for (const s of seeds) best = Math.min(best, Math.hypot(xs[i] - xs[s], ys[i] - ys[s]))
      score.set(i, best * (0.7 + 0.6 * r()))
    }
    const order = Uint32Array.from(idx.sort((p, q) => score.get(p)! - score.get(q)!))
    const nB = Math.min(n, Math.round(n * baseFrac[m]))
    order.forEach((i, k) => { L.pos[i] = k })
    const u = new Map<number, number>()
    for (let k = 0; k < nB; k++) u.set(order[k], r())
    const fate = Uint32Array.from(Array.from(order.subarray(0, nB)).sort((p, q) => u.get(p)! - u.get(q)!))
    // word-of-mouth parent: nearest dot that buys earlier
    for (let k = nB; k < n; k++) {
      const i = order[k]
      let best = Infinity, bi = -1
      for (let j = 0; j < k; j++) {
        const o = order[j], dd = (xs[i] - xs[o]) ** 2 + (ys[i] - ys[o]) ** 2
        if (dd < best) { best = dd; bi = o }
      }
      L.parent[i] = bi
    }
    L.regions.push({ n, nB, order, fate })
  })
  return L
}
