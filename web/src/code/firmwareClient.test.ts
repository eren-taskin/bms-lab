import { describe, expect, it } from 'vitest'
import type { FirmwareBuildResult, FirmwareFile } from '../contracts/generated'
import { diagnosticsFor, groupFiles } from './firmwareClient'

const f = (path: string, readOnly = false): FirmwareFile => ({ path, readOnly, role: '' })

describe('code panel helpers @REQ-EMB-005', () => {
  it('groups files as core, target, sil', () => {
    const groups = groupFiles([f('sil/sil_main.c', true), f('core/bms_adc.c'), f('target/bms_target.c'), f('core/bms_app.c')])
    expect(groups.map(([g]) => g)).toEqual(['core', 'target', 'sil'])
    expect(groups[0][1].map((x) => x.path)).toEqual(['core/bms_adc.c', 'core/bms_app.c'])
  })

  it('filters diagnostics by file', () => {
    const result: FirmwareBuildResult = {
      ok: false,
      compiler: 'cc',
      output: '',
      diagnostics: [
        { file: 'core/bms_adc.c', line: 3, column: 1, severity: 'error', message: 'x' },
        { file: 'core/bms_app.c', line: 9, column: 2, severity: 'warning', message: 'y' },
      ],
    }
    expect(diagnosticsFor(result, 'core/bms_app.c')).toHaveLength(1)
    expect(diagnosticsFor(null, 'core/bms_app.c')).toEqual([])
  })
})
