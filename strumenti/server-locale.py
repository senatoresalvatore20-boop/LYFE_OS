# Server locale per provare LifeOS sul computer, senza cache del browser.
# Uso (dalla cartella del progetto):  python strumenti/server-locale.py
# Poi apri http://localhost:8642/app/   (i test: http://localhost:8642/test/)

import http.server
import os
import socket
import sys
import threading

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


class ServerIPv6(http.server.ThreadingHTTPServer):
    address_family = socket.AF_INET6


# Solo sul computer (127.0.0.1 e ::1), non sulla rete di casa.
# "localhost" su Windows può voler dire 127.0.0.1 oppure ::1: rispondo su tutti e due.
principale = http.server.ThreadingHTTPServer(('127.0.0.1', PORTA), SenzaCache)
try:
    v6 = ServerIPv6(('::1', PORTA), SenzaCache)
    threading.Thread(target=v6.serve_forever, daemon=True).start()
except OSError:
    pass
print(f'LifeOS: http://localhost:{PORTA}/app/   ·   test: http://localhost:{PORTA}/test/   (Ctrl+C per fermare)', flush=True)
principale.serve_forever()
