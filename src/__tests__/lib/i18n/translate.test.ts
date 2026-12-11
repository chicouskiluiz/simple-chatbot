import { describe, expect, it } from "vitest";
import { LOCALES, translate, toLocale, type Locale } from "@/lib/i18n/translate";
import { en } from "@/lib/i18n/locales/en";
import { pt, type MessageKey } from "@/lib/i18n/locales/pt";

const DICTIONARIES: Record<Locale, Record<string, string>> = { pt, en };
const LOCALE_CODES = Object.keys(LOCALES) as Locale[];

function placeholdersOf(template: string) {
  return [...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

describe("dictionaries", () => {
  it("covers every locale listed in LOCALES", () => {
    for (const code of LOCALE_CODES) {
      expect(DICTIONARIES[code]).toBeDefined();
    }
  });

  it.each(LOCALE_CODES)("has the same keys in %s as in pt", (code) => {
    expect(Object.keys(DICTIONARIES[code]).sort()).toEqual(Object.keys(pt).sort());
  });

  it.each(LOCALE_CODES)("uses the same placeholders in %s as in pt", (code) => {
    for (const key of Object.keys(pt) as MessageKey[]) {
      expect({ key, placeholders: placeholdersOf(DICTIONARIES[code][key]) }).toEqual({
        key,
        placeholders: placeholdersOf(pt[key]),
      });
    }
  });

  it.each(LOCALE_CODES)("has no empty translation in %s", (code) => {
    for (const [key, value] of Object.entries(DICTIONARIES[code])) {
      expect({ key, empty: value.trim() === "" }).toEqual({ key, empty: false });
    }
  });
});

describe("translate", () => {
  it("returns the template when there is nothing to interpolate", () => {
    expect(translate("pt", "common.save")).toBe("Salvar");
    expect(translate("en", "common.save")).toBe("Save");
  });

  it("replaces a named placeholder", () => {
    expect(translate("en", "stats.percent", { value: 42 })).toBe("42%");
  });

  it("replaces every placeholder in the template", () => {
    expect(translate("en", "stats.contextUsed", { used: 282, total: "16,384" })).toBe(
      "282 / 16,384",
    );
  });

  it("replaces the same placeholder wherever it appears", () => {
    expect(translate("pt", "home.connectedOther", { url: "http://x", count: 3 })).toContain(
      "http://x",
    );
    expect(translate("pt", "home.connectedOther", { url: "http://x", count: 3 })).toContain("3");
  });

  it("leaves a placeholder untouched when no value is given", () => {
    expect(translate("en", "stats.percent", { other: 1 })).toBe("{value}%");
  });

  it("accepts numbers and strings alike", () => {
    expect(translate("en", "error.status", { status: 404 })).toBe("Ollama responded 404");
    expect(translate("en", "error.status", { status: "?" })).toBe("Ollama responded ?");
  });
});

describe("toLocale", () => {
  it.each([
    ["pt", "pt"],
    ["en", "en"],
    ["pt-BR", "pt"],
    ["en-US", "en"],
    ["PT-br", "pt"],
    ["EN", "en"],
  ])("maps %s to %s", (tag, expected) => {
    expect(toLocale(tag)).toBe(expected);
  });

  it.each([["es"], ["fr-CA"], [""], ["ptbr"], ["xx"]])("rejects %s", (tag) => {
    expect(toLocale(tag)).toBeNull();
  });

  it("rejects null and undefined", () => {
    expect(toLocale(null)).toBeNull();
    expect(toLocale(undefined)).toBeNull();
  });
});
