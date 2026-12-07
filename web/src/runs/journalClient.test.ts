import { describe, expect, it } from 'vitest'
import type { RunRecord } from '../contracts/generated'
import fixture from '../contracts/fixtures/runRecord.json'
import { runFileBase } from './journalClient'

describe('runFileBase @REQ-UI-001', () => {
  it('matches the server file name prefix (UTC)', () => {
    expect(runFileBase(fixture as RunRecord)).toBe('kosu-ornek-20261207-120000')
  })

  it('reads the RunRecord fixture with the generated field names @REQ-DATA-004', () => {
    const run = fixture as RunRecord
    expect(run.endReason).toBe('Completed')
    expect(run.source).toBe('Sim')
  })
})
