// Bu dosya Bms.Contracts'tan uretilir; elle degistirme.
// Yeniden uretmek icin: dotnet run --project tools/Bms.ContractGen

export const SCHEMA_VERSION = '0.2.0'

export type DataSource = 'Sim' | 'Pil' | 'Meas' | 'Replay'
export const DataSourceValues = ['Sim', 'Pil', 'Meas', 'Replay'] as const

export type ParameterProvenance = 'Document' | 'DesignProposal' | 'TrainingAssumption' | 'Measured' | 'Fitted'
export const ParameterProvenanceValues = ['Document', 'DesignProposal', 'TrainingAssumption', 'Measured', 'Fitted'] as const

export type ProtectionFault = 'None' | 'CellOv' | 'CellUv' | 'ChargeOc'
export const ProtectionFaultValues = ['None', 'CellOv', 'CellUv', 'ChargeOc'] as const

export type RunEndReason = 'Completed' | 'Stopped'
export const RunEndReasonValues = ['Completed', 'Stopped'] as const

export interface BmsSettings {
  dividerBottom_Ohm: number
  cellOvTrip_V: number
  cellUvTrip_V: number
  chargeOcTrip_A: number
  measurementPeriod_s: number
  protectionPeriod_s: number
  protectionEnabled: boolean
}
export const BmsSettingsFields = ['dividerBottom_Ohm', 'cellOvTrip_V', 'cellUvTrip_V', 'chargeOcTrip_A', 'measurementPeriod_s', 'protectionPeriod_s', 'protectionEnabled'] as const

export interface MeasuredValues {
  sampledAt_s: number
  packVoltage_V: number
  voltageCode: number
  voltageSaturated: boolean
  packCurrent_A: number
  currentCode: number
  currentSaturated: boolean
}
export const MeasuredValuesFields = ['sampledAt_s', 'packVoltage_V', 'voltageCode', 'voltageSaturated', 'packCurrent_A', 'currentCode', 'currentSaturated'] as const

export interface MeasurementChainSummary {
  dividerRatio: number
  isoAmpInputMax_V: number
  packFullScale_V: number
  adcLsb_V: number
  packLsb_V: number
  cellLsb_V: number
  cellAccuracyTarget_V: number
  currentOffset_V: number
  currentSensitivity_VperA: number
  currentLsb_A: number
  currentRange_A: number
  currentAccuracyTarget_A: number
  voltageTable: VoltagePoint[]
}
export const MeasurementChainSummaryFields = ['dividerRatio', 'isoAmpInputMax_V', 'packFullScale_V', 'adcLsb_V', 'packLsb_V', 'cellLsb_V', 'cellAccuracyTarget_V', 'currentOffset_V', 'currentSensitivity_VperA', 'currentLsb_A', 'currentRange_A', 'currentAccuracyTarget_A', 'voltageTable'] as const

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

export interface ProtectionStatus {
  enabled: boolean
  contactorClosed: boolean
  fault: ProtectionFault
  conditionAt_s: number | null
  tripAt_s: number | null
}
export const ProtectionStatusFields = ['enabled', 'contactorClosed', 'fault', 'conditionAt_s', 'tripAt_s'] as const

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
  settings: BmsSettings | null
}
export const RunRequestFields = ['presetId', 'speed', 'settings'] as const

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
  measured: MeasuredValues | null
  protection: ProtectionStatus | null
}
export const TelemetryFrameFields = ['schemaVersion', 'sessionId', 'source', 'seq', 't_s', 'packVoltage_V', 'packCurrent_A', 'packSoc', 'groupVoltages_V', 'measured', 'protection'] as const

export interface VoltagePoint {
  label: string
  pack_V: number
  adc_V: number
  saturated: boolean
}
export const VoltagePointFields = ['label', 'pack_V', 'adc_V', 'saturated'] as const
