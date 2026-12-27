#!/usr/bin/env python3
"""Orbit <-> Raycast native-messaging host.

Brave launches this process (via chrome.runtime.connectNative in Orbit's bridge.js) and talks to it
over stdin/stdout using Chrome's native-messaging framing (4-byte length + JSON).

Raycast talks to it over a Unix socket at ~/.orbit/bridge.sock using newline-delimited JSON:

    -> {"rid": 1, "type": "bridgeState"}
    <- {"rid": 1, "ok": true, "data": {...}}

Every other key in a request is passed straight through to the Orbit handler as its arguments
(e.g. {"rid": 2, "type": "switch", "id": "<space id>"}); "rid" is the request id and is the only envelope key.

The socket lives in a 0700 directory and is itself 0600, so only your user can drive the browser.
Only the newest host (newest browser profile to start) owns the socket.
"""
import itertools
import json
import os
import socket
import struct
import subprocess
import sys
import threading

SOCK_DIR = os.environ.get("ORBIT_SOCK_DIR") or os.path.expanduser("~/.orbit")
SOCK_PATH = os.path.join(SOCK_DIR, "bridge.sock")
MAX_TO_BROWSER = 1024 * 1024 - 1024  # Chrome caps host -> extension messages at 1 MB
MAX_LINE = 256 * 1024

out_lock = threading.Lock()
pending = {}  # host id -> (connection, client id)
pending_lock = threading.Lock()
ids = itertools.count(1)
stdin = sys.stdin.buffer
stdout = sys.stdout.buffer


def send_to_browser(obj):
    data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
    if len(data) > MAX_TO_BROWSER:
        raise ValueError("request too large")
    with out_lock:
        stdout.write(struct.pack("=I", len(data)))
        stdout.write(data)
        stdout.flush()


def read_from_browser():
    head = stdin.read(4)
    if len(head) < 4:
        return None
    (n,) = struct.unpack("=I", head)
    body = stdin.read(n)
    if len(body) < n:
        return None
    return json.loads(body.decode("utf-8"))


def reply(conn, client_id, ok, data=None, error=None):
    msg = {"rid": client_id, "ok": ok}
    if ok:
        msg["data"] = data
    else:
        msg["error"] = error
    try:
        conn.sendall((json.dumps(msg, ensure_ascii=False) + "\n").encode("utf-8"))
    except OSError:
        pass


def handle_client(conn):
    buf = b""
    mine = set()
    try:
        while True:
            chunk = conn.recv(65536)
            if not chunk:
                break
            buf += chunk
            if len(buf) > MAX_LINE and b"\n" not in buf:
                break
            while b"\n" in buf:
                line, buf = buf.split(b"\n", 1)
                if not line.strip():
                    continue
                try:
                    req = json.loads(line.decode("utf-8"))
                    client_id = req.get("rid")
                    rtype = req.get("type")
                    if not isinstance(rtype, str):
                        raise ValueError("missing type")
                except (ValueError, AttributeError) as e:
                    reply(conn, None, False, error="bad request: %s" % e)
                    continue
                if rtype == "ping":
                    reply(conn, client_id, True, {"host": True})
                    continue
                hid = next(ids)
                with pending_lock:
                    pending[hid] = (conn, client_id)
                mine.add(hid)
                req["rid"] = hid
                try:
                    send_to_browser(req)
                except Exception as e:  # noqa: BLE001
                    with pending_lock:
                        pending.pop(hid, None)
                    reply(conn, client_id, False, error=str(e))
    finally:
        with pending_lock:
            for hid in mine:
                pending.pop(hid, None)
        try:
            conn.close()
        except OSError:
            pass


def serve():
    os.makedirs(SOCK_DIR, mode=0o700, exist_ok=True)
    os.chmod(SOCK_DIR, 0o700)
    try:
        os.unlink(SOCK_PATH)
    except FileNotFoundError:
        pass
    srv = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    old_umask = os.umask(0o177)
    try:
        srv.bind(SOCK_PATH)
    finally:
        os.umask(old_umask)
    os.chmod(SOCK_PATH, 0o600)
    srv.listen(8)
    ino = os.stat(SOCK_PATH).st_ino

    def loop():
        while True:
            try:
                conn, _ = srv.accept()
            except OSError:
                return
            threading.Thread(target=handle_client, args=(conn,), daemon=True).start()

    threading.Thread(target=loop, daemon=True).start()
    return ino


def cleanup(ino):
    # only remove the socket if a newer host hasn't replaced it
    try:
        if os.stat(SOCK_PATH).st_ino == ino:
            os.unlink(SOCK_PATH)
    except OSError:
        pass


def icon_again():
    """A Brave update brings its old icon back. If you chose Orbit's (mac/setup.py), put it on again."""
    script = os.path.join(SOCK_DIR, "setup.py")
    if sys.platform == "darwin" and os.path.exists(script):
        # Not our stdin or stdout: those belong to Brave
        subprocess.Popen([sys.executable, script, "--icon-again"], stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def main():
    ino = serve()
    icon_again()
    try:
        send_to_browser({"event": "host-ready"})
        while True:
            msg = read_from_browser()
            if msg is None:
                break  # browser closed the port
            hid = msg.get("rid")
            if hid is None:
                continue
            with pending_lock:
                target = pending.pop(hid, None)
            if target:
                conn, client_id = target
                if msg.get("ok"):
                    reply(conn, client_id, True, msg.get("data"))
                else:
                    reply(conn, client_id, False, error=msg.get("error") or "unknown error")
    finally:
        cleanup(ino)


if __name__ == "__main__":
    main()
