#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (!(cin >> n)) return 0;
    vector<pair<long long,long long>> v(n);
    for (auto &p : v) cin >> p.second >> p.first;
    sort(v.begin(), v.end());
    int cnt = 0;
    long long lastEnd = LLONG_MIN / 4;
    for (auto &p : v) {
        if (p.second >= lastEnd) {
            cnt++;
            lastEnd = p.first;
        }
    }
    cout << cnt << "\n";
    return 0;
}
