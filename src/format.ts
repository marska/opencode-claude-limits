import type { WindowId } from "./types"

export type Tone = "base" | "muted" | "success" | "warning" | "error"

/** `2h 14m`, `3d 4h`, `<1m`. */
export function formatDuration(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000)
  if (minutes < 1) return "<1m"
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes % 60}m`
  return `${minutes}m`
}

/** The 5-hour window shows a countdown; longer windows show the local weekday and time of the reset. */
export function formatReset(resetsAt: Date | null, now: Date, id: WindowId): string {
  if (!resetsAt) return ""
  const left = resetsAt.getTime() - now.getTime()
  if (left <= 0) return "resetting"
  if (id === "five_hour" || left < 24 * 3_600_000) return formatDuration(left)
  const day = resetsAt.toLocaleDateString(undefined, { weekday: "short" })
  const time = resetsAt.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })
  return `${day} ${time}`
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
