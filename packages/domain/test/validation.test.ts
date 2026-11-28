import { describe, expect, it } from "vitest";
import { namesEqual, validateDisplayName, validateStoryInput } from "../src/validation.js";

describe("validateDisplayName (FR-003)", () => {
  it("trims surrounding spaces", () => {
    expect(validateDisplayName("  Ana  ")).toEqual({ ok: true, value: "Ana" });
  });

  it("accepts 1 to 30 characters after trimming", () => {
    expect(validateDisplayName("A")).toEqual({ ok: true, value: "A" });
    expect(validateDisplayName("a".repeat(30))).toEqual({ ok: true, value: "a".repeat(30) });
    expect(validateDisplayName(` ${"a".repeat(30)} `)).toEqual({
      ok: true,
      value: "a".repeat(30),
    });
  });

  it("counts Unicode code points, not UTF-16 units (30 emojis pass, 31 do not)", () => {
    expect(validateDisplayName("😀".repeat(30))).toEqual({ ok: true, value: "😀".repeat(30) });
    expect(validateDisplayName("😀".repeat(31))).toEqual({ ok: false, error: "INVALID_NAME" });
  });

  it.each(["", "   ", "\t\n", "a".repeat(31)])("rejects %j with INVALID_NAME", (name) => {
    expect(validateDisplayName(name)).toEqual({ ok: false, error: "INVALID_NAME" });
  });
});

describe("namesEqual (FR-004)", () => {
  it("ignores case using pt-BR rules", () => {
    expect(namesEqual("Ana", "ANA")).toBe(true);
    expect(namesEqual("João", "JOÃO")).toBe(true);
  });

  it("distinguishes different names", () => {
    expect(namesEqual("Ana", "Ane")).toBe(false);
  });
});

describe("validateStoryInput (FR-008)", () => {
  it("accepts a title alone and normalizes missing fields to null", () => {
    expect(validateStoryInput({ title: "Login com e-mail" })).toEqual({
      ok: true,
      value: { title: "Login com e-mail", description: null, link: null },
    });
  });

  it("trims the title", () => {
    const result = validateStoryInput({ title: "  Login  " });
    expect(result).toEqual({ ok: true, value: { title: "Login", description: null, link: null } });
  });

  it("requires a title of 1 to 200 characters", () => {
    expect(validateStoryInput({ title: "t".repeat(200) }).ok).toBe(true);
    expect(validateStoryInput({ title: "" })).toEqual({ ok: false, error: "INVALID_STORY" });
    expect(validateStoryInput({ title: "   " })).toEqual({ ok: false, error: "INVALID_STORY" });
    expect(validateStoryInput({ title: "t".repeat(201) })).toEqual({
      ok: false,
      error: "INVALID_STORY",
    });
  });

  it("accepts a description of up to 2,000 characters", () => {
    const description = "d".repeat(2000);
    expect(validateStoryInput({ title: "T", description })).toEqual({
      ok: true,
      value: { title: "T", description, link: null },
    });
    expect(validateStoryInput({ title: "T", description: "d".repeat(2001) })).toEqual({
      ok: false,
      error: "INVALID_STORY",
    });
  });

  it("turns an empty description or link into null", () => {
    expect(validateStoryInput({ title: "T", description: "  ", link: "" })).toEqual({
      ok: true,
      value: { title: "T", description: null, link: null },
    });
    expect(validateStoryInput({ title: "T", description: null, link: null })).toEqual({
      ok: true,
      value: { title: "T", description: null, link: null },
    });
  });

  it.each(["https://exemplo.com/a", "http://exemplo.com", "HTTPS://EXEMPLO.COM/x?y=1#z"])(
    "accepts the http(s) link %s",
    (link) => {
      expect(validateStoryInput({ title: "T", link })).toEqual({
        ok: true,
        value: { title: "T", description: null, link },
      });
    },
  );

  it("accepts a link of exactly 2,000 characters", () => {
    const prefix = "https://exemplo.com/";
    const link = prefix + "a".repeat(2000 - prefix.length);
    expect(link).toHaveLength(2000);
    expect(validateStoryInput({ title: "T", link }).ok).toBe(true);
  });

  it.each([
    ["javascript: scheme", "javascript:alert(1)"],
    ["data: scheme", "data:text/html,x"],
    ["ftp: scheme", "ftp://x"],
    ["missing scheme", "example.com"],
    ["2,001 characters", "https://exemplo.com/" + "a".repeat(2001 - "https://exemplo.com/".length)],
  ])("rejects a link with %s with INVALID_LINK", (_label, link) => {
    expect(validateStoryInput({ title: "T", link })).toEqual({ ok: false, error: "INVALID_LINK" });
  });
});
