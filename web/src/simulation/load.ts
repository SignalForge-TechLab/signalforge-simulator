import { validateComparison, type Comparison } from './comparison.ts'

export async function loadComparison(url: string, signal?: AbortSignal): Promise<Comparison> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`운전 결과 파일을 불러오지 못했습니다. (HTTP ${response.status})`)
  const value: unknown = await response.json()
  validateComparison(value)
  return value
}
