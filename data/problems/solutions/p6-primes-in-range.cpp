#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int q;
    if (!(cin >> q)) return 0;
    vector<pair<int,int>> qs(q);
    int mx = 1;
    for (auto &p : qs) { cin >> p.first >> p.second; mx = max(mx, p.second); }
    vector<char> isp(mx + 1, 1);
    isp[0] = isp[1] = 0;
    for (long long i = 2; i * i <= mx; i++)
        if (isp[i])
            for (long long j = i * i; j <= mx; j += i) isp[j] = 0;
    vector<int> pref(mx + 1, 0);
    for (int i = 1; i <= mx; i++) pref[i] = pref[i - 1] + isp[i];
    string out;
    out.reserve(q * 8);
    for (auto &p : qs) out += to_string(pref[p.second] - pref[p.first - 1]) + "\n";
    cout << out;
    return 0;
}
