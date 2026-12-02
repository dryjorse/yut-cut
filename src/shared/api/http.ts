import type { z } from "zod";
import { apiErrorSchema, type ApiErrorCode } from "./contract";

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;

  constructor(code: ApiErrorCode, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export const isApiError = (error: unknown): error is ApiError =>
  error instanceof ApiError;

async function send(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(path, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    throw new ApiError("network", "Нет связи с сервером", 0);
  }
}

async function toApiError(
  response: Response,
  body: unknown,
): Promise<ApiError> {
  const parsed = apiErrorSchema.safeParse(
    body ?? (await response.json().catch(() => null)),
  );
  if (parsed.success) {
    const { code, message } = parsed.data.error;
    return new ApiError(code, message, response.status);
  }
  // Прокси Vite отвечает 5xx без тела, когда сервер не запущен.
  return new ApiError(
    "server_error",
    `HTTP ${response.status}`,
    response.status,
  );
}

/** Запрос без тела ответа (DELETE → 204). */
export async function requestEmpty(
  path: string,
  init?: RequestInit,
): Promise<void> {
  const response = await send(path, init);
  if (!response.ok) throw await toApiError(response, null);
}

/** JSON-тело запроса. */
export const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** fetch + разбор ответа схемой; ошибки сервера → `ApiError` с кодом. */
export async function requestJson<T>(
  path: string,
  schema: z.ZodType<T>,
  init?: RequestInit,
): Promise<T> {
  const response = await send(path, init);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw await toApiError(response, body);
  return schema.parse(body);
}
