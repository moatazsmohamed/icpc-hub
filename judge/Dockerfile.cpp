# صورة التصحيح للـ C++ — فيها g++ و python3 (اللي بيشغّل runner.py)
FROM gcc:13

RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 \
 && rm -rf /var/lib/apt/lists/*

COPY runner.py /judge/runner.py
RUN chmod 0555 /judge/runner.py

# مستخدم غير root جوه الحاوية (رقم nobody) — طبقة تانية فوق --user في docker run
USER 65534:65534

ENTRYPOINT ["python3", "-I", "/judge/runner.py"]
