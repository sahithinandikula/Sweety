import { useEffect, useState } from 'react';

export const slots = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'];
export const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
export function today() {
  const parts = new Intl.DateTimeFormat('en', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date());
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return [fields.year, fields.month, fields.day].join('-');
}
export const asUTC = date => new Date(date + 'T00:00:00Z');
export const label = (date, options) => asUTC(date).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
export function offset(date, days) {
  const value = asUTC(date);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
export async function api(path, { method = 'GET', body, signal } = {}) {
  const response = await fetch('/api' + path, {
    method, credentials: 'same-origin', signal,
    headers: { 'X-Timezone': zone, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('session-expired'));
    throw Object.assign(new Error(data.message || 'Request failed.'), { status: response.status });
  }
  return data;
}
export const report = (type, date, signal) => api('/reports?' + new URLSearchParams({ type, date }), { signal });

export function useResource(key, load) {
  const [state, setState] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ key, data });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ key, error: error.message });
    });
    return () => controller.abort();
  }, [key, load]);
  return state.key === key ? state : {};
}