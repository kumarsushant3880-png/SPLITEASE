const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

let accessToken = null;
let refreshPromise = null;

export function setAccessToken(token) {
  accessToken = token;
}

async function readResponse(response) {
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || 'The request could not be completed.');
    error.status = response.status;
    error.details = payload.details;
    throw error;
  }
  return payload;
}

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE_URL}/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
      .then(readResponse)
      .then((payload) => {
        accessToken = payload.accessToken;
        return payload;
      })
      .catch((error) => {
        accessToken = null;
        window.dispatchEvent(new Event('splitease:session-expired'));
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function bootstrapSession() {
  return refreshAccessToken();
}

export async function apiRequest(path, { method = 'GET', body, retryAuth = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 401 && retryAuth && accessToken && !path.startsWith('/v1/auth/')) {
    await refreshAccessToken();
    return apiRequest(path, { method, body, retryAuth: false });
  }
  return readResponse(response);
}

export async function downloadCsv(path, retryAuth = true) {
  const headers = { Accept: 'text/csv' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const response = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include', headers });
  if (response.status === 401 && retryAuth && accessToken) {
    await refreshAccessToken();
    return downloadCsv(path, false);
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const error = new Error(payload.message || 'The CSV export could not be downloaded.');
    error.status = response.status; error.details = payload.details; throw error;
  }
  return response.blob();
}

export async function signInRequest(credentials) {
  const payload = await apiRequest('/v1/auth/login', { method: 'POST', body: credentials, retryAuth: false });
  accessToken = payload.accessToken;
  return payload;
}

export async function registerRequest(details) {
  const payload = await apiRequest('/v1/auth/register', { method: 'POST', body: details, retryAuth: false });
  accessToken = payload.accessToken;
  return payload;
}

export async function signOutRequest() {
  try {
    await apiRequest('/v1/auth/logout', { method: 'POST', retryAuth: false });
  } finally {
    accessToken = null;
  }
}

export function clearAccessToken() {
  accessToken = null;
}
