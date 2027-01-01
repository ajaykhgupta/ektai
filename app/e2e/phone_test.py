#!/usr/bin/env python3
"""Use the real APK on an Android emulator the way a person would.

  python3 phone_test.py path/to/app.apk screenshots-folder

Needs one running emulator and adb. It uses no AI account: the key it types is
made up, and the provider refusing it proves the app can reach the internet.
"""
import re, subprocess, sys, time
import xml.etree.ElementTree as ET
from pathlib import Path

APK, SHOTS = sys.argv[1], Path(sys.argv[2])
APP = "com.ektai.app"
SHOTS.mkdir(parents=True, exist_ok=True)


def adb(*args, check=True):
    r = subprocess.run(["adb", *args], capture_output=True, timeout=180)
    if check and r.returncode:
        raise SystemExit(f"adb {' '.join(args)}: {r.stderr.decode()}")
    return r.stdout


def screen():
    """Everything on screen as (words, x, y)."""
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml", check=False)
    try:
        root = ET.fromstring(adb("exec-out", "cat", "/sdcard/ui.xml", check=False))
    except ET.ParseError:
        return []
    found = []
    for n in root.iter("node"):
        x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", n.get("bounds")))
        if x2 > x1 and y2 > y1:
            for words in (n.get("text"), n.get("content-desc"), n.get("hint")):
                if words:
                    found.append((words, (x1 + x2) // 2, (y1 + y2) // 2))
    return found


def shot(name):
    (SHOTS / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p"))


def wait(*options, seconds=40):
    end = time.time() + seconds
    seen = []
    while time.time() < end:
        seen = screen()
        stuck = next((w for w, _, _ in seen if "isn't responding" in w), None)
        if stuck and "Ektai" in stuck:
            shot("failed")
            raise SystemExit(f"FAILED: {stuck}")
        for words, x, y in seen:
            # A slow emulator's own launcher can hang and cover the app: let it catch up.
            if stuck and words == "Wait":
                adb("shell", "input", "tap", str(x), str(y))
            if any(o in words for o in options):
                return words, x, y
        time.sleep(1)
    shot("failed")
    print("On screen:", [w for w, _, _ in seen])
    raise SystemExit(f"FAILED: never saw {' or '.join(options)}")


def tap(words):
    _, x, y = wait(words)
    adb("shell", "input", "tap", str(x), str(y))
    time.sleep(1)


def type_words(words):
    adb("shell", "input", "text", words.replace(" ", "%s"))
    time.sleep(1)


def launch():
    adb("shell", "am", "force-stop", APP)
    adb("shell", "am", "start", "-W", "-n", f"{APP}/.MainActivity")


def close_keyboard():
    # Back closes the keyboard, but would leave the page if none is open.
    if b"mInputShown=true" in adb("shell", "dumpsys", "input_method"):
        adb("shell", "input", "keyevent", "4")
        time.sleep(1)


def scroll_down():
    w, h = map(int, re.findall(r"\d+", adb("shell", "wm", "size").decode())[:2])
    adb("shell", "input", "swipe", str(w // 2), str(h * 3 // 4), str(w // 2), str(h // 4), "300")
    time.sleep(1)


def ok(what):
    print("ok:", what, flush=True)


adb("install", "-r", APK)
adb("logcat", "-c", check=False)
launch()
wait("Ask me anything", seconds=120)
shot("1-first-open")
ok("opens")

tap("How can I sleep better?")
wait("Free answers are not ready yet")
shot("2-question-asked")
ok("a question that cannot be answered is explained")

launch()
wait("You: How can I sleep better?")
wait("was not answered yet")
ok("the chat is still there after closing the app")

tap("Type here")
type_words("Hello from Android")
shot("3-keyboard-open")
tap("Send")
wait("You: Hello from Android")
ok("typing works and the keyboard does not cover Send")
close_keyboard()

tap("Ask by voice")
words, _, _ = wait("record audio", "Asking by voice", "Stop listening", "Listening")
shot("4-voice")
if "record audio" in words:
    tap_denied = wait("Don’t allow", "Don't allow", "Deny", "DENY")
    adb("shell", "input", "tap", str(tap_denied[1]), str(tap_denied[2]))
    wait("Allow the microphone")
    ok("saying no to the microphone is explained")
else:
    ok(f"voice button answers: {words}")

tap("Settings")
wait("Who answers")
tap("Your own API key")
tap("Paste it here")
type_words("made-up-key")
close_keyboard()
if not any(w == "Connect" for w, _, _ in screen()):
    scroll_down()
tap("Connect")
wait("was not accepted", seconds=60)
shot("5-wrong-key")
ok("reaches the provider, and a wrong key is explained")

scroll_down()
tap("हिंदी")
wait("सेटिंग")
shot("6-settings-hindi")
adb("shell", "input", "keyevent", "4")
wait("यहाँ लिखिए")
ok("Hindi works, and the back button returns to the chat")

adb("shell", "settings", "put", "system", "font_scale", "1.5")
launch()
wait("यहाँ लिखिए")
time.sleep(2)
shot("7-large-phone-text")
tap("मुझे क्या याद है")
wait("अभी कुछ नहीं")
shot("8-memory-large-phone-text")
adb("shell", "settings", "put", "system", "font_scale", "1.0")
ok("opens with the phone's own large text")

crashes = adb("logcat", "-d", "-b", "crash", check=False).decode(errors="replace")
if APP in crashes:
    print(crashes[-4000:])
    raise SystemExit("FAILED: the app crashed")
ok("no crashes")
