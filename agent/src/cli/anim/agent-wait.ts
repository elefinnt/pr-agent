import { stdout } from "node:process";

import { fetchLoadingLines } from "../../integrations/loading-api/client.js";
import { paint } from "../render.js";
import { Spinner } from "../spinner.js";
import { isAnimationEnabled } from "../tty.js";

const TICK_MS = 120;
const LINE_EVERY = 18;

/**
 * Runs `work()` behind a single-line spinner with rotating loading text from
 * the Loading API (https://github.com/elefinnt/loading-api). Falls back to
 * baked-in lines when the API is unreachable.
 */
export async function withAgentWaitAnimation<T>(work: () => Promise<T>): Promise<T> {
  if (!isAnimationEnabled()) {
    stdout.write(`  ${paint.dim("\u00b7")} Running Cursor agent...\n`);
    return work();
  }

  const lines = await fetchLoadingLines();
  const spinner = new Spinner();
  const started = Date.now();
  let frame = 0;

  const tick = (): void => {
    const line = lines[Math.floor(frame / LINE_EVERY) % lines.length] ?? lines[0] ?? "Running...";
    const elapsed = formatElapsed(Date.now() - started);
    spinner.update(`${line}  ${paint.dim(elapsed)}`);
    frame++;
  };

  spinner.start(`${lines[0] ?? "Running..."}  ${paint.dim("0:00")}`);
  const timer = setInterval(tick, TICK_MS);

  try {
    return await work();
  } finally {
    clearInterval(timer);
    spinner.stop();
  }
}

function formatElapsed(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
