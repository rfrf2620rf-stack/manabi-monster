# 家の Wi-Fi でタブレットから開くための かんたんサーバー。
# ファイルを書きかえたら、タブレットで再読みこみするだけで新しいものが出るように、
# ブラウザに「とっておかないで」と伝える（Cache-Control: no-cache）。
#   python tools/serve.py [ポート番号]
import http.server
import os
import socket
import sys
import time

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript',
        '.mjs': 'text/javascript',
        '.webmanifest': 'application/manifest+json',
        '.mp3': 'audio/mpeg',
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, *args):
        pass  # 1 回ずつの記録は出さない


class Server(http.server.ThreadingHTTPServer):
    # Windows では これが True だと 同じポートで 2 つ うごいてしまうので とめる
    allow_reuse_address = False


def already_running():
    try:
        with socket.create_connection(('127.0.0.1', PORT), timeout=1):
            return True
    except OSError:
        return False


if __name__ == '__main__':
    # PC の起動時（スタートアップ）と ショートカットの 両方から うごかしても だいじょうぶなように
    if already_running():
        print(f'まなびモンスターは もう うごいています: http://localhost:{PORT}')
        time.sleep(4)
        sys.exit(0)
    with Server(('0.0.0.0', PORT), Handler) as httpd:
        print(f'まなびモンスター: http://localhost:{PORT}  （とめるときは Ctrl + C）')
        httpd.serve_forever()
