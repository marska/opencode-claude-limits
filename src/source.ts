import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { fetchUsage } from "./api"
import { resolveAccessToken, type CredentialDeps } from "./credentials"
import type { FetchResult, TokenResult, UsageSnapshot, UsageState, UsageWindow, WindowId } from "./types"

/** Several OpenCode instances (tabs, herdr panes) share one cache file so they do not each hit the endpoint. */
export interface CacheFs {
  read(path: string): Promise<string | null>
  write(path: string, content: string): Promise<void>
}

export const nodeCacheFs: CacheFs = {
  read: (p) => readFile(p, "utf8").catch(() => null),
  async write(p, content) {
    const tmp = `${p}.${process.pid}.tmp`
    await writeFile(tmp, content, { mode: 0o600 })
    await rename(tmp, p)
  },
}

export function defaultCacheDir(env: Record<string, string | undefined>, home: string): string {
  const base = env.XDG_CACHE_HOME?.trim() || join(home, ".cache")
  return join(base, "opencode-claude-limits")
}

interface CacheFile {
  fetchedAt: number
  snapshot: { windows: Array<{ id: WindowId; label: string; utilization: number; resetsAt: string | null }> } | null
  /** Do not call the endpoint before this time (after a 429). */
  retryAt: number | null
}

function decode(content: string | null): CacheFile | null {
  if (content === null) return null
  try {
    const raw = JSON.parse(content) as Partial<CacheFile>
    if (typeof raw.fetchedAt !== "number") return null
    return { fetchedAt: raw.fetchedAt, snapshot: raw.snapshot ?? null, retryAt: typeof raw.retryAt === "number" ? raw.retryAt : null }
  } catch {
    return null
  }
}

function toSnapshot(file: CacheFile): UsageSnapshot | null {
  if (!Array.isArray(file.snapshot?.windows)) return null
  const windows: UsageWindow[] = file.snapshot.windows.map((w) => ({
    ...w,
    resetsAt: w.resetsAt === null ? null : new Date(w.resetsAt),
  }))
  return { windows }
}

function encode(snapshot: UsageSnapshot | null, fetchedAt: number, retryAt: number | null): string {
  const body: CacheFile = {
    fetchedAt,
    retryAt,
    snapshot: snapshot && { windows: snapshot.windows.map((w) => ({ ...w, resetsAt: w.resetsAt?.toISOString() ?? null })) },
  }
  return JSON.stringify(body)
}

const DEFAULT_BACKOFF_MS = 5 * 60_000

export interface SourceDeps {
  cacheDir: string
  fs: CacheFs
  now: () => number
  credentials: () => CredentialDeps
  /** Test seam. */
  fetchOnce?: (token: string) => Promise<FetchResult>
  resolveToken?: (deps: CredentialDeps) => Promise<TokenResult>
}

export interface UsageSource {
  /** Returns cached data when it is younger than `maxAgeMs`; otherwise asks the endpoint. Never throws. */
  get(maxAgeMs: number): Promise<UsageState>
}

export function createUsageSource(deps: SourceDeps): UsageSource {
  const file = join(deps.cacheDir, "usage.json")
  const fetchOnce = deps.fetchOnce ?? ((token: string) => fetchUsage(token))
  const resolveToken = deps.resolveToken ?? resolveAccessToken

  const persist = async (snapshot: UsageSnapshot | null, fetchedAt: number, retryAt: number | null) => {
    try {
      await mkdir(deps.cacheDir, { recursive: true, mode: 0o700 })
      await deps.fs.write(file, encode(snapshot, fetchedAt, retryAt))
    } catch {
      // A cache that cannot be written only costs extra requests.
    }
  }

  return {
    async get(maxAgeMs) {
      const now = deps.now()
      const cached = decode(await deps.fs.read(file))
      const snapshot = cached ? toSnapshot(cached) : null
      const fetchedAt = cached && snapshot ? new Date(cached.fetchedAt) : null
      const state = (error: UsageState["error"]): UsageState => ({ snapshot, fetchedAt, error })

      if (cached?.retryAt && cached.retryAt > now) {
        return state({ kind: "rate_limited", message: "Claude usage endpoint is rate limited", retryAt: new Date(cached.retryAt) })
      }
      if (cached && snapshot && now - cached.fetchedAt < maxAgeMs) return state(null)

      const token = await resolveToken(deps.credentials())
      if (!token.ok) return state({ kind: token.kind, message: token.message, retryAt: null })

      const result = await fetchOnce(token.token)
      if (result.ok) {
        await persist(result.snapshot, now, null)
        return { snapshot: result.snapshot, fetchedAt: new Date(now), error: null }
      }
      if (result.kind === "rate_limited") {
        const retryAt = now + (result.retryAfterMs ?? DEFAULT_BACKOFF_MS)
        await persist(snapshot, cached?.fetchedAt ?? now, retryAt)
        return state({ kind: "rate_limited", message: result.message, retryAt: new Date(retryAt) })
      }
      return state({ kind: result.kind, message: result.message, retryAt: null })
    },
  }
}
