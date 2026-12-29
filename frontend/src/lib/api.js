const BASE_URL = '/api/v1';

export function getStoredAuth() {
  try {
    const raw = localStorage.getItem('heartcare_auth');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function apiRequest(path, options = {}) {
  const auth = getStoredAuth();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (auth?.accessToken) {
    headers.Authorization = `Bearer ${auth.accessToken}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401 && !window.location.hash.includes('/dang-nhap')) {
    localStorage.removeItem('heartcare_auth');
    window.location.hash = '#/dang-nhap';
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    // non-json response
  }

  if (!res.ok) {
    const details = json?.details?.length ? ` (${json.details.join(', ')})` : '';
    throw new Error((json?.message || `Lỗi ${res.status}`) + details);
  }

  return json?.data;
}

export const api = {
  get: (path) => apiRequest(path, { method: 'GET' }),
  post: (path, body) => apiRequest(path, { method: 'POST', body }),
  put: (path, body) => apiRequest(path, { method: 'PUT', body }),
  patch: (path, body) => apiRequest(path, { method: 'PATCH', body }),
  del: (path) => apiRequest(path, { method: 'DELETE' }),
};
