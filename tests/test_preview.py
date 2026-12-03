"""Routes du site réellement servi, sans exposer les anciens comptes locaux."""
import json
import threading
import unittest
from http.server import ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import Request,urlopen
from backend.app import PreviewHandler,ASSETS


class PreviewTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server=ThreadingHTTPServer(("127.0.0.1",0),PreviewHandler)
        cls.thread=threading.Thread(target=cls.server.serve_forever,daemon=True)
        cls.thread.start();cls.base=f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown();cls.server.server_close();cls.thread.join(timeout=2)

    def test_assets_and_shared_model_are_available(self):
        for path in ASSETS:
            with self.subTest(path=path),urlopen(self.base+path,timeout=3) as response:
                self.assertEqual(response.status,200);self.assertGreater(len(response.read()),0)

    def test_private_paths_and_retired_apis_are_not_exposed(self):
        for path in ["/.env","/.git/config","/README.md","/backend/edge/radar.js","/data/private/accounts.json","/../.env","/api/account","/api/trends","/csv.js"]:
            with self.subTest(path=path),self.assertRaises(HTTPError) as error:
                urlopen(self.base+path,timeout=3)
            self.assertEqual(error.exception.code,404)

    def test_head_and_security_headers(self):
        with urlopen(Request(self.base,method="HEAD"),timeout=3) as response:
            self.assertEqual(response.read(),b"")
            self.assertIn("form-action 'none'",response.headers['Content-Security-Policy'])
            self.assertEqual(response.headers['Cache-Control'],'no-store')
            self.assertEqual(response.headers['X-Content-Type-Options'],'nosniff')

    def test_no_local_signup_or_import_in_current_entrypoint(self):
        for path in ('/api/auth/register', '/api/sources/import-trends'):
            with self.subTest(path=path),self.assertRaises(HTTPError) as error:
                urlopen(Request(self.base+path,data=b'{}',headers={'Content-Type':'application/json'}),timeout=3)
            self.assertEqual(error.exception.code,405)


if __name__=='__main__':unittest.main()
