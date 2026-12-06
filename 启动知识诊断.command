#!/usr/bin/env python3
"""在这台 Mac 打开诊断站，保留相同的浏览器地址和本地记录。"""
import errno
import functools
import http.server
from pathlib import Path
import sys
from urllib.error import URLError
from urllib.request import urlopen
import webbrowser

PROJECT = Path(__file__).resolve().parent
ADDRESS = ("127.0.0.1", 8010)
URL = "http://127.0.0.1:8010/"

def main():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(PROJECT))
    try:
        server = http.server.ThreadingHTTPServer(ADDRESS, handler)
    except OSError as error:
        if error.errno != errno.EADDRINUSE:
            raise
        try:
            with urlopen(URL + "assets/wizard-session.js", timeout=3) as response:
                same_site = response.read() == (PROJECT / "assets/wizard-session.js").read_bytes()
        except (URLError, OSError):
            same_site = False
        if same_site:
            webbrowser.open(URL)
            return 0
        print("8010 端口正被其他程序使用。请先关闭占用此端口的程序，再双击启动。")
        return 1
    with server:
        print("知识诊断已启动   " + URL, flush=True)
        print("请在检测期间保留这个终端窗口。按 Control-C 可停止服务。", flush=True)
        webbrowser.open(URL)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0

if __name__ == "__main__":
    sys.exit(main())
