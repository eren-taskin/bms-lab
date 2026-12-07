import { describe, expect, it } from 'vitest'
import { pngFileName } from './exportPng'

describe('pngFileName @REQ-UI-001', () => {
  it('builds an ASCII file name from a Turkish chart title', () => {
    expect(pngFileName('kosu-surus-sarj-20261207-120000', 'Paket akımı (+ deşarj)')).toBe(
      'kosu-surus-sarj-20261207-120000-paket-akimi-desarj.png',
    )
  })
})
