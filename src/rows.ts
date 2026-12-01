import { bar, formatDuration, formatReset, toneFor, type Tone } from "./format"
import type { Options } from "./options"
import type { UsageState } from "./types"

export type Row =
  | { kind: "text"; text: string; tone: Tone }
  | { kind: "bar"; label: string; filled: string; empty: string; percent: string; reset: string; tone: Tone }

const BAR_WIDTH = 10

export function buildRows(state: UsageState, now: Date, options: Pick<Options, "models" | "refreshIntervalMs">): Row[] {
  const rows: Row[] = []
  const { snapshot, error } = state

  if (snapshot) {
    for (const w of snapshot.windows) {
      if (!options.models && (w.id === "seven_day_opus" || w.id === "seven_day_sonnet")) continue
      rows.push({
        kind: "bar",
        label: w.label.padEnd(7),
        ...bar(w.utilization, BAR_WIDTH),
        percent: ` ${String(Math.round(w.utilization)).padStart(3)}%`,
        reset: ` ${formatReset(w.resetsAt, now, w.id)}`,
        tone: toneFor(w.utilization),
      })
    }
    if (rows.length === 0) rows.push({ kind: "text", text: "No limits reported for this plan", tone: "muted" })
  } else if (!error) {
    rows.push({ kind: "text", text: "Loading…", tone: "muted" })
  }

  if (error) {
    const wait = error.retryAt ? ` — retry in ${formatDuration(error.retryAt.getTime() - now.getTime())}` : ""
    rows.push({ kind: "text", text: `${error.message}${wait}`, tone: error.kind === "rate_limited" ? "warning" : "error" })
  }
  return rows
}
