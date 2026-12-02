import { expect, test } from "bun:test"
import { bar, formatDuration, formatReset, toneFor } from "../src/format"

test("formatDuration", () => {
  expect(formatDuration(10_000)).toBe("<1m")
  expect(formatDuration(5 * 60_000)).toBe("5m")
  expect(formatDuration(134 * 60_000)).toBe("2h 14m")
  expect(formatDuration((3 * 24 + 4) * 3_600_000)).toBe("3d 4h 0m")
  expect(formatDuration(-5)).toBe("<1m")
})

test("toneFor switches colour at 50 % and 80 %", () => {
  expect([0, 49.9, 50, 79.9, 80, 100].map(toneFor)).toEqual(["success", "success", "warning", "warning", "error", "error"])
})

test("bar fills proportionally and clamps", () => {
  expect(bar(42, 10)).toEqual({ filled: "████", empty: "░░░░░░" })
  expect(bar(-5, 10).filled).toBe("")
  expect(bar(250, 10).empty).toBe("")
})

test("formatReset counts down every window", () => {
  const now = new Date("2026-12-01T10:00:00Z")
  expect(formatReset(new Date("2026-12-01T12:14:00Z"), now)).toBe("2h 14m")
  expect(formatReset(new Date("2026-12-05T16:21:00Z"), now)).toBe("4d 6h 21m")
  expect(formatReset(new Date("2026-12-01T09:00:00Z"), now)).toBe("resetting")
  expect(formatReset(null, now)).toBe("")
})
