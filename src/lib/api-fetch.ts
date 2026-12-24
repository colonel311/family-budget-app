import { isDemoMode } from "@/lib/demo-mode";

/**
 * Browser fetch for app APIs. The local SQLite app uses the network;
 * the static demo handles the same routes in-memory.
 */
export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  if (isDemoMode()) {
    const { handleDemoApi } = await import("@/lib/demo/handle-api");
    return handleDemoApi(input, init);
  }
  return fetch(input, init);
}
