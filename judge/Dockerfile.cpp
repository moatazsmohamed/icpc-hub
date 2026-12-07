# صورة التصحيح للـ C++ — فيها g++ و python3 (اللي بيشغّل runner.py)
FROM gcc:13

RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 \
 && rm -rf /var/lib/apt/lists/*

COPY runner.py /judge/runner.py
RUN chmod 0555 /judge/runner.py

# الـ runner بيشتغل root جوه الحاوية عشان ينزل بكود الطالب لـ nobody قبل exec
# (setuid في runner.py). الطفل نفسه مش root — وده اللي بيمنع قتل الـ runner
# أو الكتابة على /proc بتاعه.

ENTRYPOINT ["python3", "-I", "/judge/runner.py"]
