// Contrats du serveur de compte + vrai SQL PostgreSQL en mémoire. Aucun compte distant ici.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('../.tools/postgres/node_modules/@electric-sql/pglite');
(async () => {
  let handler;
  globalThis.Deno = { env: { get: key => ({ SUPABASE_URL: 'https://project.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'server-sentinel-key' })[key] }, serve: value => { handler = value; } };
  await import('../backend/edge/accounts.js');
  const originalFetch = globalThis.fetch;
  const calls = [];
  let blocked = false, failure = false, duplicate = false;
  const user = { id: '11111111-1111-1111-1111-111111111111', email: 'qa@example.com', user_metadata: { name: 'QA' }, created_at: '2026-11-27T00:00:00Z' };
  const token = 'a'.repeat(40);
  globalThis.fetch = async (url, options) => {
    const body = options.body ? JSON.parse(options.body) : undefined;
    calls.push({ url, body, headers: options.headers, method: options.method });
    if (failure) throw Error('server-sentinel-key provider internal failure');
    if (url.includes('/rpc/')) return Response.json(!blocked);
    if (url.endsWith('/admin/users')) return duplicate ? Response.json({ error_code: 'email_exists' }, { status: 422 }) : Response.json(user);
    if (url.includes('grant_type=') && body?.password === 'wrong-password-123') return Response.json({ error_code: 'invalid_credentials' }, { status: 400 });
    if (url.includes('grant_type=')) return Response.json({ user, access_token: token, refresh_token: 'refresh-value-123', expires_in: 3600 });
    if (url.endsWith('/user')) return Response.json(user);
    if (url.includes('/logout')) return new Response(null, { status: 204 });
    throw Error('Unexpected provider endpoint');
  };
  async function request(action, body, auth, origin = 'https://wsers657.github.io', method, cookie) {
    return handler(new Request('https://project.supabase.co/functions/v1/accounts/' + action, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { Origin: origin, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(auth ? { Authorization: 'Bearer ' + auth } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }));
  }
  try {
    assert.equal((await request('register', {}, undefined, 'https://external.invalid')).status, 403);
    assert.equal(calls.length, 0);
    assert.equal((await request('me')).status, 401);
    assert.equal((await request('register', { email: 'bad', password: 'short', name: 'QA' })).status, 400);
    assert.equal(calls.length, 0);
    const signup = await request('register', { email: ' QA@EXAMPLE.COM ', password: 'long-password-123', name: ' QA ', user_metadata: { role: 'admin' }, email_confirm: false });
    assert.equal(signup.status, 201);
    const data = await signup.json();
    assert.equal(data.user.name, 'QA'); assert.equal(data.session.access_token, token);
    const create = calls.find(call => call.url.endsWith('/admin/users'));
    assert.deepEqual(create.body, { email: 'qa@example.com', password: 'long-password-123', email_confirm: true, user_metadata: { name: 'QA' } });
    assert.ok(!JSON.stringify(data).includes('server-sentinel-key'));
    assert.equal(signup.headers.get('Cache-Control'), 'no-store');
    assert.equal(signup.headers.get('Access-Control-Allow-Origin'), 'https://wsers657.github.io');
    assert.equal((await request('login', { email: 'qa@example.com', password: 'wrong-password-123' })).status, 401);
    duplicate = true;
    assert.equal((await request('register', { email: 'qa@example.com', password: 'long-password-123', name: 'QA' })).status, 409);
    duplicate = false;
    blocked = true;
    const before = calls.filter(call => call.url.endsWith('/admin/users')).length;
    assert.equal((await request('register', { email: 'qa@example.com', password: 'long-password-123', name: 'QA' })).status, 429);
    assert.equal(calls.filter(call => call.url.endsWith('/admin/users')).length, before);
    blocked = false;
    assert.equal((await request('me', undefined, token)).status, 200);
    assert.equal(calls.at(-1).headers.Authorization, 'Bearer ' + token);
    assert.equal((await request('refresh', { refresh_token: 'refresh-value-123' })).status, 200);
    const persisted = await request('login', { email: 'qa@example.com', password: 'long-password-123', remember: true });
    assert.equal(persisted.status, 200);
    assert.equal(persisted.headers.get('Access-Control-Allow-Credentials'), 'true');
    const setCookie = persisted.headers.get('Set-Cookie');
    assert.match(setCookie, /^__Host-fsts-refresh=refresh-value-123; Max-Age=2592000; Path=\/; Secure; HttpOnly; SameSite=None; Partitioned$/);
    const savedSession = (await persisted.json()).session;
    assert.equal(savedSession.remembered, true);
    assert.equal(savedSession.refresh_token, undefined);
    const cookie = setCookie.split(';')[0];
    const beforeForeign = calls.length;
    assert.equal((await request('refresh', { remember: true }, null, 'https://external.invalid', 'POST', cookie)).status, 403);
    assert.equal(calls.length, beforeForeign);
    assert.equal((await request('refresh', { remember: true })).status, 401);
    const refreshed = await request('refresh', { remember: true }, null, undefined, 'POST', cookie);
    assert.equal(refreshed.status, 200);
    assert.equal((await refreshed.json()).session.refresh_token, undefined);
    assert.equal(calls.at(-1).body.refresh_token, 'refresh-value-123');
    const logout = await request('logout', {}, token, undefined, 'POST', cookie);
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get('Set-Cookie'), /Max-Age=0/);
    assert.ok(calls.at(-1).url.endsWith('logout?scope=local'));
    const change = { currentPassword: 'long-password-123', password: 'a-different-password-456' };
    assert.equal((await request('password', change)).status, 401);
    assert.equal((await request('password', { ...change, password: change.currentPassword }, token)).status, 400);
    assert.equal((await request('password', change, token)).status, 200);
    const changed = calls.find(call => call.url.endsWith('/user') && call.method === 'PUT');
    assert.deepEqual(changed.body, { current_password: change.currentPassword, password: change.password });
    assert.equal(changed.headers.Authorization, 'Bearer ' + token);
    assert.deepEqual(calls.find(call => call.url.endsWith('fsts_radar_team_password_done')).body, { p_user: user.id });
    failure = true;
    const unavailable = await request('login', { email: 'qa@example.com', password: 'long-password-123' });
    assert.equal(unavailable.status, 503); assert.ok(!(await unavailable.text()).includes('server-sentinel-key'));
  } finally { globalThis.fetch = originalFetch; }
  const db = new PGlite();
  try {
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    const migration = fs.readdirSync('database').find(file => file.endsWith('_account_registration_limits.sql'));
    await db.exec(fs.readFileSync('database/' + migration, 'utf8'));
    const privileges = (await db.query(`select
      has_function_privilege('anon','public.fsts_auth_gate(text,text)','execute') as anon,
      has_function_privilege('authenticated','public.fsts_auth_gate(text,text)','execute') as authenticated,
      has_function_privilege('service_role','public.fsts_auth_gate(text,text)','execute') as service,
      has_table_privilege('authenticated','fsts_private.auth_limits','select') as read,
      (select relrowsecurity from pg_class where oid='fsts_private.auth_limits'::regclass) as rls`)).rows[0];
    assert.deepEqual(privileges, { anon: false, authenticated: false, service: true, read: false, rls: true });
    await db.exec('set role service_role');
    for (let n = 0; n < 4; n++) {
      const result = await db.query(`select public.fsts_auth_gate('register', repeat('a',64)) as allowed`);
      assert.equal(result.rows[0].allowed, n < 3);
    }
    await db.exec('reset role');
    // Une fenêtre expirée est réinitialisée ; le quota global ne remplace pas le quota par empreinte.
    await db.exec(`update fsts_private.auth_limits set started_at = now() - interval '16 minutes' where bucket like 'register:aaaa%'`);
    await db.exec('set role service_role');
    assert.equal((await db.query(`select public.fsts_auth_gate('register', repeat('a',64)) as allowed`)).rows[0].allowed, true);
  } finally { await db.close(); }
  console.log('Compte : validation, CORS, secrets, authentification, erreurs et limitations SQL vérifiés.');
})().catch(error => { console.error(error); process.exitCode = 1; });
