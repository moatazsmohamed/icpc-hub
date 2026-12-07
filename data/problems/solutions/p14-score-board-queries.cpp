#include <bits/stdc++.h>
using namespace std;
struct Fenwick {
    int n; vector<long long> t;
    Fenwick(int n) : n(n), t(n + 1, 0) {}
    void add(int i, long long v) { for (; i <= n; i += i & -i) t[i] += v; }
    long long sum(int i) { long long s = 0; for (; i > 0; i -= i & -i) s += t[i]; return s; }
    long long range(int l, int r) { return sum(r) - sum(l - 1); }
};
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    if (!(cin >> n >> q)) return 0;
    Fenwick f(n);
    for (int i = 1; i <= n; i++) { long long v; cin >> v; f.add(i, v); }
    string out;
    while (q--) {
        int t; cin >> t;
        if (t == 1) {
            int i; long long x; cin >> i >> x;
            f.add(i, x);
        } else {
            int l, r; cin >> l >> r;
            out += to_string(f.range(l, r));
            out += '\n';
        }
    }
    cout << out;
    return 0;
}
