#!/usr/bin/env python3
"""
runner.py — اللي بيشتغل جوه الـ container المعزول.

بيقرأ job JSON من stdin:
  {language, code, tests:[{input, expected_output, is_sample}], time_limit_ms, memory_limit_mb}

وبيكتب نتيجة JSON على stdout:
  {status: ok|compilation_error|internal_error, compile_output, tests:[...]}

مبادئ مهمة:
  • مفيش شبكة: الـ container نفسه بيتشغّل بـ --network none.
  • حدود على مستوى العملية كمان (RLIMIT_CPU / RLIMIT_AS / RLIMIT_FSIZE / NPROC)
    عشان لو حصلت مشكلة في إعدادات الحاوية، العملية نفسها تفضل محدودة.
  • بيانات التستات المخفية ما بتخرجش من هنا: بنقارن جوه الـ container،
    واللي بيرجع للسيرفر حالة "نجح/فشل" بس. تفاصيل الاختلاف بترجع للعينات فقط.
  • المخرجات بتتكتب في ملف بحجم محدود (مش في الذاكرة) عشان حل بيطبع ملايين
    السطور ما يوقّعش الـ runner.
"""

import base64
import hashlib
import hmac
import json
import os
import resource
import shutil
import signal
import subprocess
import sys
import time

WORK = "/tmp/judge"          # ملفات المصدر — ملك الـ runner (root)، الطفل بيقرا بس
BUILD = "/tmp/build"          # مخرجات الكومبايلر — الطفل محتاج يكتب فيها
MAX_OUTPUT_BYTES = 8 * 1024 * 1024
PREVIEW_CHARS = 300
MAX_TESTS = 60
REPLY_VERSION = 1

# الطفل بيتنفّذ بنفس مستخدم الـ runner لأن الحاوية كلها بتشتغل أصلاً بمستخدم
# غير root (65534) — مفيش صلاحية setuid جوه الحاوية خالص (--cap-drop ALL
# ومفيش --cap-add). الحماية من تزوير الرد جاية من حاجتين تانيتين:
#   1) PR_SET_DUMPABLE=0 على الـ runner → /proc/<runner> ملك root، فالطفل مش
#      قادر يقرا الذاكرة ولا يكتب على fd/1 بتاعه.
#   2) الرد موقّع HMAC بمفتاح في ذاكرة الـ runner بس؛ لو الطفل قتله، مفيش رد
#      موقّع أصلاً والسيرفر بيرفض. (وده أسوأ حالة: التسليم يفشل، مش ينجح.)
# راجع docs/security.md بند 1.
SANDBOX_UID = 65534
SANDBOX_GID = 65534

# علامات إن العملية ماتت بسبب الذاكرة (مش كل لغة بتموت بنفس الإشارة)
MEMORY_MARKERS = (
    "MemoryError",
    "std::bad_alloc",
    "bad_alloc",
    "OutOfMemoryError",
    "Cannot allocate memory",
    "Cannot allocate memory",
)


def looks_like_oom(stderr: str) -> bool:
    return any(marker in stderr for marker in MEMORY_MARKERS)


def norm(text: str) -> str:
    """نفس تطبيع السيرفر: مسافات وأسطر جديدة متكافئة."""
    return " ".join(text.replace("\r\n", "\n").replace("\r", "\n").split())


def limit_setter(cpu_seconds: int, mem_mb: int, use_as_limit: bool):
    def _apply():
        os.setsid()
        resource.setrlimit(resource.RLIMIT_CPU, (cpu_seconds, cpu_seconds + 1))
        resource.setrlimit(resource.RLIMIT_FSIZE, (MAX_OUTPUT_BYTES, MAX_OUTPUT_BYTES))
        resource.setrlimit(resource.RLIMIT_NPROC, (64, 64))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        if use_as_limit and mem_mb:
            limit = mem_mb * 1024 * 1024
            resource.setrlimit(resource.RLIMIT_AS, (limit, limit))
        # ننزل بالطفل لو إحنا root (سيناريو تشغيل قديم). في الحاوية الحالية
        # الـ runner أصلًا 65534 فالسطور دي بتتخطى، والطفل بياخد نفس المستخدم.
        if os.geteuid() == 0:
            os.setgroups([])
            os.setgid(SANDBOX_GID)
            os.setuid(SANDBOX_UID)

    return _apply


def harden_self() -> None:
    """يمنع أي عملية تانية (حتى لو بنفس المستخدم) من قراءة ذاكرة الـ runner.

    طبقة إضافية فوق فصل المستخدمين: PR_SET_DUMPABLE = 0 بيخلي /proc/<pid>
    بتاع الـ runner مملوك لـ root، فمفيش وصول لـ /proc/<pid>/fd ولا mem.
    """
    try:
        import ctypes

        libc = ctypes.CDLL("libc.so.6", use_errno=True)
        PR_SET_DUMPABLE = 4
        libc.prctl(PR_SET_DUMPABLE, 0, 0, 0, 0)
    except Exception:  # noqa: BLE001 — مش حرج: فصل المستخدمين هو الضمانة
        pass


def signing_key(job: dict):
    """مفتاح التوقيع جاي جوه الـ job على stdin — مش في env ولا في ملف."""
    key = job.get("signing_key")
    if not isinstance(key, str) or len(key) != 64:
        return None
    try:
        return bytes.fromhex(key)
    except ValueError:
        return None


def emit(payload: dict, key) -> None:
    """بيطبع سطر واحد موقّع. شكل السطر متطابق مع judge/verify.mjs."""
    body = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    line = {"v": REPLY_VERSION, "body": base64.b64encode(body).decode("ascii")}
    if key is not None:
        line["sig"] = hmac.new(key, body, hashlib.sha256).hexdigest()
    sys.stdout.write(json.dumps(line, sort_keys=True) + "\n")
    sys.stdout.flush()


def read_limited(path: str) -> str:
    try:
        with open(path, "rb") as fh:
            data = fh.read(MAX_OUTPUT_BYTES)
        return data.decode("utf-8", errors="replace")
    except FileNotFoundError:
        return ""


def run_process(cmd, stdin_data: str, time_limit_ms: int, mem_mb: int, use_as_limit: bool):
    """بيرجع (status, time_ms, memory_kb, stdout, stderr).

    بنستخدم os.wait4 بدل proc.wait عشان ناخد rusage *بتاع العملية دي*
    بالتحديد. لو استخدمنا RUSAGE_CHILDREN هنجيب أقصى استهلاك لكل العمليات
    اللي اتشغلت قبلها — يعني ذاكرة الكومبايلر هتظهر على إنها ذاكرة الحل.
    """
    out_path = os.path.join(WORK, "stdout.txt")
    err_path = os.path.join(WORK, "stderr.txt")
    env = {
        "PATH": "/usr/local/bin:/usr/bin:/bin",
        "HOME": "/tmp",
        "TMPDIR": "/tmp",
        "LANG": "C.UTF-8",
        "PYTHONIOENCODING": "utf-8",
    }

    started = time.monotonic()
    with open(out_path, "wb") as out, open(err_path, "wb") as err:
        proc = subprocess.Popen(
            cmd,
            stdin=subprocess.PIPE,
            stdout=out,
            stderr=err,
            cwd=WORK,
            env=env,
            preexec_fn=limit_setter(max(1, int(time_limit_ms / 1000) + 1), mem_mb, use_as_limit),
        )
        try:
            if stdin_data:
                proc.stdin.write(stdin_data.encode("utf-8", errors="replace"))
            proc.stdin.close()
        except (BrokenPipeError, ValueError):
            pass

        deadline = started + max(0.2, time_limit_ms / 1000.0 + 0.3)
        timed_out = False
        status_info = None
        while True:
            try:
                pid, wait_status, rusage = os.wait4(proc.pid, os.WNOHANG)
            except ChildProcessError:
                pid, wait_status, rusage = proc.pid, 0, None
                break
            if pid != 0:
                status_info = (wait_status, rusage)
                break
            if time.monotonic() > deadline:
                timed_out = True
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                try:
                    _, wait_status, rusage = os.wait4(proc.pid, 0)
                    status_info = (wait_status, rusage)
                except ChildProcessError:
                    status_info = (0, None)
                break
            time.sleep(0.003)

    elapsed_ms = int((time.monotonic() - started) * 1000)
    wait_status, rusage = status_info or (0, None)
    # نبلّغ Popen إن العملية خلصت (وإلا بيطلع ResourceWarning)
    try:
        proc.returncode = os.waitstatus_to_exitcode(wait_status) if wait_status else 0
    except Exception:  # noqa: BLE001
        proc.returncode = 0

    memory_kb = int(rusage.ru_maxrss) if rusage is not None else 0
    returncode = proc.returncode
    stdout = read_limited(out_path)
    stderr = read_limited(err_path)

    if timed_out:
        return "time_limit", elapsed_ms, memory_kb, stdout, stderr
    if returncode == -signal.SIGXFSZ:
        return "runtime_error", elapsed_ms, memory_kb, stdout, stderr  # تعدى حد المخرجات
    if returncode < 0:
        sig = -returncode
        if sig in (signal.SIGKILL, signal.SIGSEGV) and memory_kb >= mem_mb * 1024 * 0.95:
            return "memory_limit", elapsed_ms, memory_kb, stdout, stderr
        return "runtime_error", elapsed_ms, memory_kb, stdout, stderr
    if returncode != 0:
        if looks_like_oom(stderr):
            return "memory_limit", elapsed_ms, memory_kb, stdout, stderr
        return "runtime_error", elapsed_ms, memory_kb, stdout, stderr
    return "ok", elapsed_ms, memory_kb, stdout, stderr


def compile_source(language: str, code: str, mem_mb: int):
    """بيرجع (ok, message)."""
    if language == "cpp":
        src = os.path.join(WORK, "main.cpp")
        with open(src, "w", encoding="utf-8") as fh:
            fh.write(code)
        cmd = ["g++", "-O2", "-std=c++17", "-pipe", "-o", os.path.join(BUILD, "prog"), src]
        status, _, _, out, err = run_process(cmd, "", 20000, max(mem_mb, 512), False)
        return status == "ok", (err or out)[:4000]

    if language == "python":
        src = os.path.join(WORK, "main.py")
        with open(src, "w", encoding="utf-8") as fh:
            fh.write(code)
        # كومبايل بس للتحقق من الـ syntax (مفيش ملف ناتج)
        check = ["python3", "-I", "-c", "import sys;compile(open(sys.argv[1],encoding='utf-8').read(),sys.argv[1],'exec')", src]
        status, _, _, out, err = run_process(check, "", 10000, 256, True)
        return status == "ok", (err or out)[:4000]

    if language == "java":
        src = os.path.join(WORK, "Main.java")
        with open(src, "w", encoding="utf-8") as fh:
            fh.write(code)
        classes = os.path.join(BUILD, "classes")
        os.makedirs(classes, exist_ok=True)
        os.chmod(classes, 0o777)
        cmd = ["javac", "-encoding", "UTF-8", "-d", classes, src]
        status, _, _, out, err = run_process(cmd, "", 30000, max(mem_mb, 512), False)
        return status == "ok", (err or out)[:4000]

    return False, "لغة غير مدعومة"


def build_command(language: str, mem_mb: int):
    if language == "cpp":
        return [os.path.join(BUILD, "prog")]
    if language == "python":
        return ["python3", "-I", os.path.join(WORK, "main.py")]
    if language == "java":
        return [
            "java",
            f"-Xmx{mem_mb}m",
            "-XX:+UseSerialGC",
            "-XX:-UsePerfData",
            "-cp",
            os.path.join(BUILD, "classes"),
            "Main",
        ]
    raise ValueError(language)


def run_job(job: dict) -> dict:
    language = job.get("language")
    code = job.get("code") or ""
    tests = (job.get("tests") or [])[:MAX_TESTS]
    time_limit_ms = int(job.get("time_limit_ms") or 2000)
    mem_mb = int(job.get("memory_limit_mb") or 256)

    if not tests:
        return {"status": "internal_error", "error": "مفيش تستات"}

    shutil.rmtree(WORK, ignore_errors=True)
    shutil.rmtree(BUILD, ignore_errors=True)
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(BUILD, exist_ok=True)
    # الطفل بقى مستخدم تاني: بيقرا المصدر من WORK (مش بيكتب فيه)، وبيكتب
    # مخرجات الكومبايلر في BUILD بس.
    os.chmod(WORK, 0o755)
    os.chmod(BUILD, 0o777)

    ok, compile_message = compile_source(language, code, mem_mb)
    if not ok:
        return {"status": "compilation_error", "compile_output": compile_message, "tests": []}

    cmd = build_command(language, mem_mb)
    results = []
    for index, test in enumerate(tests):
        status, time_ms, memory_kb, stdout, _stderr = run_process(
            cmd,
            test.get("input") or "",
            time_limit_ms,
            mem_mb,
            language != "java",  # جافا بتحجز ذاكرة افتراضية كبيرة، فبنحدها بـ -Xmx بدل RLIMIT_AS
        )
        if status == "ok":
            status = "pass" if norm(stdout) == norm(test.get("expected_output") or "") else "wrong_answer"

        entry = {
            "index": index,
            "status": status,
            "time_ms": time_ms,
            "memory_kb": memory_kb,
            "is_sample": bool(test.get("is_sample")),
        }
        if entry["is_sample"] and status != "pass":
            entry["actual_preview"] = stdout[:PREVIEW_CHARS]
            entry["expected_preview"] = (test.get("expected_output") or "")[:PREVIEW_CHARS]
        results.append(entry)

        if status != "pass":
            break  # أول فشل بيوقف — نفس سلوك السيرفر

    return {"status": "ok", "tests": results}


def main() -> int:
    key = None
    try:
        job = json.load(sys.stdin)
        key = signing_key(job)
        if key is None:
            # مفيش مفتاح = مفيش رد موثوق. بنرفض الشغل بدل ما نبعت رد مفتوح.
            sys.stderr.write("signing_key مفقود أو غلط\n")
            return 2
        harden_self()
        payload = run_job(job)
    except Exception as exc:  # noqa: BLE001
        payload = {"status": "internal_error", "error": str(exc)}
    emit(payload, key)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:  # noqa: BLE001
        sys.stderr.write(f"runner crashed: {exc}\n")
        sys.exit(1)
