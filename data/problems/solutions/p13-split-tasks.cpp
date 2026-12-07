#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, k;
    if (!(cin >> n >> k)) return 0;
    vector<long long> a(n);
    long long sum = 0, mx = 0;
    for (auto &x : a) { cin >> x; sum += x; mx = max(mx, x); }
    auto feasible = [&](long long limit) {
        long long cur = 0;
        int used = 1;
        for (long long x : a) {
            if (cur + x > limit) { used++; cur = x; }
            else cur += x;
        }
        return used <= k;
    };
    long long lo = mx, hi = sum;
    while (lo < hi) {
        long long mid = lo + (hi - lo) / 2;
        if (feasible(mid)) hi = mid;
        else lo = mid + 1;
    }
    cout << lo << "\n";
    return 0;
}
