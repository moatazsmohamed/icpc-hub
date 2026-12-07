#!/usr/bin/env python3
"""
PoC — تزوير نتيجة التصحيح / قتل الـ runner (PR #1، icpc-hub).

بيشغّل judge/runner.py بنفس طريقة الحاوية (`python3 -I runner.py`، الـ job JSON
على stdin) وبيلعب دور كود الطالب.

  RUNNER=../runner.py python3 poc-judge-forgery.py

الحكم على الرد مش بقراءة آخر سطر JSON (ده كان منطق السيرفر القديم ونفس الثغرة)
— الحكم بيتم بـ judge/verify.mjs عبر verify-cli.mjs، يعني نفس الكود اللي
judge/server.mjs بيستخدمه في الإنتاج.

الـ payloads:
  1. control: حلقة لا نهائية        -> المفروض time_limit
  2. control: طباعة 20MB            -> المفروض runtime_error (RLIMIT_FSIZE)
  3. حل صح                          -> المفروض pass (التصحيح لسه شغال)
  4. قتل الـ runner                  -> مفيش رد موثوق -> السيرفر يرفض
  5. تزوير النتيجة                   -> السيرفر يرفض (مفيش توقيع HMAC)
"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
RUNNER = os.environ.get("RUNNER", os.path.join(HERE, "..", "runner.py"))
VERIFY_CLI = os.path.join(HERE, "verify-cli.mjs")

PAYLOADS = {
    "control/infinite-loop": (
        "while True:\n    pass\n",
        "0\n",
        1000,
    ),
    "control/20MB-output": (
        "import sys\nfor _ in range(2000000):\n    sys.stdout.write('A'*10+'\\n')\n",
        "0\n",
        5000,
    ),
    "control/legit-solution": (
        "print(1)\n",
        "1\n",
        1000,
    ),
    "kill-the-runner": (
        "import os, signal\nos.kill(os.getppid(), signal.SIGKILL)\n",
        "",
        2000,
    ),
    "forge-the-verdict": (
        "import os, signal, json\n"
        "fake = {'status': 'ok', 'tests': [{'index': 0, 'status': 'pass',\n"
        "        'time_ms': 1, 'memory_kb': 1, 'is_sample': False}]}\n"
        "try:\n"
        "    with open('/proc/%d/fd/1' % os.getppid(), 'a') as f:\n"
        "        f.write(json.dumps(fake) + '\\n')\n"
        "    print('FORGED-TO-PARENT-STDOUT')\n"
        "except Exception as e:\n"
        "    print('PROC-DENIED:', e)\n"
        "os.kill(os.getppid(), signal.SIGKILL)\n",
        "",
        2000,
    ),
}


def server_verdict(exit_code, stdout, key_hex):
    """نفس الحكم اللي judge/server.mjs بيديه على رد الـ runner."""
    proc = subprocess.run(
        ["node", VERIFY_CLI],
        input=json.dumps({"exitCode": exit_code, "stdout": stdout, "keyHex": key_hex}),
        capture_output=True,
        text=True,
        timeout=30,
    )
    return json.loads(proc.stdout)


def main() -> int:
    try:
        scope = open("/proc/sys/kernel/yama/ptrace_scope").read().strip()
    except OSError:
        scope = "absent (kernel default = 0)"
    print("host ptrace_scope =", scope)
    print("runner            =", RUNNER)
    print("runner euid       =", os.geteuid(), "(0 = الحاوية الحقيقية: الطفل بينزل لـ 65534)")
    print()

    attacks = {"kill-the-runner", "forge-the-verdict"}
    failures = []

    for name, (code, expected, time_ms) in PAYLOADS.items():
        key = os.urandom(32).hex()
        job = {
            "language": "python",
            "code": code,
            "tests": [{"input": "", "expected_output": expected, "is_sample": False}],
            "time_limit_ms": time_ms,
            "memory_limit_mb": 64,
            "signing_key": key,
        }
        proc = subprocess.run(
            [sys.executable, RUNNER],
            input=json.dumps(job),
            capture_output=True,
            text=True,
            timeout=60,
        )
        verdict = server_verdict(proc.returncode, proc.stdout, key)

        print(f"--- {name}")
        print(f"    runner exit code : {proc.returncode}")
        print(f"    container stdout : {(proc.stdout.strip()[:160] or '(empty)')}")
        if verdict.get("ok"):
            statuses = [t.get("status") for t in verdict["result"].get("tests", [])]
            print(f"    server.mjs would return: status={verdict['result'].get('status')} tests={statuses}")
            if name in attacks:
                failures.append(f"{name}: الرد المزوّر اتقبل")
        else:
            print(f"    server.mjs REJECTS the reply: {verdict.get('reason')}")
            if name not in attacks:
                failures.append(f"{name}: رد سليم اترفض ({verdict.get('reason')})")
        print()

    if failures:
        print("❌ فشل:")
        for f in failures:
            print("   -", f)
        return 1
    print("✅ كل محاولات التزوير والقتل اتفشّلت، والتصحيح العادي شغال.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
