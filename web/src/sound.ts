import { useSyncExternalStore } from 'react'

// Sayfanin sesleri (robot-kol-sanal-lab/src/lib/sound.ts ile ayni Web Audio motoru).
// Ses dosyasi yok: her ses tarayicinin Web Audio motorunda o an sentezlenir.
// Secim tarayicida saklanir (localStorage); ust cubuktaki hoparlor dugmesiyle acilip kapatilir.

const KEY = 'bms-lab-ses'

let enabled = (() => {
  if (typeof window === 'undefined') return true
  try {
    const v = window.localStorage.getItem(KEY)
    if (v === '0') return false
    if (v === '1') return true
  } catch {
    // gizli pencere vb.
  }
  return true
})()
const listeners = new Set<() => void>()

let ctx: AudioContext | null = null
let out: GainNode | null = null
let noiseBuffer: AudioBuffer | null = null

/** Ses motoru; ses kapaliysa ya da tarayici desteklemiyorsa null. Ilk kullanici tiklamasinda kurulur. */
function audio(): { c: AudioContext; out: GainNode } | null {
  if (!enabled || typeof window === 'undefined') return null
  if (!ctx || !out) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -16
    limiter.ratio.value = 4
    out = ctx.createGain()
    out.gain.value = 0.7
    out.connect(limiter)
    limiter.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return { c: ctx, out }
}

interface ToneOptions {
  type?: OscillatorType
  gain?: number
  attack?: number
  glideTo?: number
  delay?: number
  partials?: number[]
}

/** Tek bir nota: yumusak baslar, ustel olarak soner. */
function tone(freq: number, dur: number, o: ToneOptions = {}) {
  const a = audio()
  if (!a) return
  const { c } = a
  const t0 = c.currentTime + (o.delay ?? 0)
  const env = c.createGain()
  env.gain.setValueAtTime(0.0001, t0)
  env.gain.exponentialRampToValueAtTime(o.gain ?? 0.15, t0 + (o.attack ?? 0.006))
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  env.connect(a.out)
  ;(o.partials ?? [1]).forEach((mult, i) => {
    const osc = c.createOscillator()
    osc.type = o.type ?? 'sine'
    osc.frequency.setValueAtTime(freq * mult, t0)
    if (o.glideTo) osc.frequency.exponentialRampToValueAtTime(o.glideTo * mult, t0 + dur)
    const level = c.createGain()
    level.gain.value = i === 0 ? 1 : 0.4 / (i + 1)
    osc.connect(level)
    level.connect(env)
    osc.start(t0)
    osc.stop(t0 + dur + 0.05)
  })
}

interface NoiseOptions {
  freq: number
  q?: number
  gain?: number
  delay?: number
  filter?: BiquadFilterType
  sweepTo?: number
  attack?: number
}

/** Suzulmus gurultu: tik, tak, role sesi. */
function noise(dur: number, o: NoiseOptions) {
  const a = audio()
  if (!a) return
  const { c } = a
  if (!noiseBuffer) {
    noiseBuffer = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = noiseBuffer.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const t0 = c.currentTime + (o.delay ?? 0)
  const src = c.createBufferSource()
  src.buffer = noiseBuffer
  const f = c.createBiquadFilter()
  f.type = o.filter ?? 'bandpass'
  f.frequency.setValueAtTime(o.freq, t0)
  if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, t0 + dur)
  f.Q.value = o.q ?? 1
  const env = c.createGain()
  env.gain.setValueAtTime(0.0001, t0)
  env.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t0 + (o.attack ?? 0.003))
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  src.connect(f)
  f.connect(env)
  env.connect(a.out)
  src.start(t0, Math.random() * 0.4)
  src.stop(t0 + dur + 0.05)
}

const BELL = [1, 2.0, 3.01, 4.2]

/** Butun sesler. Ses kapaliyken hicbiri bir sey calmaz. */
export const sfx = {
  /** Dugmeye / bloga basma: Apple tarzi kisa, yumusak tik. */
  click() {
    tone(1500, 0.035, { gain: 0.05, glideTo: 1100 })
    noise(0.02, { freq: 4500, q: 0.8, gain: 0.04, filter: 'highpass' })
  },
  /** Gunduz/gece gecisi: gunduze yukselen, geceye alcalan iki yumusak nota. */
  theme(dark: boolean) {
    const [a, b] = dark ? [784, 523] : [523, 784]
    tone(a, 0.25, { gain: 0.07, partials: [1, 2] })
    tone(b, 0.35, { gain: 0.07, partials: [1, 2], delay: 0.08 })
  },
  /** Ses acildi. */
  enabled() {
    tone(660, 0.18, { gain: 0.08 })
    tone(990, 0.3, { gain: 0.08, delay: 0.09 })
  },
  /** Kosu basladi: yukselen uc nota. */
  start() {
    ;[523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.35, { gain: 0.1, partials: [1, 2], delay: i * 0.08 }))
  },
  /** Kosu tamamlandi: yumusak can akoru. */
  finished() {
    ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.9, { gain: 0.06, partials: BELL, delay: i * 0.09 }))
  },
  /** Koruma acmasi / hata: kisa iki vuruslu uyari. */
  fault() {
    tone(220, 0.2, { type: 'triangle', gain: 0.14 })
    tone(174.6, 0.3, { type: 'triangle', gain: 0.14, delay: 0.18 })
  },
}

export function setSoundEnabled(on: boolean) {
  if (on === enabled) return
  enabled = on
  try {
    window.localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    // yalniz bu oturumda
  }
  if (on) sfx.enabled()
  listeners.forEach((l) => l())
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function useSoundEnabled(): boolean {
  return useSyncExternalStore(subscribe, () => enabled, () => true)
}
