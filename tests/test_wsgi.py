"""Entrée d’hébergement : réutilisation des routes et origine HTTPS stricte."""
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend import app
from backend.accounts import Accounts
from backend.sources import Sources
from backend.wsgi import application


class WsgiTests(unittest.TestCase):
    def setUp(self):
        self.directory=tempfile.TemporaryDirectory()
        root=Path(self.directory.name)
        self.overrides=[patch.dict(os.environ,{'SIGNAL_PUBLIC_ORIGIN':'https://signal.example.test'}),
                        patch.object(app,'ACCOUNTS',Accounts(root/'accounts.json')),
                        patch.object(app,'SOURCES',Sources(root))]
        for override in self.overrides: override.start()

    def tearDown(self):
        for override in reversed(self.overrides): override.stop()
        self.directory.cleanup()

    def request(self,path='/',body=None,method=None,**changes):
        raw=json.dumps(body).encode() if body is not None else b''
        environ={'REQUEST_METHOD':method or ('POST' if body is not None else 'GET'),
                 'PATH_INFO':path,'SERVER_PORT':'8080','REMOTE_ADDR':'127.0.0.1',
                 'HTTP_HOST':'signal.example.test','HTTP_ORIGIN':'https://signal.example.test',
                 'CONTENT_TYPE':'application/json','CONTENT_LENGTH':str(len(raw)),
                 'wsgi.input':io.BytesIO(raw),**changes}
        result={}
        def start(status,headers): result.update(status=int(status.split()[0]),headers=dict(headers))
        result['body']=b''.join(application(environ,start))
        return result

    def test_static_and_radar_are_served_through_the_existing_routes(self):
        self.assertEqual(self.request()['status'],200)
        self.assertIn(b'From Social to Screen',self.request()['body'])
        response=self.request('/api/health')
        self.assertEqual(json.loads(response['body']),{'ok':True,'mode':'real_only'})
        response=self.request('/api/trends',QUERY_STRING='period=weekly&query=audio')
        self.assertEqual(json.loads(response['body'])['filtered_count'],1)

    def test_host_and_origin_are_not_taken_from_untrusted_proxy_headers(self):
        response=self.request('/api/health',HTTP_HOST='attacker.example',HTTP_X_FORWARDED_HOST='signal.example.test')
        self.assertEqual(response['status'],403)
        response=self.request('/api/auth/register',body={},HTTP_ORIGIN='https://attacker.example')
        self.assertEqual(response['status'],403)

    def test_cookie_is_secure_and_notes_still_require_csrf(self):
        response=self.request('/api/auth/register',body={'name':'WSGI test','email':'wsgi@example.test','password':'long-wsgi-test-password'})
        self.assertEqual(response['status'],200)
        self.assertIn('; Secure',response['headers']['Set-Cookie'])
        self.assertIn('HttpOnly',response['headers']['Set-Cookie'])
        cookie=response['headers']['Set-Cookie'].split(';')[0]
        response=self.request('/api/saved',body={'trend_id':'public-audiobook'},HTTP_COOKIE=cookie)
        self.assertEqual(response['status'],403)

    def test_missing_or_invalid_https_configuration_fails_closed(self):
        for value in ['', 'http://signal.example.test','https://signal.example.test/other','https://signal.example.test:bad']:
            with patch.dict(os.environ,{'SIGNAL_PUBLIC_ORIGIN':value}):
                self.assertEqual(self.request('/api/health')['status'],503)

    def test_head_and_unsupported_methods(self):
        self.assertEqual(self.request(method='HEAD')['body'],b'')
        response=self.request(method='DELETE')
        self.assertEqual(response['status'],405)
        self.assertEqual(response['headers']['Allow'],'GET, HEAD, POST')
