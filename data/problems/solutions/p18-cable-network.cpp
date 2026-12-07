#include <bits/stdc++.h>
using namespace std;
struct DSU {
    vector<int> p, r;
    DSU(int n) : p(n + 1), r(n + 1, 0) { iota(p.begin(), p.end(), 0); }
    int find(int x) { while (p[x] != x) { p[x] = p[p[x]]; x = p[x]; } return x; }
    bool uni(int a, int b) {
        a = find(a); b = find(b);
        if (a == b) return false;
        if (r[a] < r[b]) swap(a, b);
        p[b] = a; if (r[a] == r[b]) r[a]++;
        return true;
    }
};
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, m;
    if (!(cin >> n >> m)) return 0;
    vector<array<int,3>> edges(m);
    for (int i = 0; i < m; i++) cin >> edges[i][0] >> edges[i][1] >> edges[i][2];
    sort(edges.begin(), edges.end(), [](const array<int,3>& a, const array<int,3>& b) { return a[2] < b[2]; });
    DSU dsu(n);
    vector<vector<pair<int,int>>> tree(n + 1);
    for (auto &e : edges) {
        if (dsu.uni(e[0], e[1])) {
            tree[e[0]].push_back({e[1], e[2]});
            tree[e[1]].push_back({e[0], e[2]});
        }
    }
    int LOG = 1;
    while ((1 << LOG) <= n) LOG++;
    vector<vector<int>> up(LOG, vector<int>(n + 1, 0));
    vector<vector<int>> mx(LOG, vector<int>(n + 1, 0));
    vector<int> depth(n + 1, -1);
    for (int s = 1; s <= n; s++) {
        if (depth[s] != -1) continue;
        depth[s] = 0;
        vector<int> st{s};
        while (!st.empty()) {
            int u = st.back(); st.pop_back();
            for (auto &e : tree[u]) {
                if (depth[e.first] != -1) continue;
                depth[e.first] = depth[u] + 1;
                up[0][e.first] = u;
                mx[0][e.first] = e.second;
                st.push_back(e.first);
            }
        }
    }
    for (int k = 1; k < LOG; k++) {
        for (int v = 1; v <= n; v++) {
            int mid = up[k - 1][v];
            up[k][v] = up[k - 1][mid];
            mx[k][v] = max(mx[k - 1][v], mx[k - 1][mid]);
        }
    }
    auto query = [&](int a, int b) -> int {
        if (dsu.find(a) != dsu.find(b)) return -1;
        int res = 0;
        if (depth[a] < depth[b]) swap(a, b);
        int diff = depth[a] - depth[b];
        for (int k = 0; k < LOG; k++) {
            if (diff >> k & 1) { res = max(res, mx[k][a]); a = up[k][a]; }
        }
        if (a == b) return res;
        for (int k = LOG - 1; k >= 0; k--) {
            if (up[k][a] != up[k][b]) {
                res = max(res, max(mx[k][a], mx[k][b]));
                a = up[k][a]; b = up[k][b];
            }
        }
        res = max(res, max(mx[0][a], mx[0][b]));
        return res;
    };
    int q;
    if (!(cin >> q)) return 0;
    string out;
    while (q--) {
        int u, v; cin >> u >> v;
        out += to_string(query(u, v));
        out += '\n';
    }
    cout << out;
    return 0;
}
