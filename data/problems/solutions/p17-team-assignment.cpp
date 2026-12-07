#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (!(cin >> n)) return 0;
    vector<vector<long long>> c(n, vector<long long>(n));
    for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) cin >> c[i][j];
    int full = 1 << n;
    const long long INF = (long long)4e18;
    vector<long long> dp(full, INF);
    dp[0] = 0;
    for (int mask = 0; mask < full; mask++) {
        if (dp[mask] == INF) continue;
        int i = __builtin_popcount(mask);
        if (i == n) continue;
        for (int j = 0; j < n; j++) {
            if (mask >> j & 1) continue;
            long long cand = dp[mask] + c[i][j];
            int nm = mask | (1 << j);
            if (cand < dp[nm]) dp[nm] = cand;
        }
    }
    cout << dp[full - 1] << "\n";
    return 0;
}
