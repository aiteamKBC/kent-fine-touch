// The browser's client for Django's API (/api/...). Same site, so the
// session cookies go with every request; Django checks the Origin header of
// every change, which browsers add themselves.

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
  }
  get code() {
    return typeof this.body.code === "string" ? this.body.code : undefined;
  }
}

export const apiUrl = (route: string) =>
  route.startsWith("/") ? route : `/api/${route}`;

// Sends a request and returns the parsed reply (null for an empty one).
// A refused request throws ApiError with Django's reply.
export async function api<T>(
  route: string,
  {
    method = "GET",
    body,
    headers,
    signal,
  }: {
    method?: "GET" | "POST" | "PUT" | "DELETE";
    body?: unknown;
    headers?: Record<string, string>;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const raw = body instanceof FormData || body instanceof Blob;
  const response = await fetch(apiUrl(route), {
    method,
    signal,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...(body !== undefined && !raw ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body:
      body === undefined ? undefined : raw ? (body as BodyInit) : JSON.stringify(body),
  });
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON: data stays null.
  }
  if (!response.ok) {
    const reply = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
    const message =
      typeof reply.error === "string"
        ? reply.error
        : typeof reply.detail === "string"
          ? reply.detail
          : `Request failed (${response.status})`;
    throw new ApiError(message, response.status, reply);
  }
  return data as T;
}

// For page loaders: a reply, or null when Django refuses or is unreachable.
export async function maybe<T>(route: string): Promise<T | null> {
  try {
    return await api<T>(route);
  } catch {
    return null;
  }
}

// Server messages read "English / العربية": the part in the reader's language.
export function inLocale(message: string, locale: "ar" | "en"): string {
  const parts = message.split(" / ");
  if (parts.length !== 2) return message;
  const arabicFirst = /[\u0600-\u06FF]/.test(parts[0]);
  const [ar, en] = arabicFirst ? parts : [parts[1], parts[0]];
  return locale === "ar" ? ar : en;
}
