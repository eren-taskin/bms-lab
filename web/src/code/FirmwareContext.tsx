import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FirmwareBuildResult, FirmwareRunLog } from '../contracts/generated'
import { buildFirmware, lastRun, saveFile } from './firmwareClient'
import { FirmwareCtx } from './firmwareStore'

export type CodePanelTab = 'code' | 'lesson' | 'console'
export type RightDrawerMode = 'none' | 'guided' | 'detail' | 'code'

export interface CodeJump {
  line: number
  column: number
  nonce: number
}

export interface FirmwareState {
  /** Kaydedilmemiş dosyalar: yol -> metin. */
  dirty: ReadonlyMap<string, string>
  setDirty: (path: string, text: string | null) => void
  saveAll: () => Promise<void>
  build: () => Promise<FirmwareBuildResult>
  lastBuild: FirmwareBuildResult | null
  runLog: FirmwareRunLog | null
  refreshRunLog: () => Promise<void>
  /** Tek birlesik sag cekmece: kapali ('none'), blok detayi ('detail') ya da kod/ders ('code'). */
  rightDrawer: RightDrawerMode
  setRightDrawer: (mode: RightDrawerMode) => void
  /** Haritada secili blok kimligi. */
  selectedBlockId: string
  selectBlock: (blockId: string, openDrawer?: boolean) => void
  /** Geriye uyumluluk: kod paneli acik mi. */
  codePanelOpen: boolean
  setCodePanelOpen: (open: boolean) => void
  activeTab: CodePanelTab
  setActiveTab: (tab: CodePanelTab) => void
  activeFile: string
  setActiveFile: (file: string) => void
  activeLessonId: string | null
  setActiveLessonId: (lessonId: string | null) => void
  jump: CodeJump | null
  setJump: (jump: CodeJump | null) => void
  openCodeFile: (file: string, line?: number, column?: number) => void
  openLesson: (lessonId: string) => void
}

/** Kod paneli, blok detayi ve diger gorunumler arasinda ortak firmware ve sag cekmece durumu. */
export function FirmwareProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirtyMap] = useState<ReadonlyMap<string, string>>(new Map())
  const [lastBuild, setLastBuild] = useState<FirmwareBuildResult | null>(null)
  const [runLog, setRunLog] = useState<FirmwareRunLog | null>(null)
  const [rightDrawer, setRightDrawer] = useState<RightDrawerMode>('none')
  const [selectedBlockId, setSelectedBlockId] = useState<string>('shunt')
  const [activeTab, setActiveTab] = useState<CodePanelTab>('code')
  const [activeFile, setActiveFile] = useState<string>('core/bms_adc.c')
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null)
  const [jump, setJump] = useState<CodeJump | null>(null)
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

  const selectBlock = useCallback((blockId: string, openDrawer = true) => {
    setSelectedBlockId(blockId)
    if (openDrawer) setRightDrawer('detail')
  }, [])

  const setCodePanelOpen = useCallback((open: boolean) => {
    setRightDrawer(open ? 'code' : 'none')
  }, [])

  const openCodeFile = useCallback((file: string, line?: number, column?: number) => {
    setRightDrawer('code')
    setActiveTab('code')
    setActiveFile(file)
    if (line) setJump({ line, column: column ?? 1, nonce: Date.now() })
  }, [])

  const openLesson = useCallback((lessonId: string) => {
    setRightDrawer('code')
    setActiveTab('lesson')
    setActiveLessonId(lessonId)
  }, [])

  const value = useMemo<FirmwareState>(
    () => ({
      dirty,
      setDirty,
      saveAll,
      build,
      lastBuild,
      runLog,
      refreshRunLog,
      rightDrawer,
      setRightDrawer,
      selectedBlockId,
      selectBlock,
      codePanelOpen: rightDrawer === 'code',
      setCodePanelOpen,
      activeTab,
      setActiveTab,
      activeFile,
      setActiveFile,
      activeLessonId,
      setActiveLessonId,
      jump,
      setJump,
      openCodeFile,
      openLesson,
    }),
    [
      dirty,
      setDirty,
      saveAll,
      build,
      lastBuild,
      runLog,
      refreshRunLog,
      rightDrawer,
      selectedBlockId,
      selectBlock,
      setCodePanelOpen,
      activeTab,
      activeFile,
      activeLessonId,
      jump,
      openCodeFile,
      openLesson,
    ],
  )
  return <FirmwareCtx.Provider value={value}>{children}</FirmwareCtx.Provider>
}
