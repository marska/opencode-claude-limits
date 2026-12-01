import { parseUsageResponse } from "./parse"
import type { Failure, FailureKind, FetchResult } from "./types"
import { VERSION } from "./version"

export const USAGE_URL = "https://api.anthropic.com/api/oauth/usage"
const DEFAULT_TIMEOUT_MS = 10_000
const MAX_RETRY_MS = 60 * 60_000

export interface FetchOptions {
  fetch?: typeof fetch
  timeoutMs?: number
}

const failure = (kind: FailureKind, message: string, retryAfterMs?: number): Failure =>
  retryAfterMs === undefined ? { ok: false, kind, message } : { ok: false, kind, message, retryAfterMs }

/** `undefined` when the header is absent or unusable, so the caller applies its own backoff. */
function retryAfterMs(header: string | null): number | undefined {
  const seconds = header === null ? NaN : Number(header.trim())
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, MAX_RETRY_MS) : undefined
}

/** Never throws. The timeout stays armed until the body has been read. */
export async function fetchUsage(token: string, opts: FetchOptions = {}): Promise<FetchResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  try {
    const res = await (opts.fetch ?? fetch)(USAGE_URL, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "anthropic-beta": "oauth-2025-04-20",
        Accept: "application/json",
        // Honest client name: this plugin does not pose as Claude Code.
        "User-Agent": `opencode-claude-limits/${VERSION}`,
      },
      signal: controller.signal,
    })
    if (res.status === 401 || res.status === 403) {
      return failure("unauthorized", `Claude rejected the token (HTTP ${res.status}) — run \`claude\` to sign in again`)
    }
    if (res.status === 429) {
      return failure("rate_limited", "Claude usage endpoint is rate limited (HTTP 429)", retryAfterMs(res.headers.get("retry-after")))
    }
    if (!res.ok) return failure("http", `Claude usage endpoint returned HTTP ${res.status}`)
    try {
      return { ok: true, snapshot: parseUsageResponse(JSON.parse(await res.text())) }
    } catch {
      return failure("parse", "Unexpected response from the Claude usage endpoint")
    }
  } catch (err) {
    return failure("network", err instanceof Error && err.name === "AbortError" ? "Network error: request timed out" : "Network error: request failed")
  } finally {
    clearTimeout(timer)
  }
}
