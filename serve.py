"""
Dev server that always sends no-cache headers, so editing JS/CSS/HTML
doesn't require hard-refreshing the browser.

  python serve.py            # port 8765
  python serve.py 3000       # custom port
"""
from __future__ import annotations
import http.server
import os
import socketserver
import sys
from pathlib import Path

# Serve from this script's directory regardless of where it's launched from
os.chdir(Path(__file__).resolve().parent)


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Slightly less noisy logging
        sys.stderr.write(f"  {self.address_string()} {fmt % args}\n")


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    with socketserver.TCPServer(("", port), NoCacheHandler) as httpd:
        print(f"ScottySwipes serving on http://localhost:{port}  (no-cache mode)")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nbye")


if __name__ == "__main__":
    main()
