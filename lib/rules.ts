import strings from "@/data/strings.json";
import type { FindingSeverity, Lang, ScreenId } from "./types";

export interface StringEntry {
  key: string;
  screen: ScreenId;
  en: string;
  translated: string;
}

const UNICODE_BLOCKS: Record<Lang, [number, number]> = {
  hi: [0x0900, 0x097f], // Devanagari
  bn: [0x0980, 0x09ff], // Bengali
  ta: [0x0b80, 0x0bff], // Tamil
};

export function getStringEntries(lang: Lang, screen: ScreenId): StringEntry[] {
  const entries: StringEntry[] = [];
  for (const [key, value] of Object.entries(strings.strings as Record<string, Record<string, string>>)) {
    if (value.screen !== screen) continue;
    entries.push({ key, screen, en: value.en, translated: value[lang] });
  }
  return entries;
}

export interface RuleFinding {
  stringKey: string;
  type: "wrong_script" | "untranslated" | "placeholder_mismatch" | "broken_conjunct";
  tier: "confirmed" | "human";
  severity: FindingSeverity;
  textSeen: string;
  explanation: string;
  fixHint: string;
}

const FIX_HINTS: Record<RuleFinding["type"], string> = {
  wrong_script: "Replace the stray word with its translation in the target script; it looks like a copy-paste from another locale's string table.",
  untranslated: "Send this string back to translation — it is still the English source text.",
  placeholder_mismatch: "Add the missing {placeholder} back into the translation so the runtime value still renders.",
  broken_conjunct: "Remove the zero-width non-joiner (U+200C) from inside the conjunct; it forces a visible halant where the script should join.",
};

function stripIgnored(text: string): string {
  // Strip digits, common punctuation and placeholder tokens before script
  // checks. The danda/double danda (U+0964/5) is shared Indic punctuation
  // used across scripts, not a Devanagari-only character, and zero-width
  // formatting marks (U+200B-200D) carry no script of their own.
  return text
    .replace(/\{[a-zA-Z_]+\}/g, "")
    .replace(/[0-9\s.,!?:;'"()%\-‘’“”।॥​‌‍]/g, "");
}

function raiseSeverityForKey(key: string, base: FindingSeverity): FindingSeverity {
  if (/cta|pay|amount/i.test(key)) return "high";
  return base;
}

export function runRuleChecks(lang: Lang, screen: ScreenId): RuleFinding[] {
  const findings: RuleFinding[] = [];
  const [blockStart, blockEnd] = UNICODE_BLOCKS[lang];

  for (const entry of getStringEntries(lang, screen)) {
    const { key, en, translated } = entry;
    if (!translated) continue;

    // Wrong script: characters outside the expected Unicode block (after
    // stripping digits, punctuation and placeholders), ignoring Latin
    // (checked separately as "untranslated").
    const stripped = stripIgnored(translated);
    let wrongScriptChars = 0;
    let latinChars = 0;
    for (const ch of stripped) {
      const code = ch.codePointAt(0)!;
      if (code >= blockStart && code <= blockEnd) continue;
      if (/[a-zA-Z]/.test(ch)) {
        latinChars += 1;
        continue;
      }
      wrongScriptChars += 1;
    }
    if (wrongScriptChars > 0) {
      findings.push({
        stringKey: key,
        type: "wrong_script",
        tier: "confirmed",
        severity: raiseSeverityForKey(key, "high"),
        textSeen: translated,
        explanation: `${wrongScriptChars} character(s) in "${translated}" fall outside the expected script for ${lang}.`,
        fixHint: FIX_HINTS.wrong_script,
      });
    }

    // Untranslated: equals English, or more than half the letters are Latin.
    const letters = stripped.length;
    const isEqual = translated.trim() === en.trim();
    const mostlyLatin = letters > 0 && latinChars / letters > 0.5;
    if (isEqual || mostlyLatin) {
      findings.push({
        stringKey: key,
        type: "untranslated",
        tier: "confirmed",
        severity: raiseSeverityForKey(key, "medium"),
        textSeen: translated,
        explanation: isEqual
          ? `The ${lang} value is identical to the English source.`
          : `More than half the letters in "${translated}" are Latin.`,
        fixHint: FIX_HINTS.untranslated,
      });
    }

    // Placeholder parity: every {variable} in English appears in translation.
    const enPlaceholders = [...en.matchAll(/\{[a-zA-Z_]+\}/g)].map((m) => m[0]);
    const missing = enPlaceholders.filter((p) => !translated.includes(p));
    if (missing.length > 0) {
      findings.push({
        stringKey: key,
        type: "placeholder_mismatch",
        tier: "confirmed",
        severity: raiseSeverityForKey(key, "high"),
        textSeen: translated,
        explanation: `Missing placeholder${missing.length > 1 ? "s" : ""} ${missing.join(", ")} in the translation.`,
        fixHint: FIX_HINTS.placeholder_mismatch,
      });
    }

    // Broken conjunct (Devanagari only): ZWNJ (U+200C) directly after a
    // virama (U+094D).
    if (lang === "hi" && translated.includes("्‌")) {
      findings.push({
        stringKey: key,
        type: "broken_conjunct",
        tier: "human",
        severity: raiseSeverityForKey(key, "medium"),
        textSeen: translated,
        explanation: `A zero-width non-joiner directly follows a virama in "${translated}", which breaks the conjunct.`,
        fixHint: FIX_HINTS.broken_conjunct,
      });
    }
  }

  return findings;
}
