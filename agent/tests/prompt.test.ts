import test from "node:test";
import assert from "node:assert/strict";

import { buildPrMarkdown, buildReviewPrompt } from "../src/integrations/cursor/prompt.js";
import type { PullRequestSnapshot } from "../src/providers/types.js";

function makePr(overrides: Partial<PullRequestSnapshot> = {}): PullRequestSnapshot {
  return {
    owner: "acme",
    repo: "widgets",
    number: 42,
    title: "Add a thing",
    body: "Does the thing.",
    baseSha: "base",
    headSha: "head",
    files: [{ filename: "src/a.ts", status: "modified", additions: 3, deletions: 1, patch: "" }],
    unifiedDiff: "diff --git a/src/a.ts b/src/a.ts\n+const x = 1;\n",
    ...overrides,
  };
}

test("review prompt instructs a headless self-review and carries the diff", () => {
  const prompt = buildReviewPrompt(makePr());
  assert.ok(/headless/i.test(prompt));
  assert.ok(prompt.includes("acme/widgets #42: Add a thing"));
  assert.ok(prompt.includes("const x = 1;"));
});

test("markdown lists changed files with a summary line", () => {
  const md = buildPrMarkdown(makePr());
  assert.ok(md.includes("Files changed (1)"));
  assert.ok(md.includes("`src/a.ts` (+3/-1) modified"));
  assert.ok(md.includes("+3 / -1 lines"));
});

test("empty PR body falls back to a placeholder", () => {
  const md = buildPrMarkdown(makePr({ body: "   " }));
  assert.ok(md.includes("_No description provided._"));
});

test("diff containing a triple backtick is fenced safely", () => {
  const md = buildPrMarkdown(makePr({ unifiedDiff: "+const s = `template`;\n+// ```\n" }));
  // The chosen fence must be longer than any backtick run in the diff.
  assert.ok(md.includes("````diff"));
});
