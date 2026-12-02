"""Contrats du branchement Supabase sans réseau ni données de production."""
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.error import HTTPError

from backend.cloud import (CONTEXT, REVISION, CloudError, SupabaseAccounts, SupabaseClient,
                           SupabaseSources, clear_request_context, create_storage)
from backend.accounts import AccountError, Accounts

UID = "11111111-1111-1111-1111-111111111111"
ENV = {"SUPABASE_URL":"https://fixture.supabase.co","SUPABASE_PUBLISHABLE_KEY":"sb_publishable_fixture", "SUPABASE_SECRET_KEY":"sb_secret_fixture"}


class CloudTests(unittest.TestCase):
    def setUp(self):
        self.directory=tempfile.TemporaryDirectory()
        self.root=Path(self.directory.name)
        self.environment=patch.dict(os.environ,ENV)
        self.environment.start()
        clear_request_context()
        self.client=SupabaseClient(self.root)

    def tearDown(self):
        clear_request_context();self.environment.stop();self.directory.cleanup()

    def test_selection_is_explicit_and_missing_cloud_configuration_never_falls_back(self):
        with patch.dict(os.environ,{"SIGNAL_STORAGE_PROVIDER":"local"}):
            self.assertIs(type(create_storage(self.root)[0]),Accounts)
        with patch.dict(os.environ,{"SIGNAL_STORAGE_PROVIDER":"supabase","SUPABASE_SECRET_KEY":""}):
            with self.assertRaises(RuntimeError): create_storage(self.root)
        self.assertFalse((self.root/'data/private/accounts.json').exists())

    def test_api_keys_and_user_identity_are_separate_and_errors_do_not_expose_body(self):
        response=Mock();response.read.return_value=b'[]';response.__enter__=Mock(return_value=response);response.__exit__=Mock(return_value=False)
        self.client.opener=Mock();self.client.opener.open.return_value=response
        self.client.call('/rest/v1/fsts_watchlist',access='fixture-user-jwt')
        request=self.client.opener.open.call_args.args[0]
        self.assertEqual(request.get_header('Apikey'),'sb_publishable_fixture')
        self.assertEqual(request.get_header('Authorization'),'Bearer fixture-user-jwt')
        self.client.call('/rest/v1/rpc/fsts_read_source_credentials','POST',{'p_user_id':UID},admin=True)
        request=self.client.opener.open.call_args.args[0]
        self.assertEqual(request.get_header('Apikey'),'sb_secret_fixture')
        self.assertIsNone(request.get_header('Authorization'))
        self.client.opener.open.side_effect=HTTPError('https://fixture.supabase.co/rest/v1',409,'private',{},io.BytesIO(b'{"code":"40001","message":"sb_secret_fixture"}'))
        with self.assertRaises(CloudError) as error: self.client.call('/rest/v1/rpc/fsts_save_sources')
        self.assertEqual(error.exception.status,409)
        self.assertNotIn('sb_secret_fixture',str(error.exception))

    def test_confirmation_required_does_not_create_a_false_session_or_local_account(self):
        accounts=SupabaseAccounts(self.root,self.client)
        with patch.object(self.client,'call',return_value={'user':{'id':UID}}):
            token,result=accounts.authenticate({'name':'Fixture test','email':'fixture@example.test','password':'fixture-long-password'},register=True)
        self.assertEqual(token,'');self.assertTrue(result['confirmation_required'])
        self.assertEqual(accounts.sessions,{})
        self.assertFalse(accounts.path.exists())

    def test_login_verifies_identity_and_reads_remote_watchlist(self):
        accounts=SupabaseAccounts(self.root,self.client)
        remote={'id':UID,'email':'fixture@example.test','user_metadata':{'name':'Fixture test'}}
        profile={'user_id':UID,'name':'Fixture test','team':'','created_at':'2026-11-26T00:00:00Z'}
        saved=[{'subject_id':'public-audiobook','note':'Fixture distante simulée uniquement dans ce test','saved_at':'2026-11-26T00:00:00Z'}]
        def transport(path,method='GET',payload=None,**options):
            if path.startswith('/auth/v1/token'): return {'access_token':'fixture-jwt','refresh_token':'fixture-refresh','expires_in':3600,'user':remote}
            if path=='/auth/v1/user': return remote
            if path.startswith('/rest/v1/fsts_profiles?'): return [profile]
            if path.startswith('/rest/v1/fsts_watchlist?'): return saved
            raise AssertionError(path)
        with patch.object(self.client,'call',side_effect=transport):
            token,result=accounts.authenticate({'email':'fixture@example.test','password':'fixture-long-password'})
            self.assertEqual(result['user']['id'],UID.replace('-',''))
            self.assertEqual(result['saved']['public-audiobook']['note'],saved[0]['note'])
            self.assertNotIn('fixture-jwt',json.dumps(result))
            self.assertNotIn('fixture-refresh',json.dumps(result))
            clear_request_context()
            self.assertEqual(accounts.current(token)['user']['name'],'Fixture test')
        self.assertFalse(accounts.path.exists())

    def test_sources_are_owner_scoped_and_revision_checked_without_returning_secrets(self):
        sources=SupabaseSources(self.root,self.client)
        with self.assertRaises(AccountError): sources.read(UID.replace('-',''))
        CONTEXT.set((UID,'fixture-jwt'))
        state={'revision':3,'settings':{'oriane':{'approved':True,'documentation_url':'https://connect.oriane.xyz/rest/docs','last_success_at':None}},'collections':{}}
        def transport(path,method='GET',payload=None,**options):
            if path.endswith('fsts_load_sources'): return json.loads(json.dumps(state))
            if path.endswith('fsts_read_source_credentials'):
                self.assertTrue(options['admin']);self.assertEqual(payload['p_user_id'],UID)
                return {'oriane':'fixture-key-private'}
            if path.endswith('fsts_save_sources'):
                self.assertEqual(payload['p_revision'],3);self.assertEqual(options['access'],'fixture-jwt')
                return 4
            raise AssertionError(path)
        with patch.object(self.client,'call',side_effect=transport):
            view=sources.overview(UID.replace('-',''))
            self.assertTrue(view['items'][0]['credential_present'])
            self.assertNotIn('fixture-key-private',json.dumps(view))
            with self.assertRaises(AccountError): sources.read('2'*32)
            sources.write(UID.replace('-',''),{'settings':state['settings'],'collections':{}})
            self.assertEqual(REVISION.get(),(UID,4))
        self.assertFalse(sources.path(UID.replace('-','')).exists())
