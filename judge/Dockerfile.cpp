# صورة التصحيح للـ C++ — فيها g++ و python3 (اللي بيشغّل runner.py)
FROM gcc:13

RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 \
 && rm -rf /var/lib/apt/lists/*

COPY runner.py /judge/runner.py
RUN chmod 0555 /judge/runner.py

# الحاوية بتشتغل بمستخدم غير root: الأعلام في dockerArgs.mjs بتمرر
# --user 65534:65534، والسطر اللي تحت بيضمن نفس الحاجة لو حد شغّل الصورة
# بإيده. مفيش صلاحيات إضافية: كل الكتابة بتحصل في /tmp (tmpfs).
USER 65534:65534

ENTRYPOINT ["python3", "-I", "/judge/runner.py"]
