"""Petit serveur local de Turbo Readers pour le Mac (visible seulement depuis cet ordinateur).
GET /__check lit la version en ligne. POST /__update télécharge la dernière version depuis GitHub et remplace les fichiers, après vérification."""
import hashlib, http.server, json, os, re, shutil, sys, urllib.request

WEB = sys.argv[1]
PORT = 8777

def get(url):
    with urllib.request.urlopen(url, timeout=20) as r:
        return r.read()

def update():
    local = json.load(open(os.path.join(WEB, 'version.json')))
    base = local['updateUrl']
    remote = json.loads(get(base + 'version.json'))
    if remote['build'] <= local['build']:
        return
    fresh = WEB + '.new'
    shutil.rmtree(fresh, ignore_errors=True)
    os.makedirs(fresh)
    for name, digest in remote['files'].items():
        if not re.fullmatch(r'[A-Za-z0-9._-]+', name):
            raise ValueError(name)
        data = get(base + name + '?b=' + str(remote['build']))
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError('fichier abîmé : ' + name)
        open(os.path.join(fresh, name), 'wb').write(data)
    json.dump(remote, open(os.path.join(fresh, 'version.json'), 'w'))
    old = WEB + '.old'
    shutil.rmtree(old, ignore_errors=True)
    os.rename(WEB, old)
    os.rename(fresh, WEB)
    shutil.rmtree(old, ignore_errors=True)

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=WEB, **k)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def reply(self, text, code=200):
        self.send_response(code)
        self.send_header('Content-Type', 'text/plain')
        self.end_headers()
        self.wfile.write(text.encode())
    def do_GET(self):
        if self.path == '/__ping':
            return self.reply('turbo')
        if self.path == '/__check':
            # Lit la version annoncée sur GitHub (sans rien installer).
            try:
                base = json.load(open(os.path.join(WEB, 'version.json')))['updateUrl']
                data = get(base + 'version.json')
                json.loads(data)
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                return self.wfile.write(data)
            except Exception:
                return self.reply('erreur', 502)
        super().do_GET()
    def do_POST(self):
        if self.path != '/__update':
            return self.reply('', 404)
        try:
            update()
            self.reply('ok')
        except Exception as e:
            self.reply('erreur', 500)
    def log_message(self, *a):
        pass

http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
