import { createContext, useContext } from 'react'
import type { FirmwareState } from './FirmwareContext'

export const FirmwareCtx = createContext<FirmwareState | null>(null)

/** Kod paneli ile koşu sayfasının paylaştığı firmware durumu. */
export function useFirmware(): FirmwareState {
  const v = useContext(FirmwareCtx)
  if (!v) throw new Error('FirmwareProvider eksik')
  return v
}
