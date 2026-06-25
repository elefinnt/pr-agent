const DEFAULT_BASE = "https://loading-api.vercel.app";
const FETCH_TIMEOUT_MS = 4_000;

/** Local fallback when the API is unreachable (offline, timeout, etc.). */
export const FALLBACK_LOADING_LINES = [
  "Teaching the robots about your PR",
  "Summoning the diff spirits",
  "Agent is vibing with your code",
  "Convincing TypeScript to behave",
  "Consulting the rubber duck council",
  "Politely interrogating your diff",
  "Almost definitely not breaking anything",
];

interface ApiMessage {
  id: number;
  message: string;
  category: string;
}

interface PaginatedResponse {
  success: boolean;
  data?: {
    items?: ApiMessage[];
  };
}

/**
 * Fetches witty loading lines from the public Loading API
 * (https://github.com/elefinnt/loading-api). Returns fallback text when the
 * request fails or the response is empty.
 */
export async function fetchLoadingLines(opts?: {
  category?: string;
  limit?: number;
  baseUrl?: string;
}): Promise<string[]> {
  const category = opts?.category ?? "developer";
  const limit = opts?.limit ?? 24;
  const base = (opts?.baseUrl ?? process.env["NYLON_LOADING_API_URL"] ?? DEFAULT_BASE).replace(/\/$/, "");
  const url = `${base}/api/v1/messages?category=${encodeURIComponent(category)}&limit=${limit}`;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return FALLBACK_LOADING_LINES;

    const body = (await response.json()) as PaginatedResponse;
    const items = body.success ? body.data?.items : undefined;
    const lines = items?.map((m) => m.message.trim()).filter((m) => m.length > 0) ?? [];
    return lines.length > 0 ? lines : FALLBACK_LOADING_LINES;
  } catch {
    return FALLBACK_LOADING_LINES;
  }
}
