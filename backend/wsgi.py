"""Entrée WSGI réutilisant les routes existantes, pour hébergement Python HTTPS."""
import io
import os
from email.message import Message
from http import HTTPStatus
from types import SimpleNamespace
from urllib.parse import urlsplit

from .app import Handler, public_origin
from .accounts import AccountError


class WsgiHandler(Handler):
    def __init__(self, environ):
        self.headers = Message()
        for key, value in environ.items():
            if key.startswith("HTTP_"):
                self.headers[key[5:].replace("_", "-")] = value
        for name in ["CONTENT_TYPE", "CONTENT_LENGTH"]:
            if environ.get(name):
                self.headers[name.replace("_", "-")] = environ[name]
        self.path = environ.get("PATH_INFO", "/")
        if environ.get("QUERY_STRING"):
            self.path += "?" + environ["QUERY_STRING"]
        self.command = environ["REQUEST_METHOD"]
        self.client_address = (environ.get("REMOTE_ADDR", "unknown"), 0)
        self.server = SimpleNamespace(server_port=int(environ.get("SERVER_PORT", "80")))
        self.rfile = environ["wsgi.input"]
        self.wfile = io.BytesIO()
        self.status = 500
        self.response_headers = []

    def send_response(self, code, message=None):
        self.status = code

    def send_header(self, name, value):
        self.response_headers.append((name, value))

    def end_headers(self):
        pass


def application(environ, start_response):
    handler = WsgiHandler(environ)
    try:
        origin = public_origin()
        if not origin:
            raise AccountError("L’hébergement exige une origine publique HTTPS configurée.", 503)
        if handler.headers.get("Host", "").casefold() != urlsplit(origin).netloc.casefold():
            raise AccountError("Hôte non autorisé.", 403)
        if handler.command == "GET":
            handler.do_GET()
        elif handler.command == "HEAD":
            handler.do_HEAD()
        elif handler.command == "POST":
            handler.do_POST()
        else:
            handler.send_header("Allow", "GET, HEAD, POST")
            handler.json_response(405, {"error": "Méthode non autorisée."})
    except AccountError as error:
        handler.json_response(error.status, {"error": str(error)})
    start_response(f"{handler.status} {HTTPStatus(handler.status).phrase}", handler.response_headers)
    return [handler.wfile.getvalue()]


if __name__ == "__main__":
    if not public_origin():
        raise SystemExit("Définissez SIGNAL_PUBLIC_ORIGIN avec l’URL HTTPS de l’hébergement.")
    from waitress import serve
    serve(application, host=os.environ.get("SIGNAL_BIND_HOST", "0.0.0.0"),
          port=int(os.environ.get("PORT", "8766")), threads=4,
          max_request_body_size=2_000_000, clear_untrusted_proxy_headers=True)
