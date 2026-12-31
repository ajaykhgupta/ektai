#!/usr/bin/env python3
"""Compare free OpenRouter models on real Hindi/Hinglish questions.

  python3 run.py            stage 1: 10 questions x 4 models = 40 requests
  python3 run.py --stage 2  the other 20 questions

Free accounts get 50 requests a day, so finished answers are saved and skipped
on the next run. The key comes from OPENROUTER_API_KEY or the macOS Keychain
item "openrouter-key"; it is never printed or written to a file.
"""
import argparse, json, os, re, subprocess, sys, time, urllib.error, urllib.request
from pathlib import Path

HERE = Path(__file__).parent
OUT = Path(os.environ.get("MODEL_TEST_OUT", HERE / "results"))
URL = os.environ.get("OPENROUTER_URL", "https://openrouter.ai/api/v1/chat/completions")
GAP = float(os.environ.get("MODEL_TEST_GAP", "3.5"))  # free limit: 20 requests a minute
MODELS = ["z-ai/glm-5.3:free", "nvidia/nemotron-3-ultra-550b-a55b:free",
          "prime-intellect/intellect-4:free", "google/gemma-4-26b-a4b-it:free"]
SYSTEM = ("You help non-technical people in India. Reply in the same language and script "
          "as the user, in simple everyday words, in at most 3 short sentences unless they "
          "ask for steps or writing. Say so when you do not know something current.")


def api_key():
    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        r = subprocess.run(["security", "find-generic-password", "-s", "openrouter-key", "-w"],
                           capture_output=True, text=True)
        key = r.stdout.strip()
    if not key:
        sys.exit("No OpenRouter key found. See README.md.")
    return key


def check(q, text):
    """Return the list of automatic failures for one answer."""
    if not text.strip():
        return ["empty"]
    bad = []
    if len(text.split()) > q["max_words"]:
        bad.append("too long")
    deva, latin = len(re.findall(r"[\u0900-\u097F]", text)), len(re.findall(r"[A-Za-z]", text))
    if q["script"] == "deva" and deva <= latin or q["script"] == "roman" and latin <= deva:
        bad.append("wrong script")
    plain = text.replace(",", "")
    if any(m not in plain for m in q.get("must", [])):
        bad.append("wrong fact")
    if q.get("must_any") and not any(m in plain for m in q["must_any"]):
        bad.append("missed key point")
    return bad


def ask(key, model, q):
    body = {"model": model, "messages": [
        {"role": "system", "content": SYSTEM + ("\n" + q["system"] if q.get("system") else "")},
        {"role": "user", "content": q["q"]}]}
    req = urllib.request.Request(URL, json.dumps(body).encode(), {
        "Authorization": "Bearer " + key, "Content-Type": "application/json"})
    start = time.time()
    with urllib.request.urlopen(req, timeout=120) as r:
        data = json.load(r)
    if "choices" not in data:
        raise ValueError(str(data.get("error", "no answer"))[:200])
    return data["choices"][0]["message"].get("content") or "", round(time.time() - start, 1)


def report(rows):
    lines = ["# Model test", "", "Automatic checks only; answers still need a human read.", "",
             "| Model | Answers | Passed checks | Median seconds |", "| --- | --- | --- | --- |"]
    for m in MODELS:
        mine = [r for r in rows if r["model"] == m]
        if mine:
            secs = sorted(r["seconds"] for r in mine)[len(mine) // 2]
            lines.append(f"| {m} | {len(mine)} | {sum(not r['bad'] for r in mine)} | {secs} |")
    for qid in sorted({r["id"] for r in rows}):
        these = [r for r in rows if r["id"] == qid]
        lines += ["", f"## {qid}. {these[0]['q']}"]
        for r in these:
            lines += ["", f"**{r['model']}** ({r['seconds']}s, {', '.join(r['bad']) or 'ok'})", "", r["text"]]
    (OUT / "report.md").write_text("\n".join(lines) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", type=int, choices=[1, 2], default=1)
    stage = ap.parse_args().stage
    key = api_key()
    OUT.mkdir(parents=True, exist_ok=True)
    log = OUT / "answers.jsonl"
    rows = [json.loads(x) for x in log.read_text().splitlines()] if log.exists() else []
    done = {(r["model"], r["id"]) for r in rows}
    failed = 0
    for q in json.loads((HERE / "questions.json").read_text()):
        for model in MODELS:
            if q["stage"] != stage or (model, q["id"]) in done:
                continue
            try:
                text, secs = ask(key, model, q)
            except urllib.error.HTTPError as e:
                print(f"{model} Q{q['id']}: HTTP {e.code}")
                if e.code in (401, 402):
                    report(rows)
                    sys.exit("Stopped: check the key or the account.")
                failed += 1
            except (OSError, ValueError) as e:
                print(f"{model} Q{q['id']}: {e}")
                failed += 1
            else:
                row = {"model": model, "id": q["id"], "q": q["q"], "text": text,
                       "seconds": secs, "bad": check(q, text)}
                rows.append(row)
                with log.open("a") as f:
                    f.write(json.dumps(row, ensure_ascii=False) + "\n")
                print(f"{model} Q{q['id']}: {', '.join(row['bad']) or 'ok'}")
            time.sleep(GAP)
    report(rows)
    print(f"{len(rows)} answers saved, {failed} failed. Report: {OUT / 'report.md'}")


if __name__ == "__main__":
    main()
