// Bu dosya Bms.Contracts'tan uretilir; elle degistirme.
// Yeniden uretmek icin: dotnet run --project tools/Bms.ContractGen

export const SCHEMA_VERSION = '0.4.0'

export type ControllerKind = 'Reference' | 'Firmware'
export const ControllerKindValues = ['Reference', 'Firmware'] as const

export type DataSource = 'Sim' | 'Pil' | 'Sil' | 'Meas' | 'Replay'
export const DataSourceValues = ['Sim', 'Pil', 'Sil', 'Meas', 'Replay'] as const

export type FirmwareState = 'Init' | 'Ready' | 'Fault'
export const FirmwareStateValues = ['Init', 'Ready', 'Fault'] as const

export type ParameterProvenance = 'Document' | 'DesignProposal' | 'TrainingAssumption' | 'Measured' | 'Fitted'
export const ParameterProvenanceValues = ['Document', 'DesignProposal', 'TrainingAssumption', 'Measured', 'Fitted'] as const

export type ProtectionFault = 'None' | 'CellOv' | 'CellUv' | 'ChargeOc' | 'ChargeOt' | 'ChargeUt' | 'DischargeOt'
export const ProtectionFaultValues = ['None', 'CellOv', 'CellUv', 'ChargeOc', 'ChargeOt', 'ChargeUt', 'DischargeOt'] as const

export type RunEndReason = 'Completed' | 'Stopped'
export const RunEndReasonValues = ['Completed', 'Stopped'] as const

export type ScheduleMarkKind = 'Release' | 'DeadlineMiss' | 'BlockPublished' | 'BlockTaken' | 'BlockOverwritten'
export const ScheduleMarkKindValues = ['Release', 'DeadlineMiss', 'BlockPublished', 'BlockTaken', 'BlockOverwritten'] as const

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

export interface BuildDiagnostic {
  file: string
  line: number
  column: number
  severity: string
  message: string
}
export const BuildDiagnosticFields = ['file', 'line', 'column', 'severity', 'message'] as const

export interface FirmwareBuildResult {
  ok: boolean
  compiler: string
  diagnostics: BuildDiagnostic[]
  output: string
}
export const FirmwareBuildResultFields = ['ok', 'compiler', 'diagnostics', 'output'] as const

export interface FirmwareFile {
  path: string
  readOnly: boolean
  role: string
}
export const FirmwareFileFields = ['path', 'readOnly', 'role'] as const

export interface FirmwareFileContent {
  path: string
  text: string
}
export const FirmwareFileContentFields = ['path', 'text'] as const

export interface FirmwareRunLog {
  console: string[]
  tasks: FirmwareTask[]
  error: string | null
}
export const FirmwareRunLogFields = ['console', 'tasks', 'error'] as const

export interface FirmwareTask {
  name: string
  period_ms: number
  priority: number
}
export const FirmwareTaskFields = ['name', 'period_ms', 'priority'] as const

export interface FirmwareValues {
  state: FirmwareState
  blockSeq: number
  currentMin_A: number
  currentMax_A: number
  currentRippleRms_A: number
  soc: number
}
export const FirmwareValuesFields = ['state', 'blockSeq', 'currentMin_A', 'currentMax_A', 'currentRippleRms_A', 'soc'] as const

export interface Lesson {
  id: string
  title: string
  files: string[]
  markdown: string
}
export const LessonFields = ['id', 'title', 'files', 'markdown'] as const

export interface LessonSummary {
  id: string
  title: string
  files: string[]
}
export const LessonSummaryFields = ['id', 'title', 'files'] as const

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

export interface ModuleLayout {
  index: number
  name: string
  seriesCount: number
  parallelCount: number
  firstSeriesGroup: number
  firstCellIndex: number
  cellCount: number
  slaveAfeFinalized: boolean
}
export const ModuleLayoutFields = ['index', 'name', 'seriesCount', 'parallelCount', 'firstSeriesGroup', 'firstCellIndex', 'cellCount', 'slaveAfeFinalized'] as const

export interface NoteRequest {
  text: string
}
export const NoteRequestFields = ['text'] as const

export interface NtcPlacement {
  id: string
  label: string
  moduleIndex: number
  localRow: number
  parallelCol: number
}
export const NtcPlacementFields = ['id', 'label', 'moduleIndex', 'localRow', 'parallelCol'] as const

export interface PackLayout {
  totalCells: number
  seriesCount: number
  parallelCount: number
  minNtcPerModule: number
  chargeTempMin_C: number
  chargeTempMax_C: number
  dischargeTempMax_C: number
  modules: ModuleLayout[]
  defaultNtcPlacements: NtcPlacement[]
  edgeOnlyNtcPlacements: NtcPlacement[]
  thermalAssumptions: PackThermalAssumptions
}
export const PackLayoutFields = ['totalCells', 'seriesCount', 'parallelCount', 'minNtcPerModule', 'chargeTempMin_C', 'chargeTempMax_C', 'dischargeTempMax_C', 'modules', 'defaultNtcPlacements', 'edgeOnlyNtcPlacements', 'thermalAssumptions'] as const

export interface PackThermalAssumptions {
  cellThermalCap_JperK: number
  cellToCellConductance_WperK: number
  ambientBaseConductance_WperK: number
  ambientEdgeConductance_WperK: number
  cellThermalExtraResistance_Ohm: number
  ntcTimeConstant_s: number
  sourceNote: string
}
export const PackThermalAssumptionsFields = ['cellThermalCap_JperK', 'cellToCellConductance_WperK', 'ambientBaseConductance_WperK', 'ambientEdgeConductance_WperK', 'cellThermalExtraResistance_Ohm', 'ntcTimeConstant_s', 'sourceNote'] as const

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
  controller: ControllerKind
  sil: SilOptions | null
  ntcPlacements: NtcPlacement[] | null
}
export const RunRequestFields = ['presetId', 'speed', 'settings', 'controller', 'sil', 'ntcPlacements'] as const

export interface ScenarioSummary {
  id: string
  name: string
  description: string
  duration_s: number
  dt_s: number
  framePeriod_s: number
}
export const ScenarioSummaryFields = ['id', 'name', 'description', 'duration_s', 'dt_s', 'framePeriod_s'] as const

export interface ScheduleMark {
  name: string
  t_us: number
  kind: ScheduleMarkKind
}
export const ScheduleMarkFields = ['name', 't_us', 'kind'] as const

export interface ScheduleSegment {
  name: string
  start_us: number
  end_us: number
}
export const ScheduleSegmentFields = ['name', 'start_us', 'end_us'] as const

export interface SilOptions {
  rippleAmp_A: number
  rippleHz: number
  vdda_V: number
  noiseLsb: number
  seed: number
}
export const SilOptionsFields = ['rippleAmp_A', 'rippleHz', 'vdda_V', 'noiseLsb', 'seed'] as const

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
  firmware: FirmwareValues | null
  thermal: ThermalValues | null
}
export const TelemetryFrameFields = ['schemaVersion', 'sessionId', 'source', 'seq', 't_s', 'packVoltage_V', 'packCurrent_A', 'packSoc', 'groupVoltages_V', 'measured', 'protection', 'firmware', 'thermal'] as const

export interface ThermalValues {
  trueMax_C: number
  trueMin_C: number
  hottestCellIndex: number
  ntcMax_C: number
  ntcMin_C: number
  maxDelta_C: number
  ntcTemperatures_C: number[]
  cellTemperatures_C: number[]
}
export const ThermalValuesFields = ['trueMax_C', 'trueMin_C', 'hottestCellIndex', 'ntcMax_C', 'ntcMin_C', 'maxDelta_C', 'ntcTemperatures_C', 'cellTemperatures_C'] as const

export interface TimingDefaults {
  request: TimingRequest
  taskSource: string
  wcetMeasured: boolean
  note: string
}
export const TimingDefaultsFields = ['request', 'taskSource', 'wcetMeasured', 'note'] as const

export interface TimingIsr {
  name: string
  period_us: number
  wcet_us: number
  publishesBlock: boolean
}
export const TimingIsrFields = ['name', 'period_us', 'wcet_us', 'publishesBlock'] as const

export interface TimingIsrResult {
  name: string
  period_us: number
  wcet_us: number
  response_us: number | null
  schedulable: boolean
  simMaxResponse_us: number
}
export const TimingIsrResultFields = ['name', 'period_us', 'wcet_us', 'response_us', 'schedulable', 'simMaxResponse_us'] as const

export interface TimingRequest {
  tasks: TimingTask[]
  isrs: TimingIsr[]
  criticalSection_us: number
  blockConsumer: string
  simDuration_s: number
  windowStart_ms: number
  windowLength_ms: number
}
export const TimingRequestFields = ['tasks', 'isrs', 'criticalSection_us', 'blockConsumer', 'simDuration_s', 'windowStart_ms', 'windowLength_ms'] as const

export interface TimingResult {
  utilization: number
  utilizationTarget: number
  liuLaylandBound: number
  tasks: TimingTaskResult[]
  isrs: TimingIsrResult[]
  segments: ScheduleSegment[]
  marks: ScheduleMark[]
  simDuration_s: number
  blocksPublished: number
  blocksOverwritten: number
  firstOverwrite_ms: number | null
  overwriteInterval_s: number | null
}
export const TimingResultFields = ['utilization', 'utilizationTarget', 'liuLaylandBound', 'tasks', 'isrs', 'segments', 'marks', 'simDuration_s', 'blocksPublished', 'blocksOverwritten', 'firstOverwrite_ms', 'overwriteInterval_s'] as const

export interface TimingTask {
  name: string
  period_ms: number
  priority: number
  wcet_us: number
  lockHold_us: number
}
export const TimingTaskFields = ['name', 'period_ms', 'priority', 'wcet_us', 'lockHold_us'] as const

export interface TimingTaskResult {
  name: string
  priority: number
  period_ms: number
  wcet_us: number
  blocking_us: number
  response_us: number | null
  schedulable: boolean
  simMaxResponse_us: number
  simJobs: number
  simDeadlineMisses: number
}
export const TimingTaskResultFields = ['name', 'priority', 'period_ms', 'wcet_us', 'blocking_us', 'response_us', 'schedulable', 'simMaxResponse_us', 'simJobs', 'simDeadlineMisses'] as const

export interface VoltagePoint {
  label: string
  pack_V: number
  adc_V: number
  saturated: boolean
}
export const VoltagePointFields = ['label', 'pack_V', 'adc_V', 'saturated'] as const
