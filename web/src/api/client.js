/**
 * The API's base URL.
 *
 * `VITE_API_URL` is baked in when the bundle is built, which is how a deployed storefront
 * knows which API it belongs to: set it to the deployed API, and every request and every
 * uploaded photo goes there. Left empty, requests go to `/api` on the storefront's own
 * address, which the Vite dev server proxies to the API on :4000.
 *
 * The trailing `/api` is optional, so `https://wekala-api.vercel.app` and
 * `https://wekala-api.vercel.app/api` both work.
 */
function resolveBase() {
  const configured = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (!configured) return '/api';
  return /\/api$/.test(configured) ? configured : `${configured}/api`;
}

const BASE = resolveBase();
const TOKEN_KEY = 'wekala.token';

let token = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) || '' : '';

// Who to tell when a request that carried a token comes back 401. The client cannot show
// a message or change the route, so the app registers that here.
let onUnauthorized = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

export function setToken(value) {
  token = value || '';
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getToken() {
  return token;
}

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function parse(response) {
  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = {};
    }
  }
  if (!response.ok) {
    const message = (data.error && data.error.message) || 'Request failed';
    throw new ApiError(message, response.status, data.error && data.error.details);
  }
  return data;
}

/**
 * Reads the answer, and reports the one 401 that matters: a request that carried a token
 * and was refused anyway. A wrong password on the sign in form is a 401 too, but that one
 * carried no token, so it stays the form's business.
 */
async function read(response, sentToken) {
  try {
    return await parse(response);
  } catch (err) {
    if (err.status === 401 && sentToken && onUnauthorized) onUnauthorized();
    throw err;
  }
}

export async function api(path, { method = 'GET', body, signal, headers } = {}) {
  const sentToken = token;
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers || {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('network', 0);
  }

  return read(response, sentToken);
}

/** Multipart upload, used by the admin product form for the product photo. */
export async function apiUpload(path, file, { field = 'image', signal } = {}) {
  const sentToken = token;
  const form = new FormData();
  form.append(field, file);
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method: 'POST',
      signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('network', 0);
  }
  return read(response, sentToken);
}

/**
 * Where the API lives, without the `/api` path: '' when it is the storefront's own address
 * (the dev server proxies it), otherwise its origin, for example
 * `https://wekala-api.vercel.app`.
 */
export const API_ORIGIN = (() => {
  if (!/^https?:\/\//i.test(BASE)) return '';
  try {
    return new URL(BASE).origin;
  } catch {
    return '';
  }
})();

/**
 * Product photos come from two places: the storefront's own bundle (/img/...), and the API
 * for anything uploaded from the admin panel (/uploads/...). When the two are deployed
 * apart, an uploaded photo needs the API's address in front of it.
 */
export function imageUrl(path) {
  if (!path) return '';
  const value = String(path);
  // Already absolute, or a data/blob URL: leave it alone.
  if (/^(https?:)?\/\//i.test(value) || /^(data|blob):/i.test(value)) return value;
  if (value.startsWith('/uploads/')) return `${API_ORIGIN}${value}`;
  return value;
}

export function queryString(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}
