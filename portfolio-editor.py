#!/usr/bin/env python3
"""Serve the static portfolio and save editor changes directly into this folder."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import argparse, base64, hashlib, json, os, re, secrets, tempfile, threading, webbrowser

ROOT = Path(__file__).resolve().parent
TOKEN = secrets.token_urlsafe(32)
MAX_BODY = 100 * 1024 * 1024
LOCK = threading.Lock()
ALLOWED = re.compile(r"^(?:index\.html|photography\.html|resume\.pdf|projects/(?:[a-z0-9][a-z0-9-]{0,80}\.html|w124-log\.js))$")
def target(name):
    if not isinstance(name, str) or not ALLOWED.fullmatch(name) or name == "projects/w124-editor.html":
        raise ValueError("This file is outside the editable portfolio content.")
    p = ROOT / name
    if not p.parent.is_dir() or p.is_symlink() or p.resolve().parent != p.parent.resolve() or not p.resolve().is_relative_to(ROOT):
        raise ValueError("Unsafe or missing destination folder.")
    return p
def digest(data): return hashlib.sha256(data).hexdigest()
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs): super().__init__(*args, directory=str(ROOT), **kwargs)
    def permitted_host(self):
        return self.headers.get("Host") in (f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}")
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()
    def reply(self, status, payload):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if not self.permitted_host(): self.send_error(403); return
        path = urlsplit(self.path).path
        if path == "/__editor/status":
            if self.headers.get("Sec-Fetch-Site") == "cross-site": self.send_error(403); return
            self.reply(200,{"localEditor":True,"token":TOKEN,"folder":ROOT.name})
            return
        if any(part.startswith(".") for part in path.split("/") if part) or path.startswith("/__editor/"):
            self.send_error(404); return
        super().do_GET()
    def do_POST(self):
        if not self.permitted_host() or self.path != "/__editor/save":
            self.send_error(403); return
        expected_origin = "http://" + self.headers["Host"]
        if self.headers.get("Origin") != expected_origin or self.headers.get("X-Editor-Token") != TOKEN or not self.headers.get("Content-Type","").startswith("application/json"):
            self.send_error(403); return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_BODY: raise ValueError("Save exceeds the 100 MB request limit.")
            payload = json.loads(self.rfile.read(size))
            files = payload.get("files")
            if not isinstance(files,list) or not files or len(files) > 100: raise ValueError("No valid files to save.")
            with LOCK:
                checked = []
                seen = set()
                for item in files:
                    name = item["path"]
                    p = target(name)
                    if name in seen: raise ValueError("Duplicate filename.")
                    seen.add(name)
                    before = p.read_bytes() if p.exists() else None
                    if (digest(before) if before is not None else None) != item.get("expected"):
                        self.reply(409,{"error":f"{name} changed outside the editor. Reload before saving."});return
                    data = base64.b64decode(item["base64"],validate=True)
                    if name.endswith(".pdf") and not data.startswith(b"%PDF-"): raise ValueError("Invalid PDF.")
                    if name.endswith(".html") and b"<html" not in data[:4096].lower(): raise ValueError("Invalid HTML document.")
                    if name.endswith("w124-log.js"):
                        decoded = data.decode("utf-8")
                        match = re.search(r"window\.W124_LOG\s*=\s*(\[.*\])\s*;\s*$",decoded,re.S)
                        if not match or not isinstance(json.loads(match.group(1)),list): raise ValueError("Invalid W124 journal.")
                    checked.append((name,p,data))
                staged=[];saved=[]
                try:
                    for name,p,data in checked:
                        with tempfile.NamedTemporaryFile(dir=p.parent,prefix=".editor-",delete=False) as f:
                            f.write(data); f.flush(); os.fsync(f.fileno()); temp=Path(f.name)
                        staged.append((name,p,temp))
                        os.chmod(temp, p.stat().st_mode & 0o777 if p.exists() else 0o644)
                    for name,p,temp in staged:
                        os.replace(temp,p);saved.append(name)
                except OSError as ex:
                    self.reply(500,{"error":f"Save interrupted: {ex}","saved":saved});return
                finally:
                    for _,_,temp in staged:
                        if temp.exists(): temp.unlink()
                self.reply(200,{"saved":saved})
        except (ValueError,KeyError,TypeError,UnicodeError,json.JSONDecodeError) as ex:
            self.reply(400,{"error":str(ex)})
        except OSError as ex:
            self.reply(500,{"error":str(ex)})
if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port",type=int,default=8765)
    parser.add_argument("--no-browser",action="store_true")
    args=parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1",args.port),Handler) as server:
        url=f"http://127.0.0.1:{server.server_port}/editor.html"
        print(f"Portfolio editor: {url}\nSaving writes directly into: {ROOT}\nPress Ctrl+C to stop.",flush=True)
        if not args.no_browser: webbrowser.open(url)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
