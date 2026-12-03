// Supabase Edge Function en JavaScript, sans dépendance. Clés uniquement dans Deno.env.
const origins = new Set(['https://wsers657.github.io', 'http://127.0.0.1:8765', 'http://127.0.0.1:8766']);
const refreshCookie = '__Host-fsts-refresh';
const cookieDays = 30;
function cookieHeader(value = '') {
  return `${refreshCookie}=${encodeURIComponent(value)}; Max-Age=${value ? cookieDays * 86400 : 0}; Path=/; Secure; HttpOnly; SameSite=None; Partitioned`;
}
function cookieToken(request) {
  const prefix = refreshCookie + '=';
  const value = request.headers.get('Cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith(prefix));
  try { return value ? decodeURIComponent(value.slice(prefix.length)) : ''; }
  catch { return ''; }
}
class AccountError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
function secret() {
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default;
}
async function upstream(path, { body, token, method } = {}) {
  const key = secret();
  if (!key) throw new AccountError('Le service de compte est indisponible.', 503);
  const response = await fetch(Deno.env.get('SUPABASE_URL') + path, {
    method: method || (body === undefined ? 'GET' : 'POST'), redirect: 'error',
    headers: { apikey: key, 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : key.split('.').length === 3 ? { Authorization: `Bearer ${key}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
  const result = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 429) throw new AccountError('Trop de tentatives. Réessayez plus tard.', 429);
    if (['email_exists', 'user_already_exists'].includes(result.error_code)) throw new AccountError('Impossible de créer ce compte. Essayez de vous connecter.', 409);
    if (['invalid_credentials', 'refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'user_not_found', 'bad_jwt'].includes(result.error_code) || response.status === 401 || response.status === 403) throw new AccountError('Adresse e-mail ou mot de passe incorrect, ou connexion expirée.', 401);
    if (response.status >= 500 || path.startsWith('/rest/')) throw new AccountError('Le service de compte est indisponible. Réessayez.', 503);
    throw new AccountError('Ces informations ne permettent pas de créer ou de connecter le compte. Vérifiez les champs.', 400);
  }
  return result;
}
function publicUser(user) {
  if (!user?.id || !user.email) throw new AccountError('Votre connexion n’a pas pu être vérifiée.', 401);
  // user_metadata sert seulement au nom affiché, jamais à une décision d'autorisation.
  return { id: user.id, email: user.email, name: String(user.user_metadata?.name || 'Utilisateur').slice(0, 80), created_at: user.created_at };
}
function sessionResult(data) {
  if (!data.access_token || !data.refresh_token || !data.expires_in) throw new AccountError('Votre connexion n’a pas pu être vérifiée.', 503);
  return { user: publicUser(data.user), session: {
    access_token: data.access_token, refresh_token: data.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + Number(data.expires_in),
  } };
}
function bearer(request) {
  const value = request.headers.get('Authorization') || '';
  if (!/^Bearer [A-Za-z0-9_.-]{30,4096}$/.test(value)) throw new AccountError('Connectez-vous pour retrouver votre compte.', 401);
  return value.slice(7);
}
async function throttle(action, subject) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret() + '|' + subject));
  const hash = [...new Uint8Array(digest)].map(n => n.toString(16).padStart(2, '0')).join('');
  const allowed = await upstream('/rest/v1/rpc/fsts_auth_gate', { body: { p_action: action, p_subject: hash } });
  if (allowed !== true) throw new AccountError('Trop de tentatives. Réessayez plus tard.', 429);
}
async function payload(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) throw new AccountError('Requête JSON attendue.');
  if (Number(request.headers.get('Content-Length')) > 4096) throw new AccountError('Requête trop volumineuse.', 413);
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > 4096) throw new AccountError('Requête trop volumineuse.', 413);
  let data;
  try { data = JSON.parse(raw); } catch { throw new AccountError('Requête JSON invalide.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new AccountError('Requête JSON invalide.');
  return data;
}
export async function handle(request) {
  const origin = request.headers.get('Origin');
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
  const respond = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (!origins.has(origin)) return respond({ error: 'Origine non autorisée.' }, 403);
  Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Max-Age': '600' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  const action = new URL(request.url).pathname.split('/').at(-1);
  let cookieRefresh = false;
  function signIn(data, persist, status = 200) {
    const result = sessionResult(data);
    headers['Set-Cookie'] = cookieHeader(persist ? result.session.refresh_token : '');
    if (persist) {
      delete result.session.refresh_token;
      result.session.remembered = true;
    }
    return respond(result, status);
  }
  try {
    if (request.method === 'GET' && action === 'me') return respond({ user: publicUser(await upstream('/auth/v1/user', { token: bearer(request) })) });
    if (request.method !== 'POST') return respond({ error: 'Route introuvable.' }, 404);
    if (!['login', 'register', 'refresh', 'logout', 'password'].includes(action)) return respond({ error: 'Route introuvable.' }, 404);
    const data = await payload(request);
    if (action === 'logout') {
      await upstream('/auth/v1/logout?scope=local', { body: {}, token: bearer(request) });
      headers['Set-Cookie'] = cookieHeader();
      return respond({ signed_out: true });
    }
    if (action === 'refresh') {
      cookieRefresh = data.remember === true;
      const refresh_token = cookieRefresh ? cookieToken(request) : data.refresh_token;
      if (typeof refresh_token !== 'string' || refresh_token.length < 8 || refresh_token.length > 2048) throw new AccountError('Votre connexion a expiré.', 401);
      await throttle(action, refresh_token);
      const result = await upstream('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token } });
      return cookieRefresh ? signIn(result, true) : respond(sessionResult(result));
    }
    if (action === 'password') {
      const token = bearer(request);
      const user = publicUser(await upstream('/auth/v1/user', { token }));
      if (typeof data.currentPassword !== 'string' || typeof data.password !== 'string' ||
        [data.currentPassword, data.password].some(value => value.length < 12 || value.length > 128) ||
        data.password === data.currentPassword) throw new AccountError('Choisissez un mot de passe différent, de 12 à 128 caractères.');
      await throttle('login', user.email);
      await upstream('/auth/v1/user', { method: 'PUT', token, body: { current_password: data.currentPassword, password: data.password } });
      await upstream('/rest/v1/rpc/fsts_radar_team_password_done', { body: { p_user: user.id } });
      const result = await upstream('/auth/v1/token?grant_type=password', { body: { email: user.email, password: data.password } });
      return signIn(result, data.remember === true);
    }
    const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AccountError('Renseignez une adresse e-mail valide.');
    if (typeof data.password !== 'string' || data.password.length < 12 || data.password.length > 128) throw new AccountError('Le mot de passe doit contenir entre 12 et 128 caractères.');
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (action === 'register' && (name.length < 2 || name.length > 80)) throw new AccountError('Le nom doit contenir entre 2 et 80 caractères.');
    await throttle(action, email);
    if (action === 'register') {
      // Inscription immédiate : l'adresse n'est pas vérifiée par e-mail, annoncé dans le formulaire.
      await upstream('/auth/v1/admin/users', { body: { email, password: data.password,
        email_confirm: true, user_metadata: { name } } });
    }
    const result = await upstream('/auth/v1/token?grant_type=password', { body: { email, password: data.password } });
    return signIn(result, data.remember === true, action === 'register' ? 201 : 200);
  } catch (error) {
    if (error.status === 401 && (cookieRefresh || action === 'logout')) headers['Set-Cookie'] = cookieHeader();
    return respond({ error: error instanceof AccountError ? error.message : 'Le service de compte est indisponible. Réessayez.' }, error instanceof AccountError ? error.status : 503);
  }
}
Deno.serve(handle);
