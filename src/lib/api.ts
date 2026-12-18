// Browser helper for our own route handlers (SPEC §7 error shape: { error: { code, message } }).
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: Omit<RequestInit, "body"> & { body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.body !== undefined ? { "content-type": "application/json", ...init?.headers } : init?.headers,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(body?.error?.code ?? "error", body?.error?.message ?? `Request failed (${res.status})`, res.status);
  }
  return body as T;
}
