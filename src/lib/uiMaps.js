/**
 * خرائط عرض صغيرة (مش بيانات): نصوص صعوبة المسألة، ألوان الحكم، وكود البداية
 * اللي بيفتح في المحرر قبل ما الطالب يكتب.
 */

export const difficultyAr = { Easy: 'سهل', Medium: 'متوسط', Hard: 'صعب' };

export const starterCode = {
  cpp: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n, m;
    cin >> n >> m;

    // build adjacency list
    vector<vector<pair<int,int>>> adj(n + 1);
    for (int i = 0; i < m; i++) {
        int u, v, w;
        cin >> u >> v >> w;
        adj[u].push_back({v, w});
        adj[v].push_back({u, w});
    }

    // TODO: write your solution here

    return 0;
}`,
  python: `import sys
import heapq

def main():
    data = sys.stdin.buffer.read().split()
    if not data:
        return
    n, m = int(data[0]), int(data[1])

    adj = [[] for _ in range(n + 1)]
    idx = 2
    for _ in range(m):
        u, v, w = int(data[idx]), int(data[idx + 1]), int(data[idx + 2])
        idx += 3
        adj[u].append((v, w))
        adj[v].append((u, w))

    # TODO: write your solution here

if __name__ == "__main__":
    main()`,
  java: `import java.util.*;
import java.io.*;

public class Main {
    public static void main(String[] args) throws IOException {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        StringTokenizer st = new StringTokenizer(br.readLine());
        int n = Integer.parseInt(st.nextToken());
        int m = Integer.parseInt(st.nextToken());

        List<List<int[]>> adj = new ArrayList<>();
        for (int i = 0; i <= n; i++) adj.add(new ArrayList<>());

        // TODO: write your solution here
    }
}`,
}

export const verdictStyle = {
  Accepted: { cls: 'badge--easy', label: 'مقبول' },
  'Wrong Answer': { cls: 'badge--hard', label: 'إجابة غلط' },
  'Time Limit': { cls: 'badge--warn', label: 'تجاوز الوقت' },
  'Memory Limit': { cls: 'badge--hard', label: 'تجاوز الذاكرة' },
  'Runtime Error': { cls: 'badge--hard', label: 'خطأ تنفيذ' },
  'Compilation Error': { cls: 'badge--muted', label: 'خطأ ترجمة' },
  Pending: { cls: 'badge--muted', label: 'جاري التصحيح' },
  'Internal Error': { cls: 'badge--hard', label: 'خطأ في المحرّك' },
}

/**
 * مسودة كود جديدة لكل لغة. الصفحة بتستخدمها كقيمة ابتدائية، وكل ما تفتح
 * مسألة مختلفة بترجّع المسودات لأصلها — من غير كده كود المسألة اللي فاتت
 * بيفضل في المحرر ويتسلّم على المسألة الجديدة بالغلط.
 */
export const freshCodeBuffers = () => ({ ...starterCode });

