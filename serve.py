#!/usr/bin/env python3
"""Runs Clover Library on PHP's own web server, without Apache.

    python3 serve.py [port]          (on Windows: py -3 serve.py [port])

The app needs PHP and MySQL, so MySQL must be running (start it in the XAMPP
Control Panel). This finds XAMPP's PHP by itself; pass --php C:\\path\\php.exe
to use another one. With Apache running you do not need this at all: go to
http://localhost/arolds-library/ instead.
"""
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
PHPS = [
    os.path.join(os.path.dirname(os.path.dirname(ROOT)), 'php', 'php.exe'),   # xampp\htdocs\arolds-library -> xampp\php\php.exe
    r'C:\xampp\php\php.exe',
    '/Applications/XAMPP/xamppfiles/bin/php',
    '/opt/lampp/bin/php',
    'php',
]


def find_php(args):
    if '--php' in args:
        return args[args.index('--php') + 1]
    for p in PHPS:
        path = p if os.path.isabs(p) else shutil.which(p)
        if path and os.path.exists(path):
            return path
    return None


def main():
    args = sys.argv[1:]
    php = find_php(args)
    if not php:
        sys.exit("PHP was not found. Install XAMPP, or pass --php with the path to php.")
    rest = [a for i, a in enumerate(args) if a != '--php' and (i == 0 or args[i - 1] != '--php')]
    port = int(rest[0]) if rest else 4173
    print("Clover Library is running at http://localhost:%d  (Ctrl+C stops it)" % port, flush=True)
    try:
        subprocess.call([php, '-S', 'localhost:%d' % port, '-t', ROOT], cwd=ROOT)
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
