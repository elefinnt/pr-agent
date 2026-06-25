import test from "node:test";
import assert from "node:assert/strict";

import { FALLBACK_LOADING_LINES, fetchLoadingLines } from "../src/integrations/loading-api/client.js";

test("fetchLoadingLines returns fallback on network failure", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  try {
    const lines = await fetchLoadingLines({ baseUrl: "http://127.0.0.1:1" });
    assert.deepEqual(lines, FALLBACK_LOADING_LINES);
  } finally {
    globalThis.fetch = original;
  }
});

test("fetchLoadingLines parses paginated API responses", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        success: true,
        data: {
          items: [
            { id: 1, message: "Rebasing expectations downward...", category: "developer" },
            { id: 2, message: "Cherry-picking plausible deniability...", category: "developer" },
          ],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  try {
    const lines = await fetchLoadingLines({ baseUrl: "https://example.test" });
    assert.deepEqual(lines, [
      "Rebasing expectations downward...",
      "Cherry-picking plausible deniability...",
    ]);
  } finally {
    globalThis.fetch = original;
  }
});
