import type { TelemetryFrame } from '../contracts/generated'

/**
 * Canli akistaki cerceveleri biriktirir ve kayip/sira hatalarini sayar.
 * Ayni oturum icinde seq ardisik gelmelidir (gereksinim UI-003).
 */
export interface FrameBuffer {
  frames: TelemetryFrame[]
  gaps: number
  sessionId: string | null
}

export const emptyBuffer = (): FrameBuffer => ({ frames: [], gaps: 0, sessionId: null })

export function appendFrame(buffer: FrameBuffer, frame: TelemetryFrame): FrameBuffer {
  if (buffer.sessionId !== null && buffer.sessionId !== frame.sessionId) {
    throw new Error('Farkli oturumun cercevesi ayni tampona eklenemez.')
  }
  const last = buffer.frames.at(-1)
  const gap = last !== undefined && frame.seq !== last.seq + 1 ? 1 : 0
  return {
    frames: [...buffer.frames, frame],
    gaps: buffer.gaps + gap,
    sessionId: frame.sessionId,
  }
}

export interface Point {
  t: number
  v: number
}

export function series(frames: readonly TelemetryFrame[], pick: (f: TelemetryFrame) => number): Point[] {
  return frames.map((f) => ({ t: f.t_s, v: pick(f) }))
}
