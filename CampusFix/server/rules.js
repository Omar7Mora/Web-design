const options = {
  buildings: ['Building A', 'Building B', 'Building C', 'Building D', 'Library', 'Sports Center', 'Student Center'],
  categories: ['Air Conditioning', 'Plumbing', 'IT & Equipment', 'Electrical', 'Furniture', 'Cleaning', 'Other'],
  priorities: ['Low', 'Medium', 'High'],
  statuses: ['Open', 'In Progress', 'Resolved'],
  roomPattern: '[A-Za-z0-9][A-Za-z0-9 \\-]{0,19}',
  lengths: { title: [5, 90], description: [10, 1500] },
  maxNote: 1000,
  minResolution: 10,
  maxSearch: 100
};

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateRequest(body) {
  const errors = {};
  const data = {};
  for (const [key, [min, max]] of Object.entries(options.lengths)) {
    data[key] = clean(body[key]);
    if (data[key].length < min || data[key].length > max) {
      errors[key] = `Enter between ${min} and ${max} characters.`;
    }
  }
  data.room = clean(body.room);
  if (!new RegExp(`^${options.roomPattern}$`).test(data.room)) {
    errors.room = 'Use 1–20 characters. Start with a letter or number and use letters, numbers, spaces or hyphens.';
  }
  for (const [key, choices] of Object.entries({
    building: options.buildings, category: options.categories, priority: options.priorities
  })) {
    data[key] = clean(body[key]);
    if (!choices.includes(data[key])) errors[key] = `Select a valid ${key}.`;
  }
  return { data, errors };
}

function validFilters(query) {
  const choices = {
    building: options.buildings, category: options.categories, status: options.statuses, mine: ['true']
  };
  return Object.entries(query).every(([key, value]) => {
    if (key === 'q') return typeof value === 'string' && value.length <= options.maxSearch;
    return Object.hasOwn(choices, key) && choices[key].includes(value);
  });
}

module.exports = { options, clean, validateRequest, validFilters };
