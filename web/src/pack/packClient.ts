import type { PackLayout } from '../contracts/generated'

export async function fetchPackLayout(): Promise<PackLayout> {
  const r = await fetch('/api/pack/layout')
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return (await r.json()) as PackLayout
}
