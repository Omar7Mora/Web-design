import { state, orderedRequests } from './state.js';

export const $ = selector => document.querySelector(selector);

const symbols = {
  'Air Conditioning': ['snowflake', 'blue'],
  Plumbing: ['droplets', 'teal'],
  'IT & Equipment': ['monitor', 'purple'],
  Electrical: ['zap', 'amber'],
  Furniture: ['armchair', 'rose'],
  Cleaning: ['sparkles', 'green'],
  Other: ['wrench', 'blue']
};

export function setupControls() {
  const options = state.options;
  for (const [key, choices] of Object.entries({
    category: options.categories, status: options.statuses, building: options.buildings, priority: options.priorities
  })) {
    for (const select of document.querySelectorAll(`#filters [name="${key}"], #new-request [name="${key}"]`)) {
      for (const choice of choices) select.add(new Option(choice, choice));
    }
  }
  const report = $('#new-request').elements;
  for (const [field, [min, max]] of Object.entries(options.lengths)) {
    report[field].minLength = min;
    report[field].maxLength = max;
  }
  report.room.pattern = options.roomPattern;
  $('#advance').elements.note.maxLength = options.maxNote;
  $('#filters').elements.q.maxLength = options.maxSearch;
}

export function feedback() {
  $('#alert').textContent = state.error;
  $('#loading').hidden = !state.loading;
}

export function showPage() {
  const { user, page, mine, afterLogin } = state;
  for (const section of document.querySelectorAll('main > section')) {
    section.hidden = section.id !== page;
  }
  $('#login-link').hidden = $('#campus').hidden = Boolean(user);
  $('#logout').hidden = $('#identity').hidden = !user;
  $('#identity').replaceChildren();
  if (user) {
    const name = document.createElement('span');
    name.textContent = user.name + ' · ';
    $('#identity').append(name, user.role === 'staff' ? 'Facility staff' : 'Student');
  }
  for (const link of document.querySelectorAll('nav a')) link.removeAttribute('aria-current');
  if (page === 'browse' || page === 'details') {
    $(mine ? '#mine-link' : '#all-link').setAttribute('aria-current', 'page');
  }
  $('#login-intro').textContent = afterLogin === 'report' ? 'Log in to report a problem.'
    : afterLogin === 'mine' ? 'Log in to see your requests.' : 'Use your CampusFix account to continue.';
  $('#browse h1').textContent = mine ? 'My requests' : 'Maintenance requests';
  $('#browse .hero p').textContent = mine ? 'Keep track of the issues you’ve reported.' : 'Report and track maintenance issues across campus.';
  $('#back-link').href = mine ? '#mine' : '#requests';
  document.title = $('#' + page + ' h1').textContent + ' · CampusFix';
  feedback();
  if (location.hash) $('#content').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function badge(element, status) {
  element.textContent = status;
  element.dataset.status = status;
}

function priority(element, value) {
  element.querySelector('span').textContent = value + ' priority';
  element.dataset.priority = value;
}

function place(item) {
  return `${item.building}  ·  Room ${item.room}`;
}

function date(iso) {
  return new Date(iso).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
}

function age(iso) {
  const minutes = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + ' min ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + ' hr ago';
  const days = Math.floor(minutes / 1440);
  return days === 1 ? '1 day ago' : days + ' days ago';
}

function card(item) {
  const link = $('#card').content.firstElementChild.cloneNode(true);
  link.href = '#request/' + item.id;
  const [icon, tone] = symbols[item.category] ?? symbols.Other;
  const symbol = link.querySelector('.symbol');
  symbol.classList.add(tone);
  const graphic = document.createElement('i');
  graphic.dataset.lucide = icon;
  symbol.append(graphic);
  link.querySelector('.name').textContent = item.category;
  link.querySelector('h3').textContent = item.title;
  link.querySelector('.place span').textContent = place(item);
  badge(link.querySelector('.badge'), item.status);
  priority(link.querySelector('.priority'), item.priority);
  const time = link.querySelector('time');
  time.dateTime = item.created_at;
  time.title = date(item.created_at);
  time.textContent = age(item.created_at);
  return link;
}

export function renderResults() {
  const { layout, filters, requests, mine } = state;
  const filtered = Object.keys(filters).length > 0;
  $('#scope').textContent = filtered ? 'Search results' : mine ? 'My requests' : 'All requests';
  $('#count').textContent = requests.length;
  $('#clear').hidden = !filtered;
  $('#empty').hidden = requests.length > 0;
  $('#empty-message').textContent = filtered ? 'Try another search or clear your filters.' : 'Use Report a problem to submit a request.';
  $('#results').className = layout;
  $('#grid').setAttribute('aria-pressed', layout === 'grid');
  $('#list').setAttribute('aria-pressed', layout === 'list');
  $('#results').replaceChildren(...orderedRequests().map(card));
  lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
  feedback();
}

function historyItem(change) {
  const item = document.createElement('li');
  const status = document.createElement('strong');
  status.textContent = change.new_status;
  const by = document.createElement('div');
  by.textContent = change.actor + ' · ' + date(change.changed_at);
  item.append(status, by);
  if (change.note) {
    const note = document.createElement('p');
    note.textContent = change.note;
    item.append(note);
  }
  return item;
}

export function renderDetails() {
  const { current, user, options } = state;
  $('#details h1').textContent = current.title;
  $('#reference').textContent = 'Request #' + current.id;
  badge($('#details .badge'), current.status);
  $('#location').textContent = place(current);
  $('#type').textContent = current.category;
  priority($('#details .priority'), current.priority);
  $('#description').textContent = current.description;
  $('#history').replaceChildren(...current.history.map(historyItem));
  $('#cancel').hidden = user?.id !== current.created_by || current.status !== 'Open';
  const next = options.statuses[options.statuses.indexOf(current.status) + 1];
  const form = $('#advance');
  form.hidden = user?.role !== 'staff' || !next;
  form.reset();
  if (!form.hidden) {
    form.elements.status.replaceChildren(new Option(next, next));
    $('#note-label').textContent = next === 'Resolved'
      ? 'Resolution note (at least ' + options.minResolution + ' characters)' : 'Staff note (optional)';
    form.elements.note.required = next === 'Resolved';
  }
}
