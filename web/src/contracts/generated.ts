// Bu dosya Bms.Contracts'tan uretilir; elle degistirme.
// Yeniden uretmek icin: dotnet run --project tools/Bms.ContractGen

export const SCHEMA_VERSION = '0.1.0'

export type DataSource = 'Sim' | 'Pil' | 'Meas' | 'Replay'
export const DataSourceValues = ['Sim', 'Pil', 'Meas', 'Replay'] as const

export type ParameterProvenance = 'Document' | 'DesignProposal' | 'TrainingAssumption' | 'Measured' | 'Fitted'
export const ParameterProvenanceValues = ['Document', 'DesignProposal', 'TrainingAssumption', 'Measured', 'Fitted'] as const

export type RunEndReason = 'Completed' | 'Stopped'
export const RunEndReasonValues = ['Completed', 'Stopped'] as const

export interface NoteRequest {
  text: string
}
export const NoteRequestFields = ['text'] as const

export interface ParameterValue {
  name: string
  value: number
  unit: string
  provenance: ParameterProvenance
  sourceRef: string
  note: string | null
}
export const ParameterValueFields = ['name', 'value', 'unit', 'provenance', 'sourceRef', 'note'] as const

export interface RunNote {
  id: number
  runId: string
  createdAt: string
  text: string
}
export const RunNoteFields = ['id', 'runId', 'createdAt', 'text'] as const

export interface RunRecord {
  id: string
  sessionId: string
  source: DataSource
  presetId: string
  scenarioName: string
  startedAt: string
  speed: number
  frameCount: number
  lastT_s: number
  endReason: RunEndReason
}
export const RunRecordFields = ['id', 'sessionId', 'source', 'presetId', 'scenarioName', 'startedAt', 'speed', 'frameCount', 'lastT_s', 'endReason'] as const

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
