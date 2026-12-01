import { expect, test } from "bun:test"
import { fetchUsage, USAGE_URL } from "../src/api"
import pkg from "../package.json"
import { VERSION } from "../src/version"

const reply = (body: BodyInit | null, init?: ResponseInit) => (async () => new Response(body, init)) as unknown as typeof fetch

test("sends the bearer token with an honest user agent", async () => {
  let seen: { url: string; headers: Headers } | undefined
  const f = (async (url: string, init: RequestInit) => {
    seen = { url, headers: new Headers(init.headers) }
    return new Response(JSON.stringify({ five_hour: { utilization: 10 } }))
  }) as unknown as typeof fetch
  const res = await fetchUsage("secret", { fetch: f })
  expect(res).toMatchObject({ ok: true })
  expect(seen?.url).toBe(USAGE_URL)
  expect(seen?.headers.get("authorization")).toBe("Bearer secret")
  expect(seen?.headers.get("user-agent")).toBe(`opencode-claude-limits/${VERSION}`)
  expect(seen?.headers.get("user-agent")).not.toContain("claude-code")
})

test("maps statuses to failures without leaking the token", async () => {
  expect(await fetchUsage("secret", { fetch: reply("", { status: 401 }) })).toMatchObject({ ok: false, kind: "unauthorized" })
  expect(await fetchUsage("secret", { fetch: reply("", { status: 500 }) })).toMatchObject({ ok: false, kind: "http" })
  expect(await fetchUsage("secret", { fetch: reply("not json") })).toMatchObject({ ok: false, kind: "parse" })
  const net = await fetchUsage("secret", {
    fetch: (async () => {
      throw new Error("boom secret")
    }) as unknown as typeof fetch,
  })
  expect(net).toMatchObject({ ok: false, kind: "network" })
  expect(JSON.stringify(net)).not.toContain("secret")
})

test("reads Retry-After on 429 and caps it", async () => {
  expect(await fetchUsage("t", { fetch: reply("", { status: 429, headers: { "retry-after": "120" } }) })).toMatchObject({ kind: "rate_limited", retryAfterMs: 120_000 })
  expect(await fetchUsage("t", { fetch: reply("", { status: 429, headers: { "retry-after": "999999" } }) })).toMatchObject({ retryAfterMs: 3_600_000 })
  const noHeader = await fetchUsage("t", { fetch: reply("", { status: 429 }) })
  expect(noHeader).toMatchObject({ kind: "rate_limited" })
  expect("retryAfterMs" in noHeader).toBe(false)
})

test("VERSION matches package.json", () => {
  expect(VERSION).toBe(pkg.version)
})
