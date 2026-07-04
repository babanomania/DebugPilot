import type { ConsoleEntry } from "@debugpilot/shared";

const LEVELS = ["log", "info", "warn", "error", "debug"] as const;
type Level = (typeof LEVELS)[number];

const MAX_ARG_CHARS = 1000;

function safeReplacer() {
  const seen = new WeakSet<object>();
  return (_key: string, value: unknown) => {
    if (typeof value === "object" && value !== null) {
      if (seen.has(value)) return "[Circular]";
      seen.add(value);
    }
    return value;
  };
}

function serializeArg(value: unknown): string {
  let str: string;
  if (typeof value === "string") {
    str = value;
  } else if (value instanceof Error) {
    str = `${value.name}: ${value.message}`;
  } else {
    try {
      str = JSON.stringify(value, safeReplacer()) ?? String(value);
    } catch {
      str = String(value);
    }
  }
  return str.length > MAX_ARG_CHARS ? `${str.slice(0, MAX_ARG_CHARS)}…` : str;
}

export interface ConsoleCaptureOptions {
  onEntry: (entry: ConsoleEntry) => void;
}

let originals: Partial<Record<Level, (...args: unknown[]) => void>> | null = null;

/** Patches console.{log,info,warn,error,debug}. Idempotent, like patchNetwork. */
export function patchConsole(options: ConsoleCaptureOptions): () => void {
  if (originals) return unpatchConsole;

  originals = {};
  for (const level of LEVELS) {
    originals[level] = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      options.onEntry({
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        level,
        args: args.map(serializeArg)
      });
      originals![level]!(...args);
    };
  }

  return unpatchConsole;
}

export function unpatchConsole(): void {
  if (!originals) return;
  for (const level of LEVELS) {
    console[level] = originals[level]!;
  }
  originals = null;
}
