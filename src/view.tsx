import { For } from "solid-js"
import type { RGBA } from "@opentui/core"
import type { Plugin } from "@opencode/plugin/tui"
import type { Tone } from "./format"
import type { Row } from "./rows"

type Theme = Plugin.Context["theme"]

function toneColor(theme: Theme, tone: Tone): RGBA {
  switch (tone) {
    case "muted":
      return theme.text.muted
    case "success":
      return theme.text.feedback.success.base
    case "warning":
      return theme.text.feedback.warning.base
    case "error":
      return theme.text.feedback.error.base
    default:
      return theme.text.base
  }
}

function RowView(props: { theme: Theme; row: Row }) {
  const row = props.row
  if (row.kind === "text") return <text fg={toneColor(props.theme, row.tone)}>{row.text}</text>
  return (
    <text>
      <span style={{ fg: props.theme.text.muted }}>{row.label}</span>
      <span style={{ fg: toneColor(props.theme, row.tone) }}>{row.filled}</span>
      <span style={{ fg: props.theme.border.base }}>{row.empty}</span>
      <span style={{ fg: props.theme.text.base }}>{row.percent}</span>
      <span style={{ fg: props.theme.text.muted }}>{row.reset}</span>
    </text>
  )
}

export function LimitsView(props: { theme: Theme; rows: () => Row[] }) {
  return (
    <box flexDirection="column" paddingTop={1}>
      <text fg={props.theme.text.base}>
        <b>Claude limits</b>
      </text>
      <For each={props.rows()}>{(row) => <RowView theme={props.theme} row={row} />}</For>
    </box>
  )
}

/** Renders nothing; a keymap layer has to be owned by a mounted component. */
export function RefreshCommand(props: { keymap: Plugin.Context["keymap"]; id: string; run: () => Promise<void> }) {
  props.keymap.layer(() => ({
    mode: "global",
    commands: [
      {
        id: `${props.id}.refresh`,
        title: "Refresh Claude limits",
        group: "Claude limits",
        palette: true,
        slash: { name: "claude-limits" },
        run: props.run,
      },
    ],
  }))
  return null
}
