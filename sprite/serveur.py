"""Serveur local de Sprite Studio, Python 3.9 ou plus récent."""
import base64
import getpass
import json
import os
from pathlib import Path
import secrets
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import threading
import urllib.error
import urllib.request

ROOT = Path(__file__).parent
LOCK = threading.Lock()
HOST = "127.0.0.1"
MODEL = os.environ.get("SPRITE_IMAGE_MODEL", "gpt-image-1.5")


def generate(key, image, prompt):
    boundary = secrets.token_hex(24)
    parts = []
    fields = {"model": MODEL, "prompt": prompt, "size": "1024x1024",
              "quality": "high", "background": "transparent", "output_format": "png", "n": "1"}
    for field, value in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{field}"\r\n\r\n{value}\r\n'.encode())
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="sprite.png"\r\nContent-Type: image/png\r\n\r\n'.encode())
    parts.extend([image, f'\r\n--{boundary}--\r\n'.encode()])
    request = urllib.request.Request("https://api.openai.com/v1/images/edits", b"".join(parts),
                                     {"Authorization": "Bearer " + key,
                                      "Content-Type": "multipart/form-data; boundary=" + boundary})
    with urllib.request.urlopen(request, timeout=300) as response:
        return json.load(response)["data"][0]["b64_json"]


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, value):
        html = isinstance(value, bytes)
        data = value if html else json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", ("text/html" if html else "application/json") + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data: blob:; frame-ancestors 'none'")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def valid_host(self):
        return self.headers.get("Host") == f"{HOST}:{self.server.server_port}"

    def do_GET(self):
        if not self.valid_host():
            return self.reply(403, {})
        if self.path == "/status":
            return self.reply(200, {"ready": bool(self.server.key)})
        if self.path in ["/", "/studio.html"]:
            return self.reply(200, (ROOT / "studio.html").read_bytes())
        self.reply(404, {})

    def do_POST(self):
        if (not self.valid_host() or self.headers.get("Origin") != f"http://{HOST}:{self.server.server_port}"
                or self.path != "/directions" or self.headers.get("Content-Type") != "application/json"):
            return self.reply(403, {"error": "Requête locale requise."})
        if not self.server.key:
            return self.reply(503, {"error": "Clé OpenAI absente."})
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length < 22000000:
                raise ValueError()
            data = json.loads(self.rfile.read(length))
            image = base64.b64decode(data["image"].removeprefix("data:image/png;base64,"), validate=True)
            prompt = data["prompt"]
            if not image.startswith(b"\x89PNG\r\n\x1a\n") or not isinstance(prompt, str) or not 1 <= len(prompt) <= 3000:
                raise ValueError()
        except (ValueError, KeyError, TypeError, AttributeError):
            return self.reply(400, {"error": "Entrée PNG ou consigne invalide."})
        if not LOCK.acquire(blocking=False):
            return self.reply(409, {"error": "Une génération est déjà en cours."})
        try:
            output = generate(self.server.key, image, prompt)
            self.reply(200, {"png": output})
        except urllib.error.HTTPError as error:
            message = {401: "Clé API refusée.", 403: "Vérifie l’accès de ton compte au modèle.",
                       429: "Quota ou limite de requêtes atteint.", 400: "Vérifie le PNG et le modèle choisi."}
            self.reply(502, {"error": f"OpenAI ({error.code}) · " + message.get(error.code, "Service indisponible.")})
        except (OSError, ValueError, KeyError, IndexError, TypeError):
            self.reply(502, {"error": "Impossible de récupérer l’image. Vérifie la connexion et ton compte avant de réessayer."})
        finally:
            LOCK.release()


if __name__ == "__main__":
    key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not key:
        key = getpass.getpass("Clé API OpenAI (Entrée pour travailler sans IA) > ").strip()
    with ThreadingHTTPServer((HOST, 8765), Handler) as server:
        server.key = key
        print("Ouvre http://127.0.0.1:8765/ dans ton navigateur. Ctrl+C pour arrêter.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
