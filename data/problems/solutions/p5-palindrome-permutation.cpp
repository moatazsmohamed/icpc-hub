#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string s;
    if (!(cin >> s)) return 0;
    int cnt[26] = {0};
    for (char c : s) cnt[c - 'a']++;
    int odd = 0;
    for (int i = 0; i < 26; i++) if (cnt[i] % 2) odd++;
    cout << (odd <= 1 ? "YES" : "NO") << "\n";
    return 0;
}
