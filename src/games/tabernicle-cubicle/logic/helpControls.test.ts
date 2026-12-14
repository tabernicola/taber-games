import { describe, expect, it } from "vitest";
import { HELP_CONTROL_OPTIONS, parseHelpText } from "./helpControls";

describe("help message control markers", () => {
  it("supports inserting a combined d-pad, individual arrows, fire, and pivot controls", () => {
    expect(HELP_CONTROL_OPTIONS.map((option) => option.id)).toEqual([
      "arrows",
      "up",
      "down",
      "left",
      "right",
      "fire",
      "pivot",
    ]);
  });

  it("parses supported control markers while preserving surrounding text", () => {
    expect(parseHelpText("Mueve [[arrows]] o usa [[up]] y [[fire]].")).toEqual([
      { kind: "text", value: "Mueve " },
      { kind: "control", control: "arrows" },
      { kind: "text", value: " o usa " },
      { kind: "control", control: "up" },
      { kind: "text", value: " y " },
      { kind: "control", control: "fire" },
      { kind: "text", value: "." },
    ]);
  });
});
