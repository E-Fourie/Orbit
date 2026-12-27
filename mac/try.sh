#!/usr/bin/env bash
# Tries mac/setup.py on a real Brave. For a throwaway Mac (GitHub's): it starts a new Brave profile and presses keys.
set -uo pipefail
cd "$(dirname "$0")/.."
[[ -n "${CI:-}" ]] || { echo "This is for GitHub's Macs: it changes Brave's settings."; exit 1; }
APP="/Applications/Brave Browser.app"
PREFS="$HOME/Library/Application Support/BraveSoftware/Brave-Browser/Default/Preferences"
mkdir -p shots
bad=0
check() { if "${@:2}"; then echo "ok   $1"; else echo "FAIL $1"; bad=1; fi; }
shot() { echo "at $(date +%T): $1"; screencapture -x "shots/$1.png"; }
pref() { python3 -c 'import json,sys
v=json.load(open(sys.argv[1]))
for k in sys.argv[2].split("."): v=v.get(k,{}) if isinstance(v,dict) else {}
print(json.dumps(v))' "$PREFS" "$1"; }
start() { open -a "$APP" --args --no-first-run --no-default-browser-check --load-extension="$PWD" --disable-features=DisableLoadExtensionCommandLineSwitch "$@"; sleep 12; }
# Nothing here talks to Brave by AppleScript: macOS would ask permission, and nobody is there to give it
quit() { osascript -l JavaScript -e 'ObjC.import("AppKit"); for (const a of $.NSRunningApplication.runningApplicationsWithBundleIdentifier("com.brave.Browser").js) a.terminate' >/dev/null; for _ in $(seq 40); do pgrep -xq "Brave Browser" || break; sleep .5; done; sleep 1; }
press() { open -a "$APP"; sleep 1; osascript -e "tell application \"System Events\" to keystroke \"s\" using $1"; sleep 3; }

python3 -m http.server 8123 --directory icons >/dev/null 2>&1 &
trap 'kill %1' EXIT
defaults read "$APP/Contents/Info" CFBundleShortVersionString
codesign --verify "$APP" && echo "signature fine before"

start http://localhost:8123/icon.svg
quit
python3 - "$PREFS" <<'PY'
import json, sys
p = json.load(open(sys.argv[1]))
p["brave"].setdefault("tabs", {})["vertical_tabs_enabled"] = True
json.dump(p, open(sys.argv[1], "w"))
PY
start http://localhost:8123/icon.svg
shot 1-before
python3 mac/setup.py --yes; check "setup finishes" test $? -eq 0
sleep 12
shot 2-after
check "Brave reopened by itself" pgrep -xq "Brave Browser"
was="$(pref brave.tabs.vertical_tabs_collapsed)"
press "command down"; shot 3-cmd-s
press "{command down, shift down}"; shot 4-cmd-shift-s
osascript -e 'tell application "System Events" to key code 53'; sleep 1
quit
now="$(pref brave.tabs.vertical_tabs_collapsed)"
echo "collapsed: $was -> $now"
check "Cmd+S collapsed the tabs" test "$now" = true
python3 - "$PREFS" <<'PY'; check "Brave kept the shortcuts" test $? -eq 0
import json, sys
a = json.load(open(sys.argv[1]))["brave"]["accelerators"]
got = {k: [c for c, v in a.items() if k in v] for k in ("Command+KeyS", "Command+Shift+KeyS")}
print(got)
sys.exit(got != {"Command+KeyS": ["56215"], "Command+Shift+KeyS": ["35004"]})
PY
check "the icon is on" test -e "$APP/Icon"$'\r'
codesign --verify "$APP"; echo "signature check after the icon: $?"
codesign --verify --strict "$APP"; echo "strict signature check after the icon: $?"
spctl -a -vv "$APP" 2>&1 | head -3

# A link from another app, with Orbit loaded
start http://localhost:8123/128.png
sleep 8
open -a "$APP" http://localhost:8123/48.png; sleep 4
shot 5-outside-link
osascript -e 'tell application "System Events" to tell process "Brave Browser" to get {name, size} of every window'
quit
python3 mac/setup.py --undo --yes; check "undo finishes" test $? -eq 0
check "the icon is off" test ! -e "$APP/Icon"$'\r'
start http://localhost:8123/icon.svg
check "Brave still starts" pgrep -xq "Brave Browser"
shot 6-undone
# The pictures again, small, in the log, for anyone who can only read that
for f in shots/*.png; do sips -Z 1000 -s format jpeg -s formatOptions 60 "$f" --out /tmp/s.jpg >/dev/null && echo "SHOT $(basename "$f" .png) $(base64 -i /tmp/s.jpg | tr -d '\n')"; done
exit $bad
