#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long N, M;
    if (!(cin >> N >> M)) return 0;
    vector<long long> primes;
    long long x = M;
    for (long long d = 2; d * d <= x; d++) {
        if (x % d == 0) {
            primes.push_back(d);
            while (x % d == 0) x /= d;
        }
    }
    if (x > 1) primes.push_back(x);
    int k = primes.size();
    long long ans = 0;
    for (int mask = 0; mask < (1 << k); mask++) {
        long long prod = 1;
        int bits = 0;
        for (int i = 0; i < k; i++) if (mask >> i & 1) { prod *= primes[i]; bits++; }
        long long cnt = N / prod;
        ans += (bits % 2 == 0) ? cnt : -cnt;
    }
    cout << ans << "\n";
    return 0;
}
