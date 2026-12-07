#!/usr/bin/env bash
# اختبار سريع للـ judge service: بيبعت تسليمات C++ / Python / Java لكل لغة
# تسليم صح وتسليم غلط، وبيتأكد إن الردود منطقية.
#
# الاستخدام:  ./smoke-test.sh
#             JUDGE_URL=http://127.0.0.1:2358 JUDGE_TOKEN=... ./smoke-test.sh
set -euo pipefail

if [[ -f /etc/icpc-hub/judge.env ]]; then
  # shellcheck disable=SC1091
  source /etc/icpc-hub/judge.env
fi

URL="${JUDGE_URL:-http://127.0.0.1:2358}"
TOKEN="${JUDGE_TOKEN:?JUDGE_TOKEN مش موجود}"

call() {
  curl -sS -X POST "$URL/run" \
    -H "authorization: Bearer $TOKEN" \
    -H 'content-type: application/json' \
    --data-binary "$1"
}

echo "== healthz =="
curl -sS "$URL/healthz" -H "authorization: Bearer $TOKEN"; echo

echo "== C++ (صح) =="
call '{
  "language":"cpp",
  "code":"#include <bits/stdc++.h>\nint main(){long long a,b;std::cin>>a>>b;std::cout<<a+b<<std::endl;}",
  "tests":[{"input":"2 3\n","expected_output":"5\n","is_sample":true}],
  "time_limit_ms":2000,"memory_limit_mb":256
}'; echo

echo "== Python (غلط) =="
call '{
  "language":"python",
  "code":"a,b=map(int,input().split())\nprint(a*b)",
  "tests":[{"input":"2 3\n","expected_output":"5\n","is_sample":true}],
  "time_limit_ms":2000,"memory_limit_mb":256
}'; echo

echo "== Python (حلقة لا نهائية → لازم time_limit) =="
call '{
  "language":"python",
  "code":"while True: pass",
  "tests":[{"input":"","expected_output":"0\n","is_sample":false}],
  "time_limit_ms":1000,"memory_limit_mb":64
}'; echo

echo "== محاولة اتصال شبكة من جوه الحاوية (لازم تفشل) =="
call '{
  "language":"python",
  "code":"import socket\nprint(socket.gethostbyname(\"example.com\"))",
  "tests":[{"input":"","expected_output":"1.2.3.4\n","is_sample":true}],
  "time_limit_ms":2000,"memory_limit_mb":256
}'; echo

echo "== تروكن غلط (لازم 401) =="
curl -sS -o /dev/null -w '%{http_code}\n' -X POST "$URL/run" -H 'authorization: Bearer wrong-token-wrong-token' -H 'content-type: application/json' -d '{}'
