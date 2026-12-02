// Small fetch wrapper: JSON in, JSON out, and the server's { error } message on failure
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }) {
  const res = await fetch(`/api${path}`, {
    method: init?.method ?? 'GET',
    headers: init?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) {
    let message = 'Something went wrong. Try again.';
    try {
      message = (await res.json()).error ?? message;
    } catch {
      // not JSON (offline, proxy error)
    }
    if (!navigator.onLine) message = "You're offline. Changes need a connection.";
    throw new ApiError(message, res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}
