async function send(path, method = 'GET', body, signal) {
  const response = await fetch('./api' + path, {
    method, signal,
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  });
  if (response.status === 204) return;
  const data = await response.json();
  if (!response.ok) {
    throw Object.assign(new Error(data.message), { status: response.status, errors: data.errors });
  }
  return data;
}

export const api = {
  session: () => send('/session'),
  login: credentials => send('/auth/login', 'POST', credentials),
  logout: () => send('/auth/logout', 'POST'),
  list: (filters, signal) => send('/requests?' + new URLSearchParams(filters), 'GET', null, signal),
  details: (id, signal) => send('/requests/' + id, 'GET', null, signal),
  report: data => send('/requests', 'POST', data),
  advance: (id, data) => send('/requests/' + id + '/status', 'PATCH', data),
  cancel: id => send('/requests/' + id, 'DELETE')
};
