import { describe, expect, it } from "vitest";
import {
  normalizeDisplayName,
  safeReturnPath,
  validateDisplayName,
  validatePasswordChange,
} from "./accountRules";

describe("account display name", () => {
  it("trims the name used for new rankings", () => {
    expect(normalizeDisplayName("  Taber  ")).toBe("Taber");
  });

  it("rejects an empty name", () => {
    expect(validateDisplayName("   ")).toBe("required");
  });

  it("rejects names longer than 24 characters", () => {
    expect(validateDisplayName("a".repeat(25))).toBe("tooLong");
    expect(validateDisplayName("a".repeat(24))).toBeNull();
  });
});

describe("password change", () => {
  it("requires the current password", () => {
    expect(validatePasswordChange("", "newpass", "newpass")).toBe("currentRequired");
  });

  it("requires at least six characters", () => {
    expect(validatePasswordChange("oldpass", "12345", "12345")).toBe("tooShort");
  });

  it("requires matching new passwords", () => {
    expect(validatePasswordChange("oldpass", "newpass", "different")).toBe("mismatch");
    expect(validatePasswordChange("oldpass", "newpass", "newpass")).toBeNull();
  });
});

describe("sign-in return path", () => {
  it("accepts local paths and rejects external URLs", () => {
    expect(safeReturnPath("/es/cuenta?edit=1")).toBe("/es/cuenta?edit=1");
    expect(safeReturnPath("https://example.com")).toBeNull();
    expect(safeReturnPath("//example.com")).toBeNull();
  });
});
