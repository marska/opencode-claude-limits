export type Tone = "base" | "muted" | "success" | "warning" | "error"

/** `4d 6h 21m`, `2h 14m`, `<1m`. */
export function formatDuration(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000)
  if (minutes < 1) return "<1m"
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  if (days > 0) return `${days}d ${hours}h ${minutes % 60}m`
  if (hours > 0) return `${hours}h ${minutes % 60}m`
  return `${minutes}m`
}

/** Countdown to the reset of a window. */
export function formatReset(resetsAt: Date | null, now: Date): string {
  if (!resetsAt) return ""
  const left = resetsAt.getTime() - now.getTime()
  return left <= 0 ? "resetting" : formatDuration(left)
}

/** Same thresholds as the Claude Code status line: orange from 50 %, red from 80 %. */
export function toneFor(percent: number): Tone {
  if (percent >= 80) return "error"
  if (percent >= 50) return "warning"
  return "success"
}

export function bar(percent: number, width: number): { filled: string; empty: string } {
  const cells = Math.round((Math.min(100, Math.max(0, percent)) / 100) * width)
  return { filled: "█".repeat(cells), empty: "░".repeat(width - cells) }
}
