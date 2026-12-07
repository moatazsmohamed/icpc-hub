#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    long long X;
    if (!(cin >> n >> X)) return 0;
    vector<long long> a(n);
    for (auto &x : a) cin >> x;
    int total = 1 << n;
    for (int mask = 1; mask < total; mask++) {
        long long xr = 0;
        int m = mask;
        while (m) {
            int b = __builtin_ctz(m);
            xr ^= a[b];
            m &= m - 1;
        }
        if (xr == X) { cout << "YES\n"; return 0; }
    }
    cout << "NO\n";
    return 0;
}
