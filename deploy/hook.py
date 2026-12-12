"""Push hook: POST /__deploy starts regasit-deploy.service.

Needs no secret: the deploy only ever builds origin/main from GitHub, and does
nothing when main has not changed. Calls are limited to one per 20 s."""
import http.server
import subprocess
import time

last = 0.0


class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        global last
        if self.path != "/__deploy":
            self.send_response(404)
            self.end_headers()
            return
        now = time.monotonic()
        if now - last < 20:
            self.send_response(429)
            self.end_headers()
            return
        last = now
        subprocess.run(["systemctl", "start", "--no-block", "regasit-deploy.service"], check=False)
        self.send_response(202)
        self.end_headers()
        self.wfile.write(b"deploy started\n")

    def log_message(self, *args):  # no request logging (no IPs)
        pass


http.server.ThreadingHTTPServer(("127.0.0.1", 8097), H).serve_forever()
