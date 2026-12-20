"""Startet das Spiel lokal: http://localhost:8080 (und im WLAN für iPad/iPhone).

Schickt "Cache-Control: no-cache", damit der Browser nach einem Update immer die
neuen Dateien lädt. Ist Port 8080 belegt, wird der nächste freie Port genommen.
"""
import http.server
import os
import socket
import sys
import webbrowser

os.chdir(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass  # kein Protokoll im Fenster


def lan_ip():
    # ermittelt nur die eigene WLAN-Adresse, es wird nichts gesendet
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return None


server = None
for port in range(8080, 8090):
    try:
        server = http.server.ThreadingHTTPServer(("", port), Handler)
        break
    except OSError:
        continue
if server is None:
    print("Kein freier Port gefunden (8080-8089).")
    input("Enter zum Beenden ...")
    sys.exit(1)

url = f"http://localhost:{port}"
print("Eishockey Manager laeuft.")
print(f"  Am PC:            {url}")
ip = lan_ip()
if ip:
    print(f"  iPad/iPhone (gleiches WLAN): http://{ip}:{port}")
print("Dieses Fenster offen lassen. Zum Beenden einfach schliessen.")
if "--no-browser" not in sys.argv:
    webbrowser.open(url)
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
