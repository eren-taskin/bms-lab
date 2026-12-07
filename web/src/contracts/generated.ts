// Bu dosya Bms.Contracts'tan uretilir; elle degistirme.
// Yeniden uretmek icin: dotnet run --project tools/Bms.ContractGen

export const SCHEMA_VERSION = '0.1.0'

export type DataSource = 'Sim' | 'Pil' | 'Meas' | 'Replay'
export const DataSourceValues = ['Sim', 'Pil', 'Meas', 'Replay'] as const

export type ParameterProvenance = 'Document' | 'DesignProposal' | 'TrainingAssumption' | 'Measured' | 'Fitted'
export const ParameterProvenanceValues = ['Document', 'DesignProposal', 'TrainingAssumption', 'Measured', 'Fitted'] as const

export interface ParameterValue {
  name: string
  value: number
  unit: string
  provenance: ParameterProvenance
  sourceRef: string
  note: string | null
}
export const ParameterValueFields = ['name', 'value', 'unit', 'provenance', 'sourceRef', 'note'] as const

export interface RunRequest {
  presetId: string
  speed: number
}
export const RunRequestFields = ['presetId', 'speed'] as const

export interface ScenarioSummary {
  id: string
  name: string
  description: string
  duration_s: number
  dt_s: number
  framePeriod_s: number
}
export const ScenarioSummaryFields = ['id', 'name', 'description', 'duration_s', 'dt_s', 'framePeriod_s'] as const

export interface TelemetryFrame {
  schemaVersion: string
  sessionId: string
  source: DataSource
  seq: number
  t_s: number
  packVoltage_V: number
  packCurrent_A: number
  packSoc: number
  groupVoltages_V: number[]
}
export const TelemetryFrameFields = ['schemaVersion', 'sessionId', 'source', 'seq', 't_s', 'packVoltage_V', 'packCurrent_A', 'packSoc', 'groupVoltages_V'] as const
