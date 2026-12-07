import { HubConnectionBuilder, LogLevel, type HubConnection, type ISubscription } from '@microsoft/signalr'
import type { RunRequest, ScenarioSummary, TelemetryFrame } from '../contracts/generated'

export const HUB_PATH = '/hubs/simulation'

export async function fetchScenarios(): Promise<ScenarioSummary[]> {
  const r = await fetch('/api/scenarios')
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return (await r.json()) as ScenarioSummary[]
}

export interface RunHandlers {
  onFrame: (frame: TelemetryFrame) => void
  onComplete: () => void
  onError: (message: string) => void
}

/** Sunucudaki StreamRun akisini baslatir; donen fonksiyon kosuyu durdurur. */
export async function startRun(request: RunRequest, handlers: RunHandlers): Promise<() => Promise<void>> {
  const connection: HubConnection = new HubConnectionBuilder()
    .withUrl(HUB_PATH)
    .configureLogging(LogLevel.Warning)
    .build()
  await connection.start()

  const subscription: ISubscription<TelemetryFrame> = connection
    .stream<TelemetryFrame>('StreamRun', request)
    .subscribe({
      next: handlers.onFrame,
      complete: () => {
        handlers.onComplete()
        void connection.stop()
      },
      error: (err: unknown) => {
        handlers.onError(err instanceof Error ? err.message : String(err))
        void connection.stop()
      },
    })

  return async () => {
    subscription.dispose()
    await connection.stop()
  }
}
