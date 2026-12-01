import { expect, test } from "bun:test"
import { buildRows } from "../src/rows"
import { parseOptions } from "../src/options"
import type { UsageState } from "../src/types"

const NOW = new Date("2026-12-01T10:00:00Z")
const opts = { models: true, refreshIntervalMs: 300_000 }
const snapshot = {
  windows: [
    { id: "five_hour" as const, label: "5h", utilization: 85, resetsAt: new Date("2026-12-01T12:14:00Z") },
    { id: "seven_day_opus" as const, label: "Opus", utilization: 20, resetsAt: null },
  ],
}

test("shows loading before the first result", () => {
  expect(buildRows({ snapshot: null, fetchedAt: null, error: null }, NOW, opts)).toEqual([{ kind: "text", text: "Loading…", tone: "muted" }])
})

test("renders a coloured bar per window and can hide model windows", () => {
  const state: UsageState = { snapshot, fetchedAt: NOW, error: null }
  const rows = buildRows(state, NOW, opts)
  expect(rows[0]).toMatchObject({ kind: "bar", percent: "  85%", reset: " 2h 14m", tone: "error" })
  expect(rows).toHaveLength(2)
  expect(buildRows(state, NOW, { ...opts, models: false })).toHaveLength(1)
})

test("keeps the stale numbers and adds the error with a retry hint", () => {
  const retryAt = new Date(NOW.getTime() + 5 * 60_000)
  const rows = buildRows({ snapshot, fetchedAt: NOW, error: { kind: "rate_limited", message: "limited", retryAt } }, NOW, opts)
  expect(rows).toHaveLength(3)
  expect(rows[2]).toEqual({ kind: "text", text: "limited — retry in 5m", tone: "warning" })
})

test("error without data shows only the error", () => {
  expect(buildRows({ snapshot: null, fetchedAt: null, error: { kind: "missing", message: "sign in", retryAt: null } }, NOW, opts)).toEqual([
    { kind: "text", text: "sign in", tone: "error" },
  ])
})

test("parseOptions is lenient and enforces a floor on the interval", () => {
  expect(parseOptions(undefined)).toEqual({ refreshIntervalMs: 300_000, models: true, credentialsPath: undefined })
  expect(parseOptions({ refreshIntervalSeconds: 5, models: false, credentialsPath: " /x " })).toEqual({ refreshIntervalMs: 60_000, models: false, credentialsPath: "/x" })
  expect(parseOptions({ refreshIntervalSeconds: "no", credentialsPath: 3 })).toEqual({ refreshIntervalMs: 300_000, models: true, credentialsPath: undefined })
})
