"""
Cross-Platform User-Friendly Launcher for the
Bharatiya Flora, Algae, Lichen & Fungus Atlas

Serves the interactive web Atlas on localhost (cross-platform on Windows, macOS, Linux),
provides a colorful Tkinter control window, one-click browser launch, and live
dataset/photo re-verification.

Concept & Design by K.S. Chandra, 2026 (kavikondalaschandra@gmail.com)
"""

import argparse
import functools
import http.server
import json
import os
import platform
import socketserver
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
ATLAS_DIR = ROOT_DIR / "atlas"
DATA_FILE = ATLAS_DIR / "data" / "species_atlas.json"
BUILD_SCRIPT = ROOT_DIR / "scripts" / "build_atlas_dataset.py"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


def start_server(port: int = 0):
    handler = functools.partial(QuietHandler, directory=str(ATLAS_DIR))
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    actual_port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, actual_port


def read_stats():
    if not DATA_FILE.exists():
        return {"total_species": 0, "with_local_photo": 0}
    try:
        data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
        stats = data.get("stats") or {}
        return {
            "total_species": data.get("total_species", len(data.get("species", []))),
            "with_local_photo": stats.get("with_local_photo", 0),
        }
    except Exception:
        return {"total_species": 0, "with_local_photo": 0}


def open_folder(path: Path):
    system = platform.system()
    if system == "Windows":
        os.startfile(str(path))
    elif system == "Darwin":
        subprocess.Popen(["open", str(path)])
    else:
        subprocess.Popen(["xdg-open", str(path)])


def run_gui(port: int = 0, auto_open: bool = True):
    try:
        import tkinter as tk
        from tkinter import messagebox
    except ImportError:
        print("Tkinter not available; launching in headless mode.")
        run_headless(port, auto_open=auto_open)
        return

    server, actual_port = start_server(port)
    atlas_url = f"http://127.0.0.1:{actual_port}/index.html"

    root = tk.Tk()
    root.title("Bharatiya Flora & Cryptogam Atlas — Launcher")
    root.geometry("620x490")
    root.resizable(False, False)
    root.configure(bg="#f4f7f4")

    # Header Banner
    header = tk.Frame(root, bg="#065f46", height=110)
    header.pack(fill="x")
    header.pack_propagate(False)

    tk.Label(
        header,
        text="🇮🇳 Bharatiya Flora, Algae, Lichen & Fungus Atlas",
        font=("Segoe UI", 15, "bold"),
        bg="#065f46",
        fg="#ffffff",
    ).pack(pady=(18, 4))

    tk.Label(
        header,
        text="Mainland India • Himalayas • Andaman & Nicobar • Lakshadweep Islands",
        font=("Segoe UI", 10),
        bg="#065f46",
        fg="#d1fae5",
    ).pack()

    tk.Label(
        header,
        text="ESRI Satellite & Terrain (API-Key-Free)  |  BSI • FSI • ICFRE • IIFM • WIHG • MoEFCC",
        font=("Segoe UI", 9, "bold"),
        bg="#065f46",
        fg="#fde68a",
    ).pack(pady=(4, 0))

    # Body Card
    body = tk.Frame(root, bg="#ffffff", bd=1, relief="solid")
    body.pack(fill="both", expand=True, padx=20, pady=16)

    stats = read_stats()
    status_var = tk.StringVar(
        value=f"Server running at {atlas_url}\nCataloged Taxa: {stats['total_species']}  |  Cached Local Photos: {stats['with_local_photo']}"
    )

    tk.Label(
        body,
        textvariable=status_var,
        font=("Segoe UI", 10),
        bg="#ecfdf5",
        fg="#065f46",
        pady=12,
        padx=12,
        justify="center",
    ).pack(fill="x", padx=16, pady=(16, 12))

    def launch_browser():
        webbrowser.open(atlas_url)

    def refresh_dataset():
        btn_refresh.config(state="disabled", text="⏳ Refreshing Photos & GBIF...")
        status_var.set("Running scripts/build_atlas_dataset.py... Please wait (~45s).")

        def worker():
            try:
                subprocess.run([sys.executable, str(BUILD_SCRIPT)], check=True)
                new_stats = read_stats()
                root.after(
                    0,
                    lambda: status_var.set(
                        f"Refresh Complete! Server running at {atlas_url}\n"
                        f"Cataloged Taxa: {new_stats['total_species']}  |  Cached Local Photos: {new_stats['with_local_photo']}"
                    ),
                )
            except Exception as exc:
                root.after(0, lambda: messagebox.showerror("Refresh Failed", str(exc)))
            finally:
                root.after(0, lambda: btn_refresh.config(state="normal", text="🔄 Refresh / Verify Photos & GBIF Data"))

        threading.Thread(target=worker, daemon=True).start()

    btn_launch = tk.Button(
        body,
        text="🚀 Launch Interactive Atlas in Browser",
        font=("Segoe UI", 12, "bold"),
        bg="#059669",
        fg="#ffffff",
        activebackground="#047857",
        activeforeground="#ffffff",
        relief="flat",
        cursor="hand2",
        pady=10,
        command=launch_browser,
    )
    btn_launch.pack(fill="x", padx=28, pady=(4, 8))

    btn_refresh = tk.Button(
        body,
        text="🔄 Refresh / Verify Photos & GBIF Data",
        font=("Segoe UI", 10, "bold"),
        bg="#0891b2",
        fg="#ffffff",
        activebackground="#0e7490",
        activeforeground="#ffffff",
        relief="flat",
        cursor="hand2",
        pady=7,
        command=refresh_dataset,
    )
    btn_refresh.pack(fill="x", padx=28, pady=4)

    def build_web_dist():
        try:
            subprocess.run([sys.executable, str(ROOT_DIR / "web_deploy_launcher.py"), "--build-dist"], check=True)
            messagebox.showinfo(
                "Web Deployment Bundle Ready",
                f"Static web deployment bundle exported to:\n{ROOT_DIR / 'dist'}\n\n"
                "You can also open Index.html directly in any browser or run web_deploy_launcher.py for direct LAN/cloud web serving."
            )
        except Exception as exc:
            messagebox.showerror("Build Failed", str(exc))

    tk.Button(
        body,
        text="🌐 Export Static Web Deployment Bundle (dist/)",
        font=("Segoe UI", 10, "bold"),
        bg="#4f46e5",
        fg="#ffffff",
        activebackground="#4338ca",
        activeforeground="#ffffff",
        relief="flat",
        cursor="hand2",
        pady=7,
        command=build_web_dist,
    ).pack(fill="x", padx=28, pady=4)

    row_btns = tk.Frame(body, bg="#ffffff")
    row_btns.pack(fill="x", padx=28, pady=6)

    tk.Button(
        row_btns,
        text="📂 Open Data Folder",
        font=("Segoe UI", 9, "bold"),
        bg="#fef3c7",
        fg="#92400e",
        relief="flat",
        cursor="hand2",
        pady=6,
        command=lambda: open_folder(ATLAS_DIR / "data"),
    ).pack(side="left", expand=True, fill="x", padx=(0, 6))

    def on_close():
        server.shutdown()
        root.destroy()

    tk.Button(
        row_btns,
        text="✖ Stop Server & Exit",
        font=("Segoe UI", 9, "bold"),
        bg="#ffe4e6",
        fg="#9f1239",
        relief="flat",
        cursor="hand2",
        pady=6,
        command=on_close,
    ).pack(side="right", expand=True, fill="x", padx=(6, 0))

    # Footer Attribution
    tk.Label(
        root,
        text="Concept & Design by K.S. Chandra, 2026  •  kavikondalaschandra@gmail.com",
        font=("Segoe UI", 9, "bold"),
        bg="#f4f7f4",
        fg="#3a5248",
    ).pack(pady=(0, 10))

    root.protocol("WM_DELETE_WINDOW", on_close)

    if auto_open:
        root.after(450, launch_browser)

    root.mainloop()


def run_headless(port: int = 8765, auto_open: bool = True):
    server, actual_port = start_server(port)
    url = f"http://127.0.0.1:{actual_port}/index.html"
    print(f"Bharatiya Flora & Cryptogam Atlas running at: {url}")
    print("Concept & Design by K.S. Chandra, 2026 (kavikondalaschandra@gmail.com)")
    print("Press Ctrl+C to stop.")
    if auto_open:
        webbrowser.open(url)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        server.shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Bharatiya Flora & Cryptogam Atlas Launcher")
    parser.add_argument("--port", type=int, default=0, help="Local HTTP port (0 = auto free port)")
    parser.add_argument("--headless", action="store_true", help="Run server without Tkinter GUI")
    parser.add_argument("--no-open", action="store_true", help="Do not auto-open web browser")
    args = parser.parse_args()

    if args.headless:
        run_headless(port=args.port or 8765, auto_open=not args.no_open)
    else:
        run_gui(port=args.port, auto_open=not args.no_open)
