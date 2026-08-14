export const PALETTE = [
  '#4f8cff',
  '#34d399',
  '#fbbf24',
  '#f87171',
  '#c084fc',
  '#22d3ee',
  '#fb923c',
  '#f472b6',
  '#a3e635',
  '#60a5fa',
]

export function hashId(id: number): number {
  return ((id * 2654435761) >>> 0) % PALETTE.length
}
