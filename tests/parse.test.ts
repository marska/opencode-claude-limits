import { expect, test } from "bun:test"
import { parseUsageResponse } from "../src/parse"

test("parses the known windows and ignores the rest", () => {
  const snap = parseUsageResponse({
    five_hour: { utilization: 42.4, resets_at: "2026-10-02T19:50:00.184659+00:00" },
    seven_day: { utilization: 6, resets_at: null },
    seven_day_opus: null,
    seven_day_sonnet: { utilization: 130 },
    extra_usage: { is_enabled: false },
    iguana_necktie: { utilization: 1 },
  })
  expect(snap.windows.map((w) => [w.id, w.label, w.utilization])).toEqual([
    ["five_hour", "5h", 42.4],
    ["seven_day", "Week", 6],
    ["seven_day_sonnet", "Sonnet", 100],
  ])
  expect(snap.windows[0]?.resetsAt?.toISOString()).toBe("2026-10-02T19:50:00.184Z")
  expect(snap.windows[1]?.resetsAt).toBeNull()
})

test("skips windows without a numeric utilization", () => {
  expect(parseUsageResponse({ five_hour: { utilization: "x" }, seven_day: {} }).windows).toEqual([])
})

test("rejects a non-object body", () => {
  expect(() => parseUsageResponse([])).toThrow()
  expect(() => parseUsageResponse(null)).toThrow()
})
