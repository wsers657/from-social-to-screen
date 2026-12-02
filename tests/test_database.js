// PostgreSQL en mémoire uniquement : aucune connexion ni donnée QA dans Supabase.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { PGlite } = require('../.tools/postgres/node_modules/@electric-sql/pglite');

(async () => {
  const db = new PGlite();
  const first = '11111111-1111-1111-1111-111111111111';
  const second = '22222222-2222-2222-2222-222222222222';
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to authenticated, service_role;
      grant execute on function auth.uid() to authenticated, service_role;
    `);
    await db.exec(fs.readFileSync(path.resolve(__dirname, '../database/001_accounts_and_watchlist.sql'), 'utf8'));
    await db.query('insert into auth.users(id) values ($1), ($2)', [first, second]);
    async function asUser(id) {
      await db.exec('reset role;');
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
      await db.exec('set role authenticated;');
    }
    const empty = { settings: {}, collections: {} };
    const state = { settings: { oriane: { approved: true, documentation_url: 'https://connect.oriane.xyz/rest/docs', credential: 'fixture-only-private-key' } },
      collections: { ['a'.repeat(32)]: { id: 'a'.repeat(32), query: 'Fixture isolée', category: 'Découverte',
        source: 'oriane', provenance: 'provider_api', simulated: false, records: [] } } };
    await asUser(first);
    await db.query('insert into public.fsts_profiles(user_id,name) values($1,$2)', [first,'Compte A de test']);
    await db.query('insert into public.fsts_watchlist(user_id,subject_id,note) values($1,$2,$3)', [first,'fixture-subject','Note A isolée']);
    assert.equal((await db.query('select public.fsts_save_sources($1::jsonb, $2) as revision', [JSON.stringify(state),0])).rows[0].revision,1);
    const workspace = (await db.query('select public.fsts_load_sources() as data')).rows[0].data;
    assert.equal(workspace.revision,1);
    assert.equal(workspace.collections['a'.repeat(32)].query,'Fixture isolée');
    assert.equal(workspace.settings.oriane.approved,true);
    assert.ok(!JSON.stringify(workspace).includes('fixture-only-private-key'));
    await assert.rejects(db.query('select * from fsts_private.source_credentials'), /permission denied/);
    await assert.rejects(db.query('select public.fsts_read_source_credentials($1)',[first]), /permission denied/);
    await assert.rejects(db.query('select public.fsts_save_sources($1::jsonb,0)',[JSON.stringify(empty)]), /workspace_conflict/);
    assert.equal((await db.query('select public.fsts_load_sources() as data')).rows[0].data.revision,1);
    const invalid = structuredClone(state);
    invalid.settings.oriane.approved = false;
    invalid.collections['a'.repeat(32)].simulated = true;
    await assert.rejects(db.query('select public.fsts_save_sources($1::jsonb,1)',[JSON.stringify(invalid)]), /check constraint/);
    assert.equal((await db.query('select public.fsts_load_sources() as data')).rows[0].data.settings.oriane.approved,true);
    assert.equal((await db.query('select public.fsts_load_sources() as data')).rows[0].data.revision,1);

    await asUser(second);
    assert.equal((await db.query('select * from public.fsts_profiles')).rows.length,0);
    assert.equal((await db.query('select * from public.fsts_watchlist')).rows.length,0);
    assert.equal((await db.query('select * from public.fsts_collections')).rows.length,0);
    assert.equal((await db.query('select * from public.fsts_source_connections')).rows.length,0);
    const otherWorkspace = (await db.query('select public.fsts_load_sources() as data')).rows[0].data;
    assert.deepEqual(otherWorkspace,{revision:0,settings:{},collections:{}});
    await assert.rejects(db.query('insert into public.fsts_watchlist(user_id,subject_id) values($1,$2)',[first,'intrusion']), /row-level security/);
    assert.equal((await db.query('update public.fsts_watchlist set note=$1 where user_id=$2 returning subject_id',['intrusion',first])).rows.length,0);
    await db.query('select public.fsts_save_sources($1::jsonb,0)',[JSON.stringify(empty)]);
    await asUser(first);
    assert.equal((await db.query('select public.fsts_load_sources() as data')).rows[0].data.revision,1);
    assert.equal((await db.query('select note from public.fsts_watchlist')).rows[0].note,'Note A isolée');
    await db.exec('reset role; set role anon;');
    await assert.rejects(db.query('select * from public.fsts_profiles'), /permission denied/);
    await assert.rejects(db.query('select public.fsts_load_sources()'), /permission denied/);

    await db.exec('reset role; set role service_role;');
    const secrets = (await db.query('select public.fsts_read_source_credentials($1) as data',[first])).rows[0].data;
    assert.deepEqual(secrets,{oriane:'fixture-only-private-key'});
    await asUser(first);
    const clear = structuredClone(state); delete clear.settings.oriane.credential;
    await db.query('select public.fsts_save_sources($1::jsonb,1)',[JSON.stringify(clear)]);
    await db.exec('reset role; set role service_role;');
    assert.deepEqual((await db.query('select public.fsts_read_source_credentials($1) as data',[first])).rows[0].data,{});

    await db.exec('reset role;');
    await db.query('delete from auth.users where id=$1',[first]);
    for (const table of ['public.fsts_profiles','public.fsts_watchlist','public.fsts_collections','public.fsts_source_connections','fsts_private.workspace_versions','fsts_private.source_credentials']) {
      assert.equal((await db.query(`select count(*)::int as total from ${table} where user_id=$1`,[first])).rows[0].total,0);
    }
    assert.equal((await db.query('select count(*)::int as total from auth.users where id=$1',[second])).rows[0].total,1);
    console.log(JSON.stringify({schema:'executed on PostgreSQL in memory',owner_isolation:'passed',secrets:'server-only',stale_writes:'refused',failed_write:'rolled back',account_delete:'own data cascaded, other account preserved',remote_applied:false}));
  } finally {
    await db.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
