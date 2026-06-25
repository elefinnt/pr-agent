import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

/**
 * The Cursor SDK's local runtime shells out to ripgrep to build the ignore
 * map (.gitignore / .cursorignore) when an agent runs against a real working
 * tree. On startup it resolves the binary from the `CURSOR_RIPGREP_PATH`
 * environment variable (an absolute path), then a built-in default, then
 * `rg` on PATH. In a pnpm layout the built-in default misses the binary —
 * which ships in the per-platform package `@cursor/sdk-<platform>-<arch>` —
 * so every file scan throws "Ripgrep path not configured".
 *
 * We bridge that by resolving the bundled binary and exporting it via
 * `CURSOR_RIPGREP_PATH` before the first local agent run. Idempotent; leaves
 * an existing value (set by the user or host) untouched, and stays silent if
 * the binary can't be found so the SDK's own PATH fallback can still kick in.
 */
let configured = false;

export function ensureRipgrepConfigured(): void {
  if (configured) return;
  configured = true;
  if (process.env["CURSOR_RIPGREP_PATH"]) return;
  const bundled = tryResolveBundledRipgrep();
  if (bundled) process.env["CURSOR_RIPGREP_PATH"] = bundled;
}

function tryResolveBundledRipgrep(): string | undefined {
  const platformPkg = `@cursor/sdk-${process.platform}-${process.arch}`;
  const binName = process.platform === "win32" ? "rg.exe" : "rg";
  try {
    // The platform package is an optional dependency of @cursor/sdk, so
    // resolve it from the SDK's module context rather than ours.
    const sdkRequire = createRequire(createRequire(import.meta.url).resolve("@cursor/sdk"));
    const pkgDir = dirname(sdkRequire.resolve(`${platformPkg}/package.json`));
    // The platform package keeps its binaries under `bin/`.
    const binPath = join(pkgDir, "bin", binName);
    return existsSync(binPath) ? binPath : undefined;
  } catch {
    return undefined;
  }
}
