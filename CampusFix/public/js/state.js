export const state = {
  user: null, options: null, page: null, afterLogin: 'requests',
  requests: [], current: null, filters: {}, mine: false,
  sort: 'newest', layout: 'grid', loading: true, error: ''
};

export function orderedRequests() {
  const rows = [...state.requests];
  if (state.sort === 'oldest') rows.reverse();
  if (state.sort === 'priority') {
    const rank = state.options.priorities;
    rows.sort((a, b) => rank.indexOf(b.priority) - rank.indexOf(a.priority));
  }
  return rows;
}
