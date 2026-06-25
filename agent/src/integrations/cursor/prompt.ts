import type { PullRequestSnapshot } from "../../providers/types.js";

/**
 * Builds the prompt handed to a headless Cursor agent that self-reviews a
 * pull request against the local working tree. The agent runs with no
 * human-in-the-loop, so the instruction is explicit about scope: edit files,
 * but never commit or push.
 */
const REVIEW_INSTRUCTION = [
  "You are running headless as an autonomous self-review of a GitHub pull",
  "request. The PR branch is checked out in this workspace's working tree.",
  "Using the change set below:",
  "  - identify bugs, risky edge cases and anything that needs a follow-up,",
  "  - apply straightforward, safe fixes directly to the files in this working tree,",
  "  - finish with a concise summary of what you changed and what you left alone.",
  "Do NOT commit, push, or create branches — only edit files in place.",
].join("\n");

export function buildReviewPrompt(pr: PullRequestSnapshot): string {
  return `${REVIEW_INSTRUCTION}\n\n${buildPrMarkdown(pr)}`;
}

/** Human/agent-readable markdown describing the whole PR (metadata + diff). */
export function buildPrMarkdown(pr: PullRequestSnapshot): string {
  const parts: string[] = [];
  parts.push(`# ${prTitleLine(pr)}`);
  parts.push("");
  parts.push(pr.body.trim() || "_No description provided._");
  parts.push("");
  parts.push(`## Files changed (${pr.files.length}) — ${summariseChanges(pr)}`);
  for (const f of pr.files) {
    parts.push(`- \`${f.filename}\` (+${f.additions}/-${f.deletions}) ${f.status}`);
  }
  parts.push("");
  parts.push("## Unified diff");
  const fence = fenceFor(pr.unifiedDiff);
  parts.push(`${fence}diff`);
  parts.push(pr.unifiedDiff.trimEnd());
  parts.push(fence);
  parts.push("");
  return parts.join("\n");
}

function prTitleLine(pr: PullRequestSnapshot): string {
  return `${pr.owner}/${pr.repo} #${pr.number}: ${pr.title}`;
}

function summariseChanges(pr: PullRequestSnapshot): string {
  const add = pr.files.reduce((a, f) => a + f.additions, 0);
  const del = pr.files.reduce((a, f) => a + f.deletions, 0);
  return `${pr.files.length} files, +${add} / -${del} lines`;
}

/**
 * Picks a code-fence longer than any backtick run already inside `content`
 * so a diff that itself contains ``` can't break out of the fence.
 */
function fenceFor(content: string): string {
  let longest = 0;
  for (const run of content.match(/`+/g) ?? []) {
    if (run.length > longest) longest = run.length;
  }
  return "`".repeat(Math.max(3, longest + 1));
}
