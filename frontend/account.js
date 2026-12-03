const base = document.querySelector('meta[name="account-api"]').content;
const storageKey = 'fsts-account-session';
const deviceKey = 'fsts-remember-device';
const $ = id => document.getElementById(id);
let mode = 'login';
let session = null;
export let currentUser = null;
let refreshTimer;
let renewing;
let restoring;
let generation = 0;

function deviceMarker() {
  try { return localStorage.getItem(deviceKey); } catch { return null; }
}
function markDevice(value) {
  try {
    if (value) localStorage.setItem(deviceKey, value);
    else localStorage.removeItem(deviceKey);
  } catch { /* L’onglet reste utilisable quand le stockage est bloqué. */ }
}
function withCookieLock(callback) {
  return navigator.locks ? navigator.locks.request('fsts-account-cookie', callback) : callback();
}

function message(text = '', error = false) {
  $('auth-status').hidden = error || !text;
  $('auth-error').hidden = !error || !text;
  $(error ? 'auth-error' : 'auth-status').textContent = text;
}

function busy(value) {
  $('auth-form').setAttribute('aria-busy', String(value));
  document.querySelectorAll('#account-guest input, #account-guest button, #logout-button').forEach(element => { element.disabled = value; });
  $('auth-submit').textContent = value ? (mode === 'register' ? 'Création…' : 'Connexion…') : (mode === 'register' ? 'Créer un compte' : 'Se connecter');
}

function setMode(value) {
  mode = value;
  const register = mode === 'register';
  for (const id of ['name-label', 'confirmation-label', 'registration-note']) $(id).hidden = !register;
  $('auth-name').required = register;
  $('auth-confirmation').required = register;
  $('auth-password').autocomplete = register ? 'new-password' : 'current-password';
  $('login-tab').setAttribute('aria-pressed', String(!register));
  $('register-tab').setAttribute('aria-pressed', String(register));
  $('auth-confirmation').setCustomValidity('');
  busy(false);
  message();
}

async function call(action, body, token, endpoint = base) {
  let response;
  try {
    response = await fetch(`${endpoint}/${action}`, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: endpoint === base && body !== undefined ? 'include' : 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(endpoint === base ? 20000 : 75000),
    });
  } catch { throw new Error(endpoint === base ? 'Connexion au compte interrompue. Réessayez.' : 'Le service de veille est injoignable ou la collecte a dépassé son délai. Synchronisez votre veille avant de réessayer.'); }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || 'Le service est indisponible. Réessayez.');
    error.status = response.status;
    if (result.workspace) error.workspace = result.workspace;
    throw error;
  }
  return result;
}

function remember(value) {
  session = value;
  try {
    if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
    else sessionStorage.removeItem(storageKey);
  } catch { /* Une session en mémoire reste utilisable si le stockage d'onglet est bloqué. */ }
  clearTimeout(refreshTimer);
  if (session) refreshTimer = setTimeout(restore, Math.max(30000, session.expires_at * 1000 - Date.now() - 60000));
}

function showUser(user) {
  const changed = currentUser?.id !== user?.id;
  currentUser = user || null;
  $('account-member').hidden = !user;
  $('account-guest').hidden = Boolean(user);
  $('member-name').textContent = user ? `Bonjour ${user.name}.` : '';
  $('member-email').textContent = user?.email || '';
  $('header-account').setAttribute('aria-label', user ? `Compte de ${user.name}` : 'Compte');
  if (changed) document.dispatchEvent(new CustomEvent('accountchange', { detail: { user: currentUser } }));
}

function validSession(data) {
  return Boolean(data?.access_token && (data.remembered === true || data.refresh_token) && Number.isFinite(data.expires_at));
}

function clearSession(clearMarker = true) {
  generation++;
  if (clearMarker && (session?.remembered || !session)) markDevice(null);
  remember(null);
  showUser(null);
}

function accept(result, newLogin = false) {
  const data = result.session;
  if (!validSession(data) || !result.user?.id) throw new Error('Connexion impossible à vérifier. Réessayez.');
  if (newLogin) markDevice(data.remembered ? crypto.randomUUID() : null);
  remember(data.remembered ? { ...data, device: deviceMarker() } : data);
  showUser(result.user);
  $('auth-form').reset();
}

async function renew() {
  const version = generation;
  if (renewing?.version === version) return renewing.promise;
  const persist = session?.remembered || (!session && Boolean(deviceMarker()));
  const request = async () => {
    if (generation !== version) throw new Error('La session active a changé.');
    const body = persist ? { remember: true } : { refresh_token: session?.refresh_token };
    const result = await call('refresh', body);
    if (generation !== version) throw new Error('La session active a changé.');
    accept(result);
  };
  const promise = (persist ? withCookieLock(request) : request()).finally(() => {
    if (renewing?.version === version) renewing = null;
  });
  renewing = {version, promise};
  return promise;
}

async function restore() {
  if ((!session && !deviceMarker()) || restoring === generation) return;
  const version = generation;
  restoring = version;
  message('Vérification de votre connexion…');
  busy(true);
  try {
    if (!session || session.expires_at * 1000 < Date.now() + 60000) await renew();
    else {
      const result = await call('me', undefined, session.access_token);
      if (version !== generation) return;
      showUser(result.user);
      remember(session);
    }
    message();
  } catch (error) {
    if (version !== generation) return;
    if (error.status === 401) clearSession();
    message(error.message, true);
  } finally {
    if (restoring === version) { restoring = null; busy(false); }
  }
}

export function initializeAccount() {
  $('login-tab').addEventListener('click', () => setMode('login'));
  $('register-tab').addEventListener('click', () => setMode('register'));
  $('auth-confirmation').addEventListener('input', () => $('auth-confirmation').setCustomValidity(''));
  $('auth-password').addEventListener('input', () => $('auth-confirmation').setCustomValidity(''));
  $('show-password').addEventListener('click', () => {
    const show = $('auth-password').type === 'password';
    $('auth-password').type = show ? 'text' : 'password';
    $('auth-confirmation').type = show ? 'text' : 'password';
    $('show-password').textContent = show ? 'Masquer' : 'Afficher';
    $('show-password').setAttribute('aria-label', show ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    $('show-password').setAttribute('aria-pressed', String(show));
  });
  $('auth-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (mode === 'register' && $('auth-password').value !== $('auth-confirmation').value) {
      $('auth-confirmation').setCustomValidity('Les deux mots de passe doivent être identiques.');
      $('auth-confirmation').reportValidity();
      return;
    }
    const action = mode;
    const payload = { email: $('auth-email').value.trim(), password: $('auth-password').value, remember: $('auth-remember').checked };
    if (action === 'register') payload.name = $('auth-name').value.trim();
    busy(true); message(action === 'register' ? 'Création de votre compte…' : 'Connexion…');
    try {
      const version = ++generation;
      await withCookieLock(async () => {
        const result = await call(action, payload);
        if (version === generation) accept(result, true);
      });
      message(action === 'register' ? 'Votre compte a été créé.' : 'Vous êtes connecté.');
    } catch (error) { message(error.message, true); }
    finally { busy(false); }
  });
  $('logout-button').addEventListener('click', async () => {
    busy(true); message('Déconnexion…');
    try {
      if (session.expires_at * 1000 < Date.now() + 60000) await renew();
      await withCookieLock(() => call('logout', {}, session.access_token));
      clearSession(); setMode('login');
      message('Vous êtes déconnecté.');
    } catch (error) {
      if (error.status === 401) { clearSession(); message('Vous êtes déconnecté.'); }
      else message(error.message, true);
    } finally { busy(false); }
  });
  $('temporary-password').addEventListener('submit', async event => {
    event.preventDefault();
    if (!session || !currentUser) return;
    const form = event.currentTarget;
    const password = $('new-password').value;
    if (password !== $('confirm-new-password').value) { message('Les deux nouveaux mots de passe doivent être identiques.', true); return; }
    const currentPassword = $('current-password').value;
    const version = generation;
    const submit = event.submitter;
    submit.disabled = true;
    try {
      await withCookieLock(async () => {
        const result = await call('password', { currentPassword, password, remember: session.remembered === true }, session.access_token);
        if (version !== generation) return;
        accept(result, true);
        form.reset();
        form.hidden = true;
        message('Ton mot de passe a été modifié.');
        document.dispatchEvent(new Event('permissionsupdate'));
      });
    } catch (error) { if (version === generation) message(error.message, true); }
    finally { submit.disabled = false; }
  });
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey));
    if (validSession(stored) && (!stored.remembered || stored.device === deviceMarker())) session = stored;
  } catch { /* Aucune identité n'est déduite d'une valeur stockée invalide. */ }
  restore();
  window.addEventListener('storage', event => {
    if (event.key !== deviceKey && event.key !== null) return;
    if (session && !session.remembered) return;
    if (session?.remembered || restoring === generation) clearSession(false);
    if (deviceMarker()) restore();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && (!session || session.expires_at * 1000 < Date.now() + 60000)) restore();
  });
}

export async function radarRequest(action, body) {
  if (!session || !currentUser) { location.hash = 'account'; throw new Error('Connectez-vous pour enregistrer votre veille et vos collectes.'); }
  const owner = currentUser.id;
  const version = generation;
  const endpoint = document.querySelector('meta[name="radar-api"]').content;
  try {
    if (session.expires_at * 1000 < Date.now() + 60000) await renew();
    if (currentUser?.id !== owner || generation !== version) throw new Error('Le compte actif a changé. Rechargez votre veille.');
    const result = await call(action, body, session.access_token, endpoint);
    if (currentUser?.id !== owner || generation !== version) throw new Error('Le compte actif a changé. Rechargez votre veille.');
    return result;
  } catch (error) {
    if (currentUser?.id === owner && generation === version) {
      if (error.workspace) document.dispatchEvent(new CustomEvent('workspaceupdate', { detail: { owner, workspace: error.workspace } }));
      if (error.status === 401) clearSession();
    }
    throw error;
  }
}
