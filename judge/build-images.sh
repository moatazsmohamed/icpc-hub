#!/usr/bin/env bash
# بناء صور التصحيح الثلاثة. شغّله مرة واحدة على الـ VPS (وبعد أي تعديل في runner.py).
set -euo pipefail
cd "$(dirname "$0")"

echo "→ بناء icpc-judge-cpp"
docker build -f Dockerfile.cpp -t icpc-judge-cpp:latest .

echo "→ بناء icpc-judge-python"
docker build -f Dockerfile.python -t icpc-judge-python:latest .

echo "→ بناء icpc-judge-java"
docker build -f Dockerfile.java -t icpc-judge-java:latest .

echo
docker images --format 'table {{.Repository}}\t{{.Tag}}\t{{.Size}}' | grep icpc-judge || true
echo "تم. اختبر بـ: ./smoke-test.sh"
