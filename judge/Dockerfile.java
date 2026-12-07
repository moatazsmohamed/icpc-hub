# صورة التصحيح للـ Java — فيها JDK 17 و python3
FROM eclipse-temurin:17-jdk

RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 \
 && rm -rf /var/lib/apt/lists/*

COPY runner.py /judge/runner.py
RUN chmod 0555 /judge/runner.py

USER 65534:65534

ENTRYPOINT ["python3", "-I", "/judge/runner.py"]
