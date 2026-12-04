import { getUserFacingMessage } from '../shared/utils/userFacingError.js'
import { cachedRead, deferSend, dropSend, enqueueSend, holdSend, isNetworkOffline, notifyNetworkStatus, releaseHold, rememberRead, OUTBOX_PENDING_EVENT } from '../syncManager/index.js'
import { accountCacheScopeFromToken } from '../syncManager/accountCache.js'
import { announceOfflineCacheHit, announceOfflineCacheMiss, OFFLINE_CACHE_MISS_CODE, OFFLINE_REQUIRES_CONNECTION_CODE, offlineRequestAction, requiresImmediateConnection } from './offlinePolicy.js'

/** En dev usa rutas relativas → proxy de Vite. En prod usa VITE_API_URL. */
export function getApiBase() {
  if (import.meta.env.DEV) return "";
  return import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8081";
}

export const NETWORK_ERROR_CODE = "network_error";

function accountScopeFromHeaders(headers) {
  const authorization = headers.Authorization || headers.authorization || ''
  return accountCacheScopeFromToken(String(authorization).replace(/^Bearer\s+/i, ''))
}

export class ApiError extends Error {
  constructor(message, { code = null, data = null, status = null } = {}) {
    super(
      getUserFacingMessage(
        { message, code, status },
        "Ocurrió un error. Intenta de nuevo.",
      ),
    );
    this.name = "ApiError";
    this.code = code;
    this.data = data;
    this.status = status;
  }
}

export function assertOnlineForUncachedRequest() {
  if (!isNetworkOffline()) return
  throw new ApiError("Este archivo no está guardado y requiere conexión para descargarse.", { code: OFFLINE_CACHE_MISS_CODE })
}

function mapValidationMessage(msg) {
  const text = String(msg || "").trim();
  if (!text) return "Revisa los datos e inténtalo de nuevo.";
  if (/field required|field_required|missing/i.test(text)) {
    return "Falta un dato obligatorio.";
  }
  const minChars = text.match(/at least (\d+) characters/i);
  if (minChars) {
    return `Este campo debe tener al menos ${minChars[1]} caracteres.`;
  }
  if (/valid email|email address/i.test(text)) {
    return "Ingresa un correo válido.";
  }
  if (/input should be|value is not a valid|type_error/i.test(text)) {
    return "Hay un dato con formato incorrecto.";
  }
  return getUserFacingMessage({ message: text }, "Revisa los datos e inténtalo de nuevo.");
}

export function parseApiErrorDetail(detail) {
  if (typeof detail === "string") {
    return { message: detail, code: null, data: null };
  }

  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    return {
      message: detail.message || "Ocurrió un error. Intenta de nuevo.",
      code: detail.code || null,
      data: detail,
    };
  }

  if (Array.isArray(detail)) {
    return {
      message: detail
        .map((item) => {
          if (typeof item === "string") return item;
          if (item?.msg) {
            const field = Array.isArray(item.loc)
              ? item.loc.filter((p) => p !== "body").join(".")
              : "";
            if (
              field.endsWith("phone_primary") &&
              (item.type === "string_too_short" ||
                item.type === "phone_primary_too_short" ||
                /at least 8 characters/i.test(item.msg))
            ) {
              return "Ingresa un teléfono de contacto con al menos 8 caracteres.";
            }
            if (
              field === "password" ||
              field.endsWith(".password")
            ) {
              if (
                item.type === "string_too_short" ||
                /at least 6 characters/i.test(item.msg) ||
                /al menos 6 caracteres/i.test(item.msg)
              ) {
                return "La contraseña debe tener al menos 6 caracteres.";
              }
            }
            return mapValidationMessage(item.msg);
          }
          return "Revisa los datos e inténtalo de nuevo.";
        })
        .join(" "),
      code: null,
      data: null,
    };
  }

  return {
    message: "Ocurrió un error. Intenta de nuevo.",
    code: null,
    data: null,
  };
}

export async function parseApiError(response) {
  const data = await response.json().catch(() => ({}));
  return parseApiErrorDetail(data.detail).message;
}

export async function request(path, options = {}) {
  const { clientId, syncSkip, queueOffline = false, queueMeta, ...fetchOptions } = options;
  const requestPathname = typeof window === 'undefined' ? '' : window.location.pathname
  const headers = { ...fetchOptions.headers };
  const hasBody = fetchOptions.body != null && fetchOptions.body !== "";
  if (
    hasBody &&
    !headers["Content-Type"] &&
    !(fetchOptions.body instanceof FormData)
  ) {
    headers["Content-Type"] = "application/json";
  }

  const method = String(fetchOptions.method || "GET").toUpperCase();
  const tracked = !syncSkip;
  const cacheScope = accountScopeFromHeaders(headers)
  const offline = isNetworkOffline()
  const offlineAction = offlineRequestAction({ method, offline, path })
  let requestId = null;

  if (offlineAction === 'cache') {
    if (tracked) {
      const cached = await cachedRead(path, cacheScope)
      if (cached !== undefined) {
        announceOfflineCacheHit(path, requestPathname)
        return cached
      }
    }
    if (tracked) announceOfflineCacheMiss(path, requestPathname)
    throw new ApiError("Todavía no hay datos guardados para esta sección.", { code: OFFLINE_CACHE_MISS_CODE })
  }

  if (offlineAction === 'queue') {
    requestId = clientId || (globalThis.crypto?.randomUUID?.() ?? `request-${Date.now()}`)
    headers['Idempotency-Key'] = requestId
    try {
      await enqueueSend({ id: requestId, path, method, headers, body: fetchOptions.body, queueMeta })
    } catch (error) {
      throw new ApiError("No pudimos guardar el cambio para enviarlo al recuperar la conexión.", { code: error?.code || NETWORK_ERROR_CODE })
    }
    notifyNetworkStatus(false)
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(OUTBOX_PENDING_EVENT))
    return { queuedOffline: true, requestId }
  }

  if (offlineAction === 'requires_connection') {
    throw new ApiError("Esta acción requiere conexión. Conéctate e inténtalo de nuevo.", { code: OFFLINE_REQUIRES_CONNECTION_CODE })
  }

  if (method !== 'GET' && !requestId) {
    requestId = clientId || (globalThis.crypto?.randomUUID?.() ?? `request-${Date.now()}`)
    headers['Idempotency-Key'] = requestId
  }

  if (tracked && queueOffline && method !== "GET") {
    requestId = clientId || (globalThis.crypto?.randomUUID?.() ?? `request-${Date.now()}`);
    headers['Idempotency-Key'] = requestId
    holdSend(requestId);
    try {
      await enqueueSend({ id: requestId, path, method, headers, body: fetchOptions.body, queueMeta });
    } catch (error) {
      releaseHold(requestId);
      throw error;
    }
  }

  const offlineBeforeRequest = isNetworkOffline();
  if (queueOffline && tracked && method !== "GET" && offlineBeforeRequest) {
    releaseHold(requestId);
    return { queuedOffline: true, requestId };
  }

  let response;
  try {
    response = await fetch(`${getApiBase()}${path}`, {
      ...fetchOptions,
      method,
      headers,
    });
  } catch {
    releaseHold(requestId);
    notifyNetworkStatus(false)
    if (queueOffline && requestId) {
      window.dispatchEvent(new Event(OUTBOX_PENDING_EVENT))
      return { queuedOffline: true, requestId };
    }
    if (method !== 'GET' && requestId && !requiresImmediateConnection(path)) {
      try {
        await enqueueSend({ id: requestId, path, method, headers, body: fetchOptions.body, queueMeta })
        notifyNetworkStatus(false)
        window.dispatchEvent(new Event(OUTBOX_PENDING_EVENT))
        return { queuedOffline: true, requestId }
      } catch {
        throw new ApiError("No pudimos guardar el cambio para enviarlo al recuperar la conexión.", { code: NETWORK_ERROR_CODE })
      }
    }
    if (tracked && method === "GET") {
      const cached = await cachedRead(path, cacheScope);
      if (cached !== undefined) {
        announceOfflineCacheHit(path, requestPathname)
        return cached;
      }
      announceOfflineCacheMiss(path, requestPathname)
    }
    throw new ApiError("Error de conexión", { code: NETWORK_ERROR_CODE });
  }

  notifyNetworkStatus(true)

  if (!response.ok) {
    releaseHold(requestId);
    if (requestId && queueOffline && response.status >= 500) {
      await deferSend(requestId, response.status)
      return { queuedOffline: true, requestId, retrying: true }
    }
    if (requestId) await dropSend(requestId);
    const data = await response.json().catch(() => ({}));
    const parsed = parseApiErrorDetail(data.detail);
    const fallback =
      response.status === 404
        ? "No encontramos lo que buscabas."
        : response.status >= 500
          ? "El servicio no está disponible en este momento."
          : "Ocurrió un error. Intenta de nuevo.";
    const message =
      parsed.message === "Ocurrió un error. Intenta de nuevo."
        ? fallback
        : parsed.message;
    throw new ApiError(message, {
      code: parsed.code,
      data: parsed.data,
      status: response.status,
    });
  }

  if (requestId) await dropSend(requestId);
  releaseHold(requestId);

  if (response.status === 204) {
    return null;
  }

  const payload = await response.json();
  if (tracked && method === "GET") await rememberRead(path, payload, cacheScope);
  return payload;
}
