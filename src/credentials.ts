import { execFile } from "node:child_process"
import { readFile as fsReadFile } from "node:fs/promises"
import { homedir } from "node:os"
import { join } from "node:path"
import type { TokenResult } from "./types"

export interface CredentialDeps {
  env: Record<string, string | undefined>
  homeDir: string
  readFile: (path: string) => Promise<string>
  now: Date
  /** Overrides the default `~/.claude/.credentials.json`. */
  credentialsPath?: string
  platform?: NodeJS.Platform
  readKeychain?: () => Promise<string | null>
}

const MISSING = "Claude Code credentials not found — run `claude` and sign in"
const INVALID = "Claude Code credentials are unreadable — run `claude` and sign in again"
const EXPIRED = "Claude Code token expired — run `claude` once to renew it"

function readMacKeychain(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile("security", ["find-generic-password", "-s", "Claude Code-credentials", "-w"], { timeout: 5000 }, (err, out) =>
      resolve(err ? null : out),
    )
  })
}

export function defaultCredentialDeps(credentialsPath?: string): CredentialDeps {
  return {
    env: process.env,
    homeDir: homedir(),
    readFile: (p) => fsReadFile(p, "utf8"),
    now: new Date(),
    ...(credentialsPath ? { credentialsPath } : {}),
    platform: process.platform,
    readKeychain: readMacKeychain,
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)

function interpret(content: string, now: Date): TokenResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    return { ok: false, kind: "invalid", message: INVALID }
  }
  const oauth = isObject(parsed) ? parsed.claudeAiOauth : undefined
  if (!isObject(oauth) || typeof oauth.accessToken !== "string" || oauth.accessToken.trim() === "") {
    return { ok: false, kind: "invalid", message: INVALID }
  }
  const expiresAt = typeof oauth.expiresAt === "number" && Number.isFinite(oauth.expiresAt) ? new Date(oauth.expiresAt) : null
  if (expiresAt && expiresAt.getTime() <= now.getTime()) return { ok: false, kind: "expired", message: EXPIRED }
  return { ok: true, token: oauth.accessToken, expiresAt }
}

function candidatePath(deps: CredentialDeps): string {
  if (deps.credentialsPath) return deps.credentialsPath
  const dir = deps.env.CLAUDE_CONFIG_DIR?.trim()
  return join(dir ? dir : join(deps.homeDir, ".claude"), ".credentials.json")
}

/**
 * Finds the access token Claude Code already stored on this machine. It only reads: the token is never refreshed
 * (that would rotate the refresh token under Claude Code), written, logged, or sent anywhere but the usage endpoint.
 */
export async function resolveAccessToken(deps: CredentialDeps): Promise<TokenResult> {
  const file = await deps.readFile(candidatePath(deps)).catch(() => null)
  if (file !== null) return interpret(file, deps.now)

  if (deps.platform === "darwin" && deps.readKeychain) {
    const stored = await deps.readKeychain().catch(() => null)
    if (stored) return interpret(stored, deps.now)
  }
  return { ok: false, kind: "missing", message: MISSING }
}
