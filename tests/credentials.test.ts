import { expect, test } from "bun:test"
import { resolveAccessToken, type CredentialDeps } from "../src/credentials"

const NOW = new Date("2026-12-01T10:00:00Z")
const creds = (extra: object = {}) => JSON.stringify({ claudeAiOauth: { accessToken: "tok", expiresAt: NOW.getTime() + 60_000, ...extra } })

function deps(files: Record<string, string>, over: Partial<CredentialDeps> = {}): CredentialDeps {
  return {
    env: {},
    homeDir: "/home/u",
    now: NOW,
    readFile: async (p) => {
      const f = files[p]
      if (f === undefined) throw new Error("ENOENT")
      return f
    },
    ...over,
  }
}

test("reads ~/.claude/.credentials.json", async () => {
  expect(await resolveAccessToken(deps({ "/home/u/.claude/.credentials.json": creds() }))).toMatchObject({ ok: true, token: "tok" })
})

test("honours CLAUDE_CONFIG_DIR and an explicit path", async () => {
  expect(await resolveAccessToken(deps({ "/cfg/.credentials.json": creds() }, { env: { CLAUDE_CONFIG_DIR: "/cfg" } }))).toMatchObject({ ok: true })
  expect(await resolveAccessToken(deps({ "/x/c.json": creds() }, { credentialsPath: "/x/c.json" }))).toMatchObject({ ok: true })
})

test("reports missing, malformed and expired credentials", async () => {
  expect(await resolveAccessToken(deps({}))).toMatchObject({ ok: false, kind: "missing" })
  expect(await resolveAccessToken(deps({ "/home/u/.claude/.credentials.json": "{" }))).toMatchObject({ ok: false, kind: "invalid" })
  expect(await resolveAccessToken(deps({ "/home/u/.claude/.credentials.json": JSON.stringify({}) }))).toMatchObject({ ok: false, kind: "invalid" })
  expect(await resolveAccessToken(deps({ "/home/u/.claude/.credentials.json": creds({ expiresAt: NOW.getTime() - 1 }) }))).toMatchObject({
    ok: false,
    kind: "expired",
  })
})

test("falls back to the macOS keychain only on darwin", async () => {
  const keychain = async () => creds()
  expect(await resolveAccessToken(deps({}, { platform: "darwin", readKeychain: keychain }))).toMatchObject({ ok: true, token: "tok" })
  expect(await resolveAccessToken(deps({}, { platform: "linux", readKeychain: keychain }))).toMatchObject({ ok: false, kind: "missing" })
})
