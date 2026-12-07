#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n;
    if (!(cin >> n)) return 0;
    long long tier1 = min(n, 100LL);
    long long tier2 = min(max(n - 100, 0LL), 100LL);
    long long tier3 = max(n - 200, 0LL);
    long long total = tier1 * 150 + tier2 * 200 + tier3 * 300;
    cout << total << "\n";
    return 0;
}
