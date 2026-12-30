# Real job, no key, no internet: aider edits a file and commits it, answered by a stand-in model on this machine.
import json, os, subprocess, sys, tempfile, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
REPLY = "hello.py\n```python\n<<<<<<< SEARCH\nprint('old')\n=======\nprint('new')\n>>>>>>> REPLACE\n```\n"
class H(BaseHTTPRequestHandler):
    def do_POST(self):
        self.rfile.read(int(self.headers['content-length']))
        b = json.dumps({'id': 'x', 'object': 'chat.completion', 'created': 0, 'model': 'stand-in', 'usage': {'prompt_tokens': 1, 'completion_tokens': 1, 'total_tokens': 2},
                        'choices': [{'index': 0, 'finish_reason': 'stop', 'message': {'role': 'assistant', 'content': REPLY}}]}).encode()
        self.send_response(200); self.send_header('content-type', 'application/json'); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
s = HTTPServer(('127.0.0.1', 0), H); threading.Thread(target=s.serve_forever, daemon=True).start()
with tempfile.TemporaryDirectory() as d:
    g = lambda *a: subprocess.run(['git', '-c', 'user.name=t', '-c', 'user.email=t@example.com', *a], cwd=d, check=True, capture_output=True, text=True).stdout
    g('init', '-q'); open(d + '/hello.py', 'w').write("print('old')\n"); g('add', '.'); g('commit', '-qm', 'a')
    env = {**os.environ, 'NO_PROXY': '127.0.0.1', 'no_proxy': '127.0.0.1', 'HOME': d, 'OPENAI_API_BASE': f'http://127.0.0.1:{s.server_port}/v1', 'OPENAI_API_KEY': 'stand-in'}
    r = subprocess.run([os.path.join(os.path.dirname(sys.executable), 'aider'), '--model', 'openai/stand-in', '--no-stream', '--yes-always', '--no-check-update', '--analytics-disable', '--no-show-model-warnings',
                        '--edit-format', 'diff', '--no-gitignore', '--map-tokens', '0', '--no-auto-commits', '--message', 'say new', 'hello.py'], cwd=d, env=env, capture_output=True, text=True, timeout=150)
    ok = open(d + '/hello.py').read() == "print('new')\n"
    print('ok' if ok else (r.stdout + r.stderr)[-800:]); sys.exit(0 if ok else 1)
