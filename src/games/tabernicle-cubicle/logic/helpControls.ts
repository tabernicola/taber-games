export const HELP_CONTROL_OPTIONS = [
  { id: "arrows", token: "[[arrows]]", label: "Flechas" },
  { id: "up", token: "[[up]]", label: "↑" },
  { id: "down", token: "[[down]]", label: "↓" },
  { id: "left", token: "[[left]]", label: "←" },
  { id: "right", token: "[[right]]", label: "→" },
  { id: "fire", token: "[[fire]]", label: "Disparo" },
  { id: "pivot", token: "[[pivot]]", label: "Pivote" },
] as const;

export type HelpControlId = (typeof HELP_CONTROL_OPTIONS)[number]["id"];

const TOKEN_TO_CONTROL = new Map<string, HelpControlId>(
  HELP_CONTROL_OPTIONS.map(({ id, token }) => [token, id]),
);

/** Returns text and control-icon segments from a help message. */
export function parseHelpText(
  text: string,
): Array<{ kind: "text"; value: string } | { kind: "control"; control: HelpControlId }> {
  const segments: Array<
    { kind: "text"; value: string } | { kind: "control"; control: HelpControlId }
  > = [];
  const pattern = /\[\[(?:arrows|up|down|left|right|fire|pivot)\]\]/g;
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) segments.push({ kind: "text", value: text.slice(lastIndex, index) });
    const control = TOKEN_TO_CONTROL.get(match[0]);
    if (control) segments.push({ kind: "control", control });
    lastIndex = index + match[0].length;
  }
  if (lastIndex < text.length) segments.push({ kind: "text", value: text.slice(lastIndex) });
  return segments;
}
