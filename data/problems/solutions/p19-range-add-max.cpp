#include <bits/stdc++.h>
using namespace std;
struct SegTree {
    int n;
    vector<long long> mx, lazy;
    SegTree(const vector<long long>& a) {
        n = a.size();
        mx.assign(4 * n, 0);
        lazy.assign(4 * n, 0);
        build(1, 0, n - 1, a);
    }
    void build(int node, int l, int r, const vector<long long>& a) {
        if (l == r) { mx[node] = a[l]; return; }
        int mid = (l + r) / 2;
        build(node * 2, l, mid, a);
        build(node * 2 + 1, mid + 1, r, a);
        mx[node] = max(mx[node * 2], mx[node * 2 + 1]);
    }
    void apply(int node, long long v) { mx[node] += v; lazy[node] += v; }
    void push(int node) {
        if (lazy[node] != 0) {
            apply(node * 2, lazy[node]);
            apply(node * 2 + 1, lazy[node]);
            lazy[node] = 0;
        }
    }
    void update(int node, int l, int r, int ql, int qr, long long v) {
        if (qr < l || r < ql) return;
        if (ql <= l && r <= qr) { apply(node, v); return; }
        push(node);
        int mid = (l + r) / 2;
        update(node * 2, l, mid, ql, qr, v);
        update(node * 2 + 1, mid + 1, r, ql, qr, v);
        mx[node] = max(mx[node * 2], mx[node * 2 + 1]);
    }
    long long query(int node, int l, int r, int ql, int qr) {
        if (qr < l || r < ql) return LLONG_MIN;
        if (ql <= l && r <= qr) return mx[node];
        push(node);
        int mid = (l + r) / 2;
        return max(query(node * 2, l, mid, ql, qr), query(node * 2 + 1, mid + 1, r, ql, qr));
    }
};
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    if (!(cin >> n >> q)) return 0;
    vector<long long> a(n);
    for (auto &x : a) cin >> x;
    SegTree st(a);
    string out;
    while (q--) {
        int t; cin >> t;
        if (t == 1) {
            int l, r; long long x; cin >> l >> r >> x;
            st.update(1, 0, n - 1, l - 1, r - 1, x);
        } else {
            int l, r; cin >> l >> r;
            out += to_string(st.query(1, 0, n - 1, l - 1, r - 1));
            out += '\n';
        }
    }
    cout << out;
    return 0;
}
