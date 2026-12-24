const BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'wekala.token';

let token = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) || '' : '';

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

export async function api(path, { method = 'GET', body, signal, headers } = {}) {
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

  return parse(response);
}

/** Multipart upload, used by the admin product form for the product photo. */
export async function apiUpload(path, file, { field = 'image', signal } = {}) {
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
  return parse(response);
}

/**
 * Product photos can be bundled with the storefront (/img/...) or uploaded to the
 * API (/uploads/...). When the API lives on another origin, uploaded paths need it.
 */
export function imageUrl(path) {
  if (!path) return '';
  if (!path.startsWith('/uploads/')) return path;
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '') + path;
  return path;
}

export function queryString(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}
