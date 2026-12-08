import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FirmwareBuildResult, FirmwareRunLog } from '../contracts/generated'
import { buildFirmware, lastRun, saveFile } from './firmwareClient'
import { FirmwareCtx } from './firmwareStore'

export interface FirmwareState {
  /** Kaydedilmemiş dosyalar: yol -> metin. */
  dirty: ReadonlyMap<string, string>
  setDirty: (path: string, text: string | null) => void
  saveAll: () => Promise<void>
  build: () => Promise<FirmwareBuildResult>
  lastBuild: FirmwareBuildResult | null
  runLog: FirmwareRunLog | null
  refreshRunLog: () => Promise<void>
}

/** Kod paneli ile koşu sayfası arasında ortak firmware durumu: kaydedilmemiş dosyalar, son derleme, son SIL konsolu. */
export function FirmwareProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirtyMap] = useState<ReadonlyMap<string, string>>(new Map())
  const [lastBuild, setLastBuild] = useState<FirmwareBuildResult | null>(null)
  const [runLog, setRunLog] = useState<FirmwareRunLog | null>(null)
  const dirtyRef = useRef(dirty)
  useLayoutEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])

  const setDirty = useCallback((path: string, text: string | null) => {
    setDirtyMap((m) => {
      const next = new Map(m)
      if (text === null) next.delete(path)
      else next.set(path, text)
      return next
    })
  }, [])

  const saveAll = useCallback(async () => {
    for (const [path, text] of dirtyRef.current) {
      await saveFile(path, text)
      setDirty(path, null)
    }
  }, [setDirty])

  const build = useCallback(async () => {
    await saveAll()
    const result = await buildFirmware()
    setLastBuild(result)
    return result
  }, [saveAll])

  const refreshRunLog = useCallback(async () => {
    setRunLog(await lastRun())
  }, [])

  const value = useMemo<FirmwareState>(
    () => ({ dirty, setDirty, saveAll, build, lastBuild, runLog, refreshRunLog }),
    [dirty, setDirty, saveAll, build, lastBuild, runLog, refreshRunLog],
  )
  return <FirmwareCtx.Provider value={value}>{children}</FirmwareCtx.Provider>
}
