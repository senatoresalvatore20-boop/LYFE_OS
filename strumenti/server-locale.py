# Server locale per provare LifeOS sul computer, senza cache del browser.
# Uso (dalla cartella del progetto):  python strumenti/server-locale.py
# Poi apri http://localhost:8642/app/   (i test: http://localhost:8642/test/)

import http.server
import os
import sys

PORTA = int(sys.argv[1]) if len(sys.argv) > 1 else 8642
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))


class SenzaCache(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript',
        '.json': 'application/json',
        '.svg': 'image/svg+xml',
        '.webmanifest': 'application/manifest+json',
    }

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


http.server.ThreadingHTTPServer(('127.0.0.1', PORTA), SenzaCache).serve_forever()
