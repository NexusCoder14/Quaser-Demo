export async function apiFetch(path, { role = 'Agent', agentName = 'Rohan Kulkarni', method = 'GET', body = null, isForm = false } = {}) {
  const token = localStorage.getItem('recoveriq_token');
  const headers = {
    'X-Role': role,
    'X-Agent-Name': agentName,
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (body && !isForm) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, {
    method,
    headers,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data;
}
