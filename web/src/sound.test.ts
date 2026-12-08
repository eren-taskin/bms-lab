import { describe, expect, it } from 'vitest'
import { setSoundEnabled, sfx } from './sound'

describe('sound', () => {
  it('toggles sound preference and safely no-ops without Web Audio in Node @REQ-UI-004', () => {
    setSoundEnabled(false)
    expect(() => sfx.click()).not.toThrow()
    expect(() => sfx.theme(true)).not.toThrow()
    setSoundEnabled(true)
    expect(() => sfx.click()).not.toThrow()
    expect(() => sfx.fault()).not.toThrow()
  })
})
