#!/usr/bin/env python3
"""التحقق الآلي من بنك مسائل ICPC Hub.

بيقرأ ملفات JSON الأربعة، ويجمّع كل حل مرجعي بـ g++ -std=c++17،
وبيشغّله على كل تست كيس ويقارن الناتج بالـ expected_output بالظبط.

طريقة التشغيل:
    python3 data/problems/verify.py

كود الخروج 0 معناه كله سليم. أي فشل بيطبع تفاصيل المسألة والتست.
"""
import json
import os
import subprocess
import sys
import tempfile

BASE = os.path.dirname(os.path.abspath(__file__))
TOPICS = {"Graphs", "DP", "Greedy", "Binary Search", "Data Structures",
          "Strings", "Math", "Number Theory", "Bitmask"}
DIFFS = {"سهل", "متوسط", "صعب"}


def load(name):
    with open(os.path.join(BASE, name), encoding="utf-8") as fh:
        return json.load(fh)


def norm(text):
    lines = [line.rstrip() for line in text.replace("\r\n", "\n").strip("\n").split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines)


def main():
    problems = load("problems.json")
    tests = load("problem_tests.json")
    hints = load("problem_hints.json")
    solutions = load("problem_solutions.json")

    errors = []
    ids = [p["id"] for p in problems]
    slugs = [p["slug"] for p in problems]
    if len(set(ids)) != len(ids):
        errors.append("فيه ids مكررة")
    if len(set(slugs)) != len(slugs):
        errors.append("فيه slugs مكررة")

    by_tests = {}
    for t in tests:
        by_tests.setdefault(t["problem_id"], []).append(t)
    by_hints = {}
    for h in hints:
        by_hints.setdefault(h["problem_id"], []).append(h)
    by_sol = {}
    for s in solutions:
        by_sol.setdefault(s["problem_id"], []).append(s)

    for pid in set(by_tests) | set(by_hints) | set(by_sol):
        if pid not in ids:
            errors.append(f"{pid}: موجود في ملف تاني ومش موجود في problems.json")

    tmp = tempfile.mkdtemp(prefix="icpc-hub-verify-")
    total_tests = 0
    passed = 0
    try:
        for p in problems:
            pid = p["id"]
            if p["topic"] not in TOPICS:
                errors.append(f"{pid}: topic غير معروف ({p['topic']})")
            if p["difficulty"] not in DIFFS:
                errors.append(f"{pid}: difficulty غير معروفة ({p['difficulty']})")
            tlist = by_tests.get(pid, [])
            samples = [t for t in tlist if t["is_sample"]]
            if not (10 <= len(tlist) <= 15):
                errors.append(f"{pid}: عدد التستات {len(tlist)} (المطلوب 10-15)")
            if len(samples) != 2:
                errors.append(f"{pid}: عدد الـ samples {len(samples)} (المطلوب 2)")
            hlist = sorted(by_hints.get(pid, []), key=lambda h: h["level"])
            if [h["level"] for h in hlist] != [1, 2, 3]:
                errors.append(f"{pid}: التلميحات لازم تكون 3 مستويات 1 و2 و3")
            slist = by_sol.get(pid, [])
            if not slist:
                errors.append(f"{pid}: مفيش حل مرجعي")
                continue
            sol = slist[0]
            if sol["language"] != "cpp17":
                errors.append(f"{pid}: لغة الحل {sol['language']} مش cpp17")
            src = os.path.join(tmp, pid + ".cpp")
            exe = os.path.join(tmp, pid)
            with open(src, "w", encoding="utf-8") as fh:
                fh.write(sol["code"])
            build = subprocess.run(
                ["g++", "-std=c++17", "-O2", "-pipe", "-o", exe, src],
                capture_output=True, text=True)
            if build.returncode != 0:
                errors.append(f"{pid}: الحل مش بيتجمّع\n{build.stderr[:600]}")
                continue
            for i, t in enumerate(tlist, 1):
                total_tests += 1
                run = subprocess.run([exe], input=t["input"].encode(),
                                     capture_output=True, timeout=30)
                if run.returncode != 0:
                    errors.append(f"{pid} تست {i}: الحل خرج بكود {run.returncode}")
                    continue
                got = norm(run.stdout.decode())
                want = norm(t["expected_output"])
                if got != want:
                    errors.append(
                        f"{pid} تست {i}: الناتج مختلف\nالمتوقع:\n{want[:300]}\nاللي طلع:\n{got[:300]}")
                else:
                    passed += 1
    finally:
        for name in os.listdir(tmp):
            os.remove(os.path.join(tmp, name))
        os.rmdir(tmp)

    print(f"مسائل: {len(problems)} · تستات: {total_tests} · نجحت: {passed}")
    if errors:
        print(f"فشل: {len(errors)}")
        for e in errors:
            print(" -", e)
        return 1
    print("كله تمام: كل حل مرجعي بيطلع الناتج المتوقع على كل تست.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
