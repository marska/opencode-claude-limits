import { afterEach, beforeEach, expect, test } from "bun:test"
import { mkdtemp, rm, stat } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createUsageSource, nodeCacheFs, type SourceDeps } from "../src/source"
import type { FetchResult } from "../src/types"

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "ocl-"))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const ok: FetchResult = { ok: true, snapshot: { windows: [{ id: "five_hour", label: "5h", utilization: 42, resetsAt: new Date("2026-12-01T12:00:00Z") }] } }

function make(over: Partial<SourceDeps> & { now?: () => number }) {
  let calls = 0
  const deps: SourceDeps = {
    cacheDir: dir,
    fs: nodeCacheFs,
    now: () => 1_000_000,
    credentials: () => ({}) as never,
    resolveToken: async () => ({ ok: true, token: "tok", expiresAt: null }),
    fetchOnce: async () => {
      calls++
      return ok
    },
    ...over,
  }
  return { source: createUsageSource(deps), calls: () => calls }
}

test("fetches, caches and reuses fresh data across instances", async () => {
  const a = make({})
  const first = await a.source.get(60_000)
  expect(first.snapshot?.windows[0]?.utilization).toBe(42)
  expect(first.snapshot?.windows[0]?.resetsAt).toBeInstanceOf(Date)

  const b = make({ now: () => 1_000_000 + 30_000 })
  const second = await b.source.get(60_000)
  expect(second.snapshot?.windows[0]?.utilization).toBe(42)
  expect(b.calls()).toBe(0)

  const c = make({ now: () => 1_000_000 + 90_000 })
  await c.source.get(60_000)
  expect(c.calls()).toBe(1)
})

test("the cache file is private and never holds the token", async () => {
  await make({}).source.get(60_000)
  const file = join(dir, "usage.json")
  expect((await stat(file)).mode & 0o777).toBe(0o600)
  expect(await Bun.file(file).text()).not.toContain("tok")
})

test("a 429 is remembered, keeps the old numbers and blocks further calls until retryAt", async () => {
  await make({}).source.get(60_000)
  const limited = make({
    now: () => 1_000_000 + 120_000,
    fetchOnce: async () => ({ ok: false, kind: "rate_limited", message: "limited", retryAfterMs: 600_000 }),
  })
  const state = await limited.source.get(60_000)
  expect(state.snapshot?.windows[0]?.utilization).toBe(42)
  expect(state.error).toMatchObject({ kind: "rate_limited" })
  expect(state.error?.retryAt?.getTime()).toBe(1_000_000 + 120_000 + 600_000)

  const again = make({ now: () => 1_000_000 + 200_000 })
  const blocked = await again.source.get(0)
  expect(again.calls()).toBe(0)
  expect(blocked.error?.kind).toBe("rate_limited")
})

test("credential and network problems surface as errors, keeping any previous snapshot", async () => {
  const noToken = make({ resolveToken: async () => ({ ok: false, kind: "missing", message: "sign in" }) })
  expect((await noToken.source.get(0)).error).toMatchObject({ kind: "missing", message: "sign in" })

  await make({}).source.get(60_000)
  const down = make({ now: () => 2_000_000, fetchOnce: async () => ({ ok: false, kind: "network", message: "offline" }) })
  const state = await down.source.get(60_000)
  expect(state.snapshot).not.toBeNull()
  expect(state.error).toMatchObject({ kind: "network" })
})

test("a corrupt cache file is ignored", async () => {
  await Bun.write(join(dir, "usage.json"), "{not json")
  const { source, calls } = make({})
  expect((await source.get(60_000)).snapshot).not.toBeNull()
  expect(calls()).toBe(1)
})

test("a cache file with a malformed snapshot is refetched", async () => {
  await Bun.write(join(dir, "usage.json"), JSON.stringify({ fetchedAt: 1_000_000, snapshot: {} }))
  const { source, calls } = make({})
  expect((await source.get(60_000)).snapshot).not.toBeNull()
  expect(calls()).toBe(1)
})
