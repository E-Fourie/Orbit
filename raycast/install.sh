#!/usr/bin/env bash
# One-step setup for Orbit + Raycast, and the file converter (macOS).
#
#   raycast/install.sh               install everything (safe to re-run)
#   raycast/install.sh --host-only   just the native host (skip the Raycast extension)
#   raycast/install.sh --convert-only   just the file converter
#   raycast/install.sh --check       is Orbit reachable from Raycast right now?
#   raycast/install.sh --uninstall   remove the native host
#
# What it does:
#   1. installs the native host into ~/.orbit and registers it with Brave (and Chrome, if present)
#   2. checks that Orbit answers (and opens brave://extensions so you can reload it if not)
#   3. builds the two Raycast extensions (Orbit and Convert Files) and imports them into Raycast
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
ORBIT_DIR="$(cd "$HERE/.." && pwd -P)"
HOST_DIR="$HOME/.orbit"
HOST_NAME="com.orbit.raycast"
SUPPORT="$HOME/Library/Application Support"
BROWSER_DIRS=(
  "BraveSoftware/Brave-Browser"
  "BraveSoftware/Brave-Browser-Beta"
  "BraveSoftware/Brave-Browser-Nightly"
  "Google/Chrome"
)

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
ok() { printf '  \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*"; }
die() { printf '  \033[31m✗\033[0m %s\n' "$*" >&2; exit 1; }

MODE="install"
case "${1:-}" in
  "") ;;
  --host-only) MODE="host" ;;
  --convert-only) MODE="convert" ;;
  --check) MODE="check" ;;
  --uninstall) MODE="uninstall" ;;
  -h|--help) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
  *) die "unknown option: $1 (try --help)" ;;
esac

[[ "$(uname)" == "Darwin" ]] || die "macOS only."

# Ask the bridge for Orbit's state. Prints the number of spaces; fails if Orbit doesn't answer.
check_bridge() {
  "$PY" - "$HOST_DIR/bridge.sock" <<'PYEOF'
import json, socket, sys
try:
    s = socket.socket(socket.AF_UNIX)
    s.settimeout(5)
    s.connect(sys.argv[1])
    s.sendall(b'{"rid":1,"type":"bridgeState"}\n')
    buf = b""
    while b"\n" not in buf:
        chunk = s.recv(65536)
        if not chunk:
            break
        buf += chunk
    msg = json.loads(buf.split(b"\n", 1)[0])
except Exception:
    sys.exit(1)
if not msg.get("ok"):
    sys.exit(1)
print(len(msg["data"]["spaces"]))
PYEOF
}

# A python3 that will still be there next month: the system one first, so conda/pyenv/venv changes don't break the host.
pick_python() {
  local c
  for c in /usr/bin/python3 /opt/homebrew/bin/python3 /usr/local/bin/python3 "$(command -v python3 || true)"; do
    [[ -n "$c" && -x "$c" ]] || continue
    # /usr/bin/python3 is a stub until the Command Line Tools are installed; don't trigger their install dialog
    if [[ "$c" == /usr/bin/python3 ]] && ! xcode-select -p >/dev/null 2>&1; then continue; fi
    "$c" -c 'import sys; sys.exit(sys.version_info < (3, 6))' 2>/dev/null && { echo "$c"; return; }
  done
}

PY="$(pick_python)"
[[ -n "$PY" ]] || die "python3 not found. Install it with: xcode-select --install"

# ---------------------------------------------------------------------------------------------------
if [[ "$MODE" == "uninstall" ]]; then
  bold "Removing the Orbit native host"
  for d in "${BROWSER_DIRS[@]}"; do
    f="$SUPPORT/$d/NativeMessagingHosts/$HOST_NAME.json"
    [[ -f "$f" ]] && rm -f "$f" && ok "unregistered from $d"
  done
  rm -f "$HOST_DIR/orbit-host" "$HOST_DIR/orbit_host.py" "$HOST_DIR/convert-test.log"
  rmdir "$HOST_DIR" 2>/dev/null || true
  ok "removed $HOST_DIR"
  echo "To remove the Raycast commands: Raycast → Settings → Extensions → Orbit (and Convert Files) → Uninstall."
  exit 0
fi

if [[ "$MODE" == "check" ]]; then
  if n="$(check_bridge)"; then ok "Orbit is connected ($n spaces)."; exit 0; fi
  die "Orbit isn't answering. Is Brave open? Try reloading Orbit at brave://extensions."
fi

if [[ "$MODE" != "convert" ]]; then
# 1. native host ----------------------------------------------------------------------------------
bold "1/3  Native host"
grep -q '"nativeMessaging"' "$ORBIT_DIR/manifest.json" && grep -q "importScripts('bridge.js')" "$ORBIT_DIR/background.js" \
  || die "$ORBIT_DIR doesn't look like an Orbit checkout with the Raycast bridge (bridge.js)."

mkdir -p "$HOST_DIR" && chmod 700 "$HOST_DIR"
cp "$HERE/host/orbit_host.py" "$HOST_DIR/orbit_host.py"
cat > "$HOST_DIR/orbit-host" <<WRAP
#!/bin/sh
exec "$PY" "$HOST_DIR/orbit_host.py"
WRAP
chmod 755 "$HOST_DIR/orbit-host" "$HOST_DIR/orbit_host.py"
ok "host installed in ~/.orbit (python: $PY)"

# An unpacked extension's ID is derived from its folder path, so it's known even before Orbit is loaded.
EXT_ID="${ORBIT_EXTENSION_ID:-$("$PY" -c '
import hashlib, sys
h = hashlib.sha256(sys.argv[1].encode()).hexdigest()[:32]
print("".join(chr(97 + int(c, 16)) for c in h))' "$ORBIT_DIR")}"
[[ "$EXT_ID" =~ ^[a-p]{32}$ ]] || die "bad extension id: $EXT_ID"

registered=0
for d in "${BROWSER_DIRS[@]}"; do
  base="$SUPPORT/$d"
  # always register for stable Brave; others only if installed
  [[ -d "$base" || "$d" == "BraveSoftware/Brave-Browser" ]] || continue
  mkdir -p "$base/NativeMessagingHosts"
  cat > "$base/NativeMessagingHosts/$HOST_NAME.json" <<JSON
{
  "name": "$HOST_NAME",
  "description": "Orbit to Raycast bridge",
  "path": "$HOST_DIR/orbit-host",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://$EXT_ID/"]
}
JSON
  registered=$((registered + 1))
done
ok "registered with $registered browser(s) for Orbit at $ORBIT_DIR (id $EXT_ID)"

# 2. is Orbit talking to it? -----------------------------------------------------------------------
bold "2/3  Connecting to Orbit"
if n="$(check_bridge)"; then
  ok "Orbit is connected ($n spaces)."
else
  warn "Orbit isn't connected yet."
  echo "     In Brave: load Orbit from $ORBIT_DIR at brave://extensions if it isn't there,"
  echo "     then click its reload button (and accept the new permission if asked)."
  open -a "Brave Browser" "brave://extensions" 2>/dev/null || true
  if [[ -t 0 ]]; then
    skip=0
    trap 'skip=1' INT
    for ((i = 1; i <= 90 && !skip; i++)); do
      printf '\r     waiting for Orbit… %ss (Ctrl-C to skip) ' "$((i * 2))"
      sleep 2 || true
      if n="$(check_bridge)"; then printf '\r'; ok "Orbit is connected ($n spaces).                      "; break; fi
    done
    trap - INT
    echo
    check_bridge >/dev/null || warn "Still not connected. Run raycast/install.sh --check after reloading Orbit."
  fi
fi

[[ "$MODE" == "host" ]] && { echo; bold "Done (host only)."; exit 0; }
fi

# 3. Raycast extensions ----------------------------------------------------------------------------
bold "3/3  Raycast extensions"
[[ -d /Applications/Raycast.app ]] || warn "Raycast.app not found in /Applications; install it from raycast.com first."

# The Raycast CLI needs Node 22+. Use the first one we can find (PATH, nvm, Homebrew).
node_ok() { [[ -x "$1" ]] && "$1" -e 'process.exit(parseInt(process.versions.node) >= 22 ? 0 : 1)' 2>/dev/null; }
NODE=""
for c in "$(command -v node || true)" \
         $(ls -d "$HOME"/.nvm/versions/node/v*/bin/node 2>/dev/null | sort -rV) \
         /opt/homebrew/bin/node /opt/homebrew/opt/node@22/bin/node /usr/local/bin/node /usr/local/opt/node@22/bin/node; do
  if node_ok "$c"; then NODE="$c"; break; fi
done
[[ -n "$NODE" ]] || die "Node.js 22 or newer is required for the Raycast CLI (found: $(node -v 2>/dev/null || echo none)). Install it with: brew install node"
export PATH="$(dirname "$NODE"):$PATH"
ok "using Node $(node -v) ($NODE)"

# Build one extension and bring it into Raycast. $1 is its folder, $2 the name it has in Raycast.
import_extension() {
  cd "$HERE/$1"
  npm install --no-audit --no-fund --loglevel=error
  if [[ "$1" == convert ]]; then
    npm run -s helper || die "Couldn't build the converter. Update Apple's tools with: xcode-select --install"
    ok "converter built for this Mac"
    if npm run -s selftest > "$HOST_DIR/convert-test.log" 2>&1; then ok "test conversions all worked"
    else warn "some test conversions failed (the rest still work):"; grep '^✗' "$HOST_DIR/convert-test.log" | sed 's/^/     /' || true; fi
  fi
  npx --no-install ray build -e dist -o "$(mktemp -d)" >/dev/null
  ok "$2 builds"
  echo
  echo "     Importing $2 into Raycast. When it says it's ready, press Ctrl-C here to carry on;"
  echo "     the extension stays installed."
  echo
  trap ':' INT # Ctrl-C stops ray develop, not this script
  npx --no-install ray develop || true
  trap - INT
  echo
}
mkdir -p "$HOST_DIR" && chmod 700 "$HOST_DIR"
SWIFT=1
xcode-select -p >/dev/null 2>&1 || SWIFT=0
[[ "$MODE" == "convert" ]] || import_extension extension "Orbit"
if [[ "$SWIFT" == 1 ]]; then import_extension convert "Convert Files"
else warn "Convert Files needs Apple's command line tools: run xcode-select --install, then raycast/install.sh --convert-only"; fi

bold "All set. Three things worth doing in Raycast → Settings → Extensions:"
echo "  1. Orbit: give it a hotkey, so one press searches Brave from any app."
echo "  2. Fallback Commands (Raycast's root search → Manage Fallback Commands): turn on Orbit, so anything"
echo "     you type in Raycast can go straight to your tabs or the web."
echo "  3. Convert File: give it a hotkey too. Click files in Finder first."
echo "  Check Orbit's connection any time with: raycast/install.sh --check"
