'use client'
import { useRef, useState } from 'react'
import { motion, useScroll, useTransform } from 'motion/react'

/** Image that hides itself if the file isn't there (art is generated separately). */
export function Art({ src, className = '', style }: { src: string; className?: string; style?: React.CSSProperties }) {
  const [ok, setOk] = useState(true)
  // eslint-disable-next-line @next/next/no-img-element
  return ok ? <img src={src} alt="" aria-hidden className={className} style={style} onError={() => setOk(false)} /> : null
}

const G = '#3fd9a8', G2 = '#93ebcd', DIM = 'rgba(200,230,240,.16)'

function Swarm() {
  const lanes = [40, 80, 120, 160, 200]
  return (
    <svg viewBox="0 0 420 240" className="w-full">
      <line x1="20" x2="400" y1="20" y2="20" stroke={G} strokeWidth="1.5" />
      {lanes.map((y, i) => (
        <g key={y}>
          <motion.path d={`M${40 + i * 22} 20 C ${60 + i * 22} 20, ${40 + i * 22} ${y}, ${70 + i * 22} ${y} L 400 ${y}`} fill="none" stroke={DIM} strokeWidth="1.2"
            initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 0.9, delay: i * 0.12, ease: [0.2, 0, 0, 1] }} />
          {[0, 1, 2, 3, 4].map((k) => (
            <motion.circle key={k} cx={110 + i * 22 + k * 52} cy={y} r={k % 2 ? 2.5 : 3.5} fill={k % 3 === 2 ? G : 'transparent'} stroke={G2} strokeWidth="1"
              initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.6 + i * 0.12 + k * 0.08 }} />
          ))}
        </g>
      ))}
    </svg>
  )
}
function Society() {
  const n = [[90, 60], [220, 40], [330, 90], [140, 170], [280, 190], [210, 115]]
  const e = [[0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [0, 3], [1, 2], [3, 4]]
  return (
    <svg viewBox="0 0 420 240" className="w-full">
      {e.map(([a, b], i) => (
        <motion.line key={i} x1={n[a][0]} y1={n[a][1]} x2={n[b][0]} y2={n[b][1]} stroke={DIM} strokeWidth="1.2" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 0.6, delay: i * 0.06 }} />
      ))}
      {n.map(([x, y], i) => (
        <motion.g key={i} initial={{ opacity: 0, scale: 0.6 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: 0.3 + i * 0.07 }} style={{ transformOrigin: `${x}px ${y}px` }}>
          <circle cx={x} cy={y} r={i === 5 ? 16 : 9 + (i % 3) * 4} fill="rgba(63,217,168,.08)" stroke={i === 5 ? G : G2} strokeWidth="1.2" />
        </motion.g>
      ))}
    </svg>
  )
}
function Multiverse() {
  const paths = Array.from({ length: 18 }, (_, i) => {
    let y = 120, d = 'M20 120'
    for (let x = 40; x <= 400; x += 20) { y += Math.sin(i * 7.3 + x * 0.05) * 7 + (i - 9) * 0.35; d += ` L${x} ${y.toFixed(1)}` }
    return d
  })
  return (
    <svg viewBox="0 0 420 240" className="w-full">
      {paths.map((d, i) => (
        <motion.path key={i} d={d} fill="none" stroke={i === 11 ? G : DIM} strokeWidth={i === 11 ? 2 : 1} initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.2, delay: i * 0.03, ease: [0.2, 0, 0, 1] }} />
      ))}
      <text x="22" y="230" fontSize="10" fill="rgba(200,230,240,.5)" className="font-mono">W01 ··· W12 · 2,000 worlds · one path highlighted</text>
    </svg>
  )
}
function Brain() {
  const curve = (k: number) => Array.from({ length: 30 }, (_, i) => `${i ? 'L' : 'M'}${20 + i * 13} ${(120 + Math.sin(i * 0.5 + k) * (20 + k * 6) * Math.sin(i * 0.17)).toFixed(1)}`).join(' ')
  return (
    <svg viewBox="0 0 420 240" className="w-full">
      {[0, 1, 2].map((k) => <motion.path key={k} d={curve(k)} fill="none" stroke={k === 0 ? G : DIM} strokeWidth={k === 0 ? 1.6 : 1.1} initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1, delay: k * 0.2 }} />)}
      {Array.from({ length: 30 }, (_, i) => <rect key={i} x={20 + i * 13} y={205} width={11} height={12} rx={1.5} fill={G} opacity={Number((0.08 + Math.abs(Math.sin(i * 0.4)) * 0.6).toFixed(2))} />)}
    </svg>
  )
}
function Backtest() {
  return (
    <svg viewBox="0 0 420 240" className="w-full">
      {[0, 1, 2, 3].map((i) => (
        <motion.g key={i} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }}>
          <rect x={20 + i * 100} y={50} width={86} height={130} rx={6} fill="rgba(255,255,255,.03)" stroke={DIM} />
          <line x1={32 + i * 100} x2={92 + i * 100} y1={74} y2={74} stroke={DIM} />
          <line x1={32 + i * 100} x2={78 + i * 100} y1={86} y2={86} stroke={DIM} />
          <text x={32 + i * 100} y={160} fontSize={18} className="font-mono" fill={i === 2 ? '#e5788a' : G}>{i === 2 ? '✕' : '✓'}</text>
        </motion.g>
      ))}
    </svg>
  )
}

const STEPS = [
  { k: '01', t: 'A research swarm, not a chatbot', d: 'A manager fans out agents across customer voice, pricing, market data, analog cases and science. Every quote is checked against the page it came from; the rest are struck out.', V: Swarm, art: '/art/illo-swarm.png' },
  { k: '02', t: 'A society of buyers', d: 'Evidence becomes mindsets with shares, habits, reference prices and loss aversion, each one citing the clippings it came from.', V: Society, art: '/art/illo-society.png' },
  { k: '03', t: '2,000 futures per option', d: 'A Monte Carlo multiverse runs every option week by week. You see the spread, not a single guess, and the one path that is most typical.', V: Multiverse, art: '/art/illo-multiverse.png' },
  { k: '04', t: 'A brain lab for creative', d: 'Compare two cuts of an ad second by second: predicted response to visuals, faces, language and sound.', V: Brain, art: '/art/illo-brain.png' },
  { k: '05', t: 'Backtested, misses included', d: 'Real past decisions, anonymised, with research cut off before the date. Leaks are reported, not hidden.', V: Backtest, art: '/art/illo-evidence.png' }
]

export function Story() {
  return (
    <section className="relative mt-24">
      {/* luminous spine connecting the sections */}
      <svg aria-hidden className="pointer-events-none absolute left-[22px] top-0 h-full w-4" preserveAspectRatio="none" viewBox="0 0 4 100">
        <line x1="2" x2="2" y1="0" y2="100" stroke="url(#spine)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <defs><linearGradient id="spine" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={G} stopOpacity="0" /><stop offset=".15" stopColor={G} stopOpacity=".6" /><stop offset="1" stopColor={G} stopOpacity="0" /></linearGradient></defs>
      </svg>
      {STEPS.map(({ k, t, d, V, art }, i) => (
        <div key={k} className="relative grid min-h-[60vh] grid-cols-1 items-center gap-10 py-14 pl-14 lg:grid-cols-2">
          <span className="absolute left-[18px] top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border border-accent bg-[oklch(0.215_0.024_230)]" />
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-15%' }} transition={{ duration: 0.4, ease: [0.2, 0, 0, 1] }} className={i % 2 ? 'lg:order-2' : ''}>
            <div className="font-mono text-[11px] text-accent">{k}</div>
            <h3 className="mt-2 text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] text-zinc-100">{t}</h3>
            <p className="mt-3 max-w-md text-[14px] leading-relaxed text-zinc-400">{d}</p>
          </motion.div>
          <div className="relative rounded-xl border border-white/[0.07] bg-[oklch(0.255_0.024_230)] p-5">
            <Art src={art} className="pointer-events-none absolute -right-6 -top-10 w-40 opacity-90 drop-shadow-2xl" />
            <V />
          </div>
        </div>
      ))}
    </section>
  )
}

/** Hero parallax stack: generated layers drift at different speeds on scroll. */
export function ParallaxStack() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const y1 = useTransform(scrollYProgress, [0, 1], [0, -60])
  const y2 = useTransform(scrollYProgress, [0, 1], [0, -140])
  const y3 = useTransform(scrollYProgress, [0, 1], [0, -220])
  return (
    <div ref={ref} className="relative aspect-square w-full max-w-[460px]">
      <motion.div style={{ y: y1 }} className="absolute inset-0"><Art src="/art/layer-glow.png" className="h-full w-full object-contain" /></motion.div>
      <motion.div style={{ y: y1 }} className="absolute inset-x-0 bottom-0"><Art src="/art/layer-city.png" className="w-full object-contain opacity-80" /></motion.div>
      <motion.div style={{ y: y2 }} className="absolute inset-[12%]"><Art src="/art/layer-bottle.png" className="h-full w-full object-contain drop-shadow-2xl" /></motion.div>
      <motion.div style={{ y: y3 }} className="absolute inset-0"><Art src="/art/layer-beans.png" className="h-full w-full object-contain" /></motion.div>
    </div>
  )
}
