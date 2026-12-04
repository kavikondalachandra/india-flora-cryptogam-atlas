"""
Direct Web Deployment Launcher for the
Bharatiya Flora, Algae, Lichen & Fungus Atlas

Binds 0.0.0.0 (localhost, LAN, and cloud PaaS $PORT compatible), serves the
static Atlas directly from /, provides /healthz endpoint, proper caching headers,
and optional --build-dist static bundle export for Netlify / Vercel / GitHub Pages.

Concept & Design by K.S. Chandra, 2026 (kavikondalaschandra@gmail.com)
"""

import argparse
import functools
import http.server
import json
import os
import shutil
import socket
import socketserver
import sys
import webbrowser
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
ATLAS_DIR = ROOT_DIR / "atlas"
DIST_DIR = ROOT_DIR / "dist"


class WebDeployHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        sys.stdout.write(f"[WEB] {self.address_string()} - {format % args}\n")

    def end_headers(self):
        path = self.path.split("?", 1)[0]
        if path.startswith("/assets/photos/"):
            self.send_header("Cache-Control", "public, max-age=86400")
        else:
            self.send_header("Cache-Control", "public, max-age=300")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def do_GET(self):
        if self.path.split("?", 1)[0] == "/healthz":
            body = json.dumps({"status": "ok", "service": "india-flora-cryptogam-atlas"}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


class ReusableThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def get_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"


def bind_server(host: str, preferred_port: int):
    handler = functools.partial(WebDeployHandler, directory=str(ATLAS_DIR))
    try:
        return ReusableThreadingHTTPServer((host, preferred_port), handler)
    except OSError:
        # Fallback to next OS-assigned free port if preferred port is busy
        return ReusableThreadingHTTPServer((host, 0), handler)


def build_static_dist():
    if DIST_DIR.exists():
        shutil.rmtree(DIST_DIR)
    shutil.copytree(ATLAS_DIR, DIST_DIR)
    print(f"Static web deployment bundle exported to: {DIST_DIR}")
    print("Upload the 'dist/' (or 'atlas/') folder directly to Netlify Drop, Vercel, Cloudflare Pages, or GitHub Pages.")


def main():
    env_port = os.environ.get("PORT")
    default_port = int(env_port) if env_port and env_port.isdigit() else 8080
    in_cloud = bool(env_port)

    parser = argparse.ArgumentParser(description="Direct Web Deployment Launcher for Bharatiya Flora & Cryptogam Atlas")
    parser.add_argument("--host", default="0.0.0.0", help="Bind host (default: 0.0.0.0 for web/LAN deployment)")
    parser.add_argument("--port", type=int, default=default_port, help="Port to listen on (defaults to $PORT or 8080)")
    parser.add_argument("--no-open", action="store_true", help="Do not auto-open the web browser")
    parser.add_argument("--build-dist", action="store_true", help="Export static dist/ folder and exit")
    args = parser.parse_args()

    if args.build_dist:
        build_static_dist()
        return

    server = bind_server(args.host, args.port)
    actual_port = server.server_address[1]
    local_url = f"http://127.0.0.1:{actual_port}/"
    lan_ip = get_lan_ip()
    lan_url = f"http://{lan_ip}:{actual_port}/"

    print("=" * 68)
    print("  Bharatiya Flora, Algae, Lichen & Fungus Atlas — Web Deployment Server")
    print("  Concept & Design by K.S. Chandra, 2026 (kavikondalaschandra@gmail.com)")
    print("=" * 68)
    print(f"  Local URL   : {local_url}")
    if lan_ip != "127.0.0.1":
        print(f"  Network URL : {lan_url}")
    print(f"  Healthcheck : {local_url}healthz")
    print(f"  Static Root : {ATLAS_DIR}")
    print("  Press Ctrl+C to stop the web server.")
    print("=" * 68)

    if not args.no_open and not in_cloud:
        webbrowser.open(local_url)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down web server...")
        server.shutdown()


if __name__ == "__main__":
    main()
