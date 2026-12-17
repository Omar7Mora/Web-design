import { api } from './api.js';
import { state } from './state.js';
import { $, feedback, setupControls, showPage, renderResults, renderDetails } from './render.js';

let pending;
let timer;
$('.skip').onclick = event => {
  event.preventDefault();
  $('#content').focus();
};

function clearErrors() {
  state.error = '';
  document.querySelectorAll('[aria-invalid]').forEach(field => field.removeAttribute('aria-invalid'));
  document.querySelectorAll('.error').forEach(node => { node.textContent = ''; });
  feedback();
}

function showError(error, form) {
  if (error.name === 'AbortError') return;
  state.loading = false;
  state.error = error.status ? error.message : 'Unable to reach CampusFix. Please refresh and try again.';
  if (error.status === 401 && state.user) {
    state.user = null;
    state.afterLogin = location.hash.slice(1);
    location.hash = 'login';
    return;
  }
  feedback();
  if (form && error.errors) {
    for (const [key, message] of Object.entries(error.errors)) {
      form.elements[key].setAttribute('aria-invalid', 'true');
      $('#' + key + '-error').textContent = message;
    }
    form.querySelector('[aria-invalid]').focus();
  } else {
    $('#alert').scrollIntoView({ block: 'center' });
  }
}

async function refreshList() {
  pending?.abort();
  pending = new AbortController();
  const query = { ...state.filters };
  if (state.mine) query.mine = 'true';
  state.loading = true;
  state.error = '';
  $('#results').setAttribute('aria-busy', 'true');
  try {
    state.requests = await api.list(query, pending.signal);
    state.loading = false;
    renderResults();
  } catch (error) {
    showError(error);
  } finally {
    if (!state.loading) $('#results').removeAttribute('aria-busy');
  }
}

async function route() {
  clearTimeout(timer);
  pending?.abort();
  clearErrors();
  let target = location.hash.slice(1) || 'requests';
  if (target === 'login' && state.user) target = 'requests';
  if (!state.user && ['mine', 'report'].includes(target)) {
    state.afterLogin = target;
    target = 'login';
  }
  const match = /^request\/(\d+)$/.exec(target);
  if (match) {
    pending = new AbortController();
    state.loading = true;
    feedback();
    try {
      state.current = await api.details(match[1], pending.signal);
      state.page = 'details';
      renderDetails();
    } catch (error) {
      if (error.name === 'AbortError') return;
      state.page = 'browse';
      await refreshList();
      showError(error);
    }
  } else if (target === 'login' || target === 'report') {
    state.page = target;
    $('#credentials').reset();
  } else {
    state.page = 'browse';
    state.mine = target === 'mine';
    state.afterLogin = 'requests';
    state.loading = false;
    showPage();
    await refreshList();
    return;
  }
  state.loading = false;
  showPage();
}

async function perform(button, action, form) {
  clearErrors();
  button.disabled = true;
  try {
    await action();
  } catch (error) {
    showError(error, form);
  } finally {
    button.disabled = false;
  }
}

function submit(selector, action) {
  const form = $(selector);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    perform(form.querySelector('button'), () => action(data), form);
  });
}

$('#login-link').onclick = () => {
  if (state.page !== 'login') state.afterLogin = location.hash.slice(1) || 'requests';
};
for (const button of document.querySelectorAll('[data-role]')) {
  button.onclick = () => {
    const form = $('#credentials');
    const staff = button.dataset.role === 'staff';
    form.elements.email.value = staff ? 'staff@example.com' : 'student@example.com';
    form.elements.password.value = staff ? 'Staff123!' : 'Student123!';
    form.querySelector('button').focus();
  };
}

submit('#credentials', async data => {
  state.user = await api.login(data);
  $('#credentials').reset();
  const target = state.afterLogin;
  state.afterLogin = 'requests';
  if (location.hash === '#' + target) await route();
  else location.replace('#' + target);
});

$('#logout').onclick = () => perform($('#logout'), async () => {
  await api.logout();
  state.user = null;
  $('#new-request').reset();
  if (location.hash === '#requests') await route();
  else location.hash = 'requests';
});

submit('#new-request', async data => {
  const created = await api.report(data);
  $('#new-request').reset();
  resetFilters();
  location.hash = 'request/' + created.id;
});

submit('#advance', async data => {
  state.current = await api.advance(state.current.id, data);
  renderDetails();
  $('#details h1').setAttribute('tabindex', '-1');
  $('#details h1').focus();
});

const dialog = $('dialog');
$('#cancel').onclick = () => dialog.showModal();
$('#keep').onclick = () => dialog.close();
$('#delete').onclick = () => perform($('#delete'), async () => {
  dialog.close();
  await api.cancel(state.current.id);
  state.current = null;
  location.hash = state.mine ? 'mine' : 'requests';
});

const filters = $('#filters');
function resetFilters() {
  filters.reset();
  state.filters = {};
}
filters.onsubmit = event => {
  event.preventDefault();
  clearTimeout(timer);
  refreshList();
};
filters.oninput = event => {
  state.filters = Object.fromEntries([...new FormData(filters)].filter(([, value]) => value));
  clearTimeout(timer);
  pending?.abort();
  timer = setTimeout(refreshList, event.target.name === 'q' ? 200 : 0);
};
$('#clear').onclick = () => {
  clearTimeout(timer);
  resetFilters();
  filters.elements.q.focus();
  refreshList();
};
$('#sort').onchange = event => {
  state.sort = event.target.value;
  renderResults();
};
$('.views').onclick = event => {
  const button = event.target.closest('button');
  if (!button) return;
  state.layout = button.id;
  renderResults();
};

async function start() {
  lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
  try {
    Object.assign(state, await api.session());
    setupControls();
    window.addEventListener('hashchange', route);
    await route();
  } catch (error) {
    showError(error);
  }
}
start();
