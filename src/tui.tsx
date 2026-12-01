import { homedir } from "node:os"
import { createSignal } from "solid-js"
import type { Plugin } from "@opencode/plugin/tui"
import { defaultCredentialDeps } from "./credentials"
import { formatDuration } from "./format"
import { parseOptions } from "./options"
import { buildRows } from "./rows"
import { createUsageSource, defaultCacheDir, nodeCacheFs } from "./source"
import type { UsageState } from "./types"
import { LimitsView, RefreshCommand } from "./view"

const ID = "opencode-claude-limits"
/** Redraw the reset countdowns without asking the endpoint. */
const TICK_MS = 30_000
/** After a finished turn the numbers have likely moved; refresh unless the data is younger than this. */
const POST_TURN_MAX_AGE_MS = 60_000

// A plain object rather than `Plugin.define()` (an identity function): an installed package then needs no runtime
// import of `@opencode/plugin`, which the host does not provide to packages under node_modules.
const plugin = {
  id: ID,
  setup(context) {
    const options = parseOptions(context.options)
    const source = createUsageSource({
      cacheDir: defaultCacheDir(process.env, homedir()),
      fs: nodeCacheFs,
      now: Date.now,
      credentials: () => defaultCredentialDeps(options.credentialsPath),
    })

    const [state, setState] = createSignal<UsageState>({ snapshot: null, fetchedAt: null, error: null })
    const [now, setNow] = createSignal(new Date())
    let stopped = false
    let inFlight: Promise<void> | null = null

    const refresh = (maxAgeMs: number): Promise<void> => {
      inFlight ??= source
        .get(maxAgeMs)
        .then((next) => {
          if (!stopped) setState(next)
        })
        .finally(() => {
          inFlight = null
        })
      return inFlight
    }

    const forceRefresh = async () => {
      await refresh(0)
      const { error } = state()
      if (error?.kind === "rate_limited") {
        const wait = error.retryAt ? ` — retry in ${formatDuration(error.retryAt.getTime() - Date.now())}` : ""
        context.ui.toast.show({ message: `Anthropic rate limited the request${wait}`, variant: "warning" })
      } else if (error) context.ui.toast.show({ message: error.message, variant: "error" })
      else context.ui.toast.show({ message: "Claude limits refreshed", variant: "success" })
    }

    const poll = setInterval(() => void refresh(options.refreshIntervalMs), options.refreshIntervalMs)
    const ticker = setInterval(() => setNow(new Date()), TICK_MS)
    const stopEvents = context.data.on("session.execution.succeeded", () => void refresh(POST_TURN_MAX_AGE_MS))

    const rows = () => buildRows(state(), now(), options)
    const removeSidebar = context.ui.slot({
      append: "sidebar.content",
      render: () => <LimitsView theme={context.theme} rows={rows} />,
    })
    const removeCommands = context.ui.slot({
      append: "app",
      render: () => <RefreshCommand keymap={context.keymap} id={ID} run={forceRefresh} />,
    })

    void refresh(options.refreshIntervalMs)
    return () => {
      stopped = true
      removeSidebar()
      removeCommands()
      stopEvents()
      clearInterval(poll)
      clearInterval(ticker)
    }
  },
} satisfies Plugin.Definition

export default plugin
