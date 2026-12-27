#!/usr/bin/env python3
"""Make Brave feel like Orbit on a Mac. Brave itself isn't changed, so its updates keep working.

  python3 mac/setup.py            shortcuts and icon
  python3 mac/setup.py --keys     only the shortcuts
  python3 mac/setup.py --icon     only the icon
  python3 mac/setup.py --new      only what hasn't been set up before (what raycast/install.sh runs)
  python3 mac/setup.py --undo     put both back (or with --keys / --icon, just that one)

Shortcuts, set in Brave's own list (brave://settings/system/shortcuts):
  Cmd+S         collapse or expand the vertical tabs
  Cmd+Shift+S   save the page, instead of taking a screenshot
Icon: Brave.app shows Orbit's logo, the same way as pasting a picture into its Get Info window. A Brave update
brings the old one back; Orbit's helper (raycast/install.sh) puts it on again the next time Brave starts.
"""
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.realpath(__file__))
ORBIT = os.path.expanduser("~/.orbit")
BRAVE_DIR = os.environ.get("ORBIT_BRAVE_DIR") or os.path.expanduser(
    "~/Library/Application Support/BraveSoftware/Brave-Browser")
APP = os.environ.get("ORBIT_BRAVE_APP") or next(
    (p for p in ("/Applications/Brave Browser.app", os.path.expanduser("~/Applications/Brave Browser.app"))
     if os.path.isdir(p)), "/Applications/Brave Browser.app")
KEYS_SAVED = os.path.join(ORBIT, "shortcuts-before.json")
LOGO = os.path.join(ORBIT, "app-icon.png")

TOGGLE_TABS = "56215"  # Brave's "Toggle vertical tabs expanded"
SIDEBAR_KEY = "Command+KeyS"
SAVE_KEY = "Command+Shift+KeyS"


def say(text):
    print("  " + text, flush=True)


def write(path, text):
    """Replace a file in one step, so it's never left half written."""
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path))
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)
    if os.path.exists(path):
        shutil.copymode(path, tmp)
    os.replace(tmp, path)


# ---- shortcuts -------------------------------------------------------------------------------------
def new_keys(now, defaults):
    """Brave's shortcut list with ours in it: {command id: [keys]}. None if Brave hasn't written its own list yet."""
    save = next((c for c, keys in defaults.items() if SIDEBAR_KEY in keys), None)
    if not now or save is None:
        return None
    out = {c: [k for k in keys if k not in (SIDEBAR_KEY, SAVE_KEY)] for c, keys in now.items()}
    out.setdefault(TOGGLE_TABS, []).append(SIDEBAR_KEY)
    out.setdefault(save, []).append(SAVE_KEY)
    return out


def profiles():
    return sorted(glob.glob(os.path.join(BRAVE_DIR, "Default", "Preferences"))
                  + glob.glob(os.path.join(BRAVE_DIR, "Profile *", "Preferences")))


def can_read():
    """Asked before Brave is closed: macOS can keep one app out of another's settings."""
    try:
        for path in profiles():
            with open(path, encoding="utf-8"):
                pass
        return True
    except PermissionError:
        say("! macOS won't let this app read Brave's settings, so the shortcuts weren't changed.")
        say("  In System Settings → Privacy & Security, turn on the app you ran this from under App Management.")
        say("  If that isn't enough, turn it on under Full Disk Access too; you can turn that off again afterwards.")
        say("  Then quit that app, open it again and run this again.")
        say("  Or set the two shortcuts yourself in Brave, at brave://settings/system/shortcuts.")
        return False


def keys_done():
    """Every profile has had our shortcuts once. Any you've changed since are yours to keep."""
    try:
        with open(KEYS_SAVED, encoding="utf-8") as f:
            saved = json.load(f)
    except (OSError, ValueError):
        return False
    return all(os.path.basename(os.path.dirname(p)) in saved for p in profiles())


def set_keys(undo=False):
    saved = {}
    if os.path.exists(KEYS_SAVED):
        with open(KEYS_SAVED, encoding="utf-8") as f:
            saved = json.load(f)
    done = skipped = 0
    for path in profiles():
        name = os.path.basename(os.path.dirname(path))
        with open(path, encoding="utf-8") as f:
            prefs = json.load(f)
        brave = prefs.setdefault("brave", {})
        now = brave.get("accelerators")
        if undo:
            before = saved.get(name)
            if not before or not now:
                continue
            ours = {SIDEBAR_KEY, SAVE_KEY}
            # only these two keys go back; anything else you've changed since stays
            keys = {c: [k for k in v if k not in ours] for c, v in now.items()}
            for c, v in before.items():
                keys.setdefault(c, []).extend(k for k in v if k in ours)
        else:
            keys = new_keys(now, brave.get("default_accelerators", {}))
            if keys is None:
                skipped += 1
                continue
            saved.setdefault(name, now)
        brave["accelerators"] = keys
        write(path, json.dumps(prefs, separators=(",", ":")))
        done += 1
    if undo:
        if os.path.exists(KEYS_SAVED):
            os.remove(KEYS_SAVED)
        say("✓ Cmd+S and Cmd+Shift+S are back to how they were" if done else "Shortcuts: nothing to put back")
        return True
    if done:
        write(KEYS_SAVED, json.dumps(saved))
        say("✓ Cmd+S collapses and expands the vertical tabs; Cmd+Shift+S saves the page")
    if skipped or not done:
        say(f"! {skipped or 'No'} Brave profile(s) {'have' if skipped else 'found with'} no shortcut list yet. "
            "Open Brave once, then run this again.")
    return done > 0


# ---- icon ------------------------------------------------------------------------------------------
def has_icon():
    return os.path.exists(os.path.join(APP, "Icon\r"))


def set_icon(undo=False):
    if undo:
        if os.path.exists(LOGO):
            os.remove(LOGO)  # so the helper doesn't put it back
        if not has_icon():
            say("Icon: nothing to put back")
            return True
    else:
        ours = os.path.join(HERE, "..", "icons", "app.png")
        if os.path.exists(ours) and os.path.realpath(ours) != os.path.realpath(LOGO):
            shutil.copyfile(ours, LOGO)
    script = """ObjC.import('AppKit');
function run([app, png]) {
  const image = png ? $.NSImage.alloc.initWithContentsOfFile(png) : $();
  return $.NSWorkspace.sharedWorkspace.setIconForFileOptions(image, app, 0) ? 'ok' : 'no';
}"""
    r = subprocess.run(["osascript", "-l", "JavaScript", "-e", script, APP] + ([] if undo else [LOGO]),
                       capture_output=True, text=True, timeout=120)
    if r.stdout.strip() != "ok" or has_icon() == undo:
        say("! macOS didn't allow Brave's icon to change. Open System Settings → Privacy & Security → App Management,")
        say("  turn on Terminal (or the app you ran this from), then run this again.")
        if r.stderr.strip():
            say("  " + r.stderr.strip())
        return False
    subprocess.run(["touch", APP], capture_output=True)
    subprocess.run(["killall", "Dock"], capture_output=True)  # the Dock keeps old icons until it restarts
    say("✓ Brave has its own icon again" if undo else "✓ Brave shows Orbit's icon")
    return True


# ---- Brave has to be closed while its settings are changed, or it writes the old ones back ----------
def running():
    exe = os.path.join(APP, "Contents/MacOS/Brave Browser")
    return subprocess.run(["pgrep", "-f", "^" + exe.replace(".", r"\.") + "( |$)"], capture_output=True).returncode == 0


def close_brave(yes):
    """True if it was open and is now closed, False if it wasn't open, None if you'd rather not."""
    if not running():
        return False
    if not yes:
        print("Brave has to close for a moment. Your tabs come back when it reopens, but text you've typed and")
        print("not sent is lost, and private windows don't come back.")
        if input("Close Brave now? [y/N] ").strip().lower() not in ("y", "yes"):
            say("Shortcuts left as they are.")
            return None
    # The way the Dock asks an app to quit. Telling Brave directly makes macOS ask permission to control it first.
    script = """ObjC.import('AppKit');
function run([app]) {
  for (const a of $.NSWorkspace.sharedWorkspace.runningApplications.js)
    if (a.bundleURL.js && a.bundleURL.path.js === app) a.terminate;
}"""
    try:
        subprocess.run(["osascript", "-l", "JavaScript", "-e", script, APP], capture_output=True, timeout=30)
    except subprocess.TimeoutExpired:
        pass
    for _ in range(60):
        if not running():
            time.sleep(1)
            return True
        time.sleep(0.5)
    sys.exit("Brave didn't close (it may be asking you something). Quit it yourself, then run this again.")


def main():
    args = set(sys.argv[1:])
    if args - {"--keys", "--icon", "--undo", "--yes", "--new", "--icon-again"}:
        sys.exit(__doc__)
    if sys.platform != "darwin":
        sys.exit("macOS only.")
    os.makedirs(ORBIT, mode=0o700, exist_ok=True)
    if "--icon-again" in args:  # from the helper, after a Brave update
        if os.path.exists(LOGO) and not has_icon():
            set_icon()
        return
    undo = "--undo" in args
    both = not args & {"--keys", "--icon"}
    if not os.path.isdir(APP):
        sys.exit("Brave isn't in your Applications folder.")
    ok = True
    new = "--new" in args
    if (both or "--keys" in args) and not (new and keys_done()):
        ok = can_read()
        was_open = close_brave("--yes" in args) if ok else None
        if was_open is not None:
            try:
                ok = set_keys(undo)
            finally:
                if was_open:
                    subprocess.run(["open", "-a", APP, "--args", "--restore-last-session"])
        else:
            ok = False
    if (both or "--icon" in args) and not (new and has_icon()):
        if not undo:
            shutil.copyfile(os.path.realpath(__file__), os.path.join(ORBIT, "setup.py"))
        ok = set_icon(undo) and ok
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
