#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (!(cin >> n)) return 0;
    vector<long long> a(n);
    for (auto &x : a) cin >> x;
    if (n == 0) { cout << 0 << "\n"; return 0; }
    long long len = 1;
    int lastSign = 0;
    for (int i = 1; i < n; i++) {
        if (a[i] == a[i - 1]) continue;
        int sign = (a[i] > a[i - 1]) ? 1 : -1;
        if (sign != lastSign) { len++; lastSign = sign; }
    }
    cout << len << "\n";
    return 0;
}
