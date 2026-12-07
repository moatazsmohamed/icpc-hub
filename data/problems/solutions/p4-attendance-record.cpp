#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (!(cin >> n)) return 0;
    unordered_map<long long,int> cnt;
    cnt.reserve(n * 2 + 10);
    for (int i = 0; i < n; i++) { long long x; cin >> x; cnt[x]++; }
    long long bestId = -1;
    int bestCnt = -1;
    for (auto &kv : cnt) {
        if (kv.second > bestCnt || (kv.second == bestCnt && kv.first < bestId)) {
            bestCnt = kv.second;
            bestId = kv.first;
        }
    }
    cout << bestId << " " << bestCnt << "\n";
    return 0;
}
