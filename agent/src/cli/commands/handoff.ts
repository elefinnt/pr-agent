import { cwd, stdout } from "node:process";

import { Agent, CursorAgentError } from "@cursor/sdk";

import { loadConfig } from "../../config.js";
import { createOctokit } from "../../github/client.js";
import { fetchPullRequest, summariseFiles } from "../../github/pr.js";
import { buildReviewPrompt } from "../../integrations/cursor/prompt.js";
import { ensureRipgrepConfigured } from "../../integrations/cursor/ripgrep.js";
import { parsePrUrl } from "../../pipeline/url.js";
import type { ParsedPrUrl } from "../../pipeline/url.js";
import { AgentError, toAgentError } from "../../util/errors.js";
import { withAgentWaitAnimation } from "../anim/agent-wait.js";
import { paint } from "../render.js";

export interface HandoffCommandInput {
  url: string;
  verbose: boolean;
}

const DEFAULT_MODEL = "composer-2";

/**
 * "Recycle" a pull request into a headless Cursor agent instead of posting an
 * AI review to GitHub. We fetch the raw PR, then run a Cursor agent against
 * the local working tree (the checked-out PR branch) so it can self-review
 * and apply fixes directly — no IDE dialog, no manual send.
 */
export async function runHandoffCommand(input: HandoffCommandInput): Promise<number> {
  let config;
  try {
    config = loadConfig();
  } catch (err: unknown) {
    const e = toAgentError(err);
    stdout.write(
      `${paint.red("\u2717")} ${paint.bold(e.code)}: ${e.message}\n` +
        `  Run ${paint.bold("nylon init")} first.\n`,
    );
    return 2;
  }

  const cursorCfg = config.providers["cursor"];
  if (!cursorCfg?.api_key) {
    stdout.write(
      `${paint.red("\u2717")} ${paint.bold("PROVIDER_NOT_CONFIGURED")}: the Cursor provider ` +
        `has no api_key in ${config.sourcePath}.\n` +
        `  Add ${paint.bold("[providers.cursor]")} with an api_key (run ${paint.bold("nylon init")}).\n`,
    );
    return 2;
  }
  const model = cursorCfg.default_model ?? DEFAULT_MODEL;

  let parsed: ParsedPrUrl;
  try {
    parsed = parsePrUrl(input.url);
  } catch (err: unknown) {
    const e = toAgentError(err);
    stdout.write(`${paint.red("\u2717")} ${paint.bold(e.code)}: ${e.message}\n`);
    return 2;
  }

  const workdir = cwd();
  stdout.write(
    `${paint.bold("nylon")} ${paint.dim("\u2192 cursor (headless)")}\n` +
      `  ${paint.dim("PR:        ")} ${input.url}\n` +
      `  ${paint.dim("Model:     ")} ${model}\n` +
      `  ${paint.dim("Workspace: ")} ${workdir}\n\n`,
  );

  try {
    const octokit = createOctokit({ token: config.github.token });
    stdout.write(`  ${paint.dim("Fetching")} ${parsed.owner}/${parsed.repo}#${parsed.number}\n`);
    const pr = await fetchPullRequest(octokit, parsed);
    stdout.write(`  ${paint.dim(summariseFiles(pr.files))}\n\n`);

    stdout.write("\n");
    ensureRipgrepConfigured();
    const result = await withAgentWaitAnimation(() =>
      Agent.prompt(buildReviewPrompt(pr), {
        apiKey: cursorCfg.api_key,
        model: { id: model },
        local: { cwd: workdir },
      }),
    );

    if (result.status !== "finished") {
      throw new AgentError(
        "CURSOR_AGENT_FAILED",
        `Cursor agent did not finish (status=${result.status}).`,
      );
    }

    stdout.write(`\n${paint.green("\u2713")} Cursor agent finished. Review the changes in your editor.\n`);
    const summary = typeof result.result === "string" ? result.result.trim() : "";
    if (summary) {
      stdout.write(`\n${paint.bold("Agent summary")}\n`);
      for (const line of summary.split(/\r?\n/)) stdout.write(`  ${line}\n`);
    }
    return 0;
  } catch (err: unknown) {
    if (err instanceof CursorAgentError) {
      stdout.write(
        `${paint.red("\u2717")} ${paint.bold("CURSOR_AGENT_FAILED")}: ${err.message}` +
          `${err.isRetryable ? " (retryable)" : ""}\n`,
      );
      return 1;
    }
    const e = toAgentError(err);
    stdout.write(`${paint.red("\u2717")} ${paint.bold(e.code)}: ${e.message}\n`);
    return 1;
  }
}
