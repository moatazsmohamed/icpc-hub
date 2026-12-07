#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long a, d, T;
    if (!(cin >> a >> d >> T)) return 0;
    if (T == 0) { cout << 0 << "\n"; return 0; }
    if (a == 0 && d == 0) { cout << -1 << "\n"; return 0; }
    auto sum = [&](long long k) -> __int128 {
        return (__int128)k * a + (__int128)d * k * (k - 1) / 2;
    };
    long long hi = 2000000000LL;
    if (sum(hi) < (__int128)T) { cout << -1 << "\n"; return 0; }
    long long lo = 0;
    while (lo < hi) {
        long long mid = lo + (hi - lo) / 2;
        if (sum(mid) >= (__int128)T) hi = mid;
        else lo = mid + 1;
    }
    cout << lo << "\n";
    return 0;
}
