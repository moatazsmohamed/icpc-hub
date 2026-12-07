/**
 * بيانات احتياطية (fallback) — بتتستعمل لما الـ API مش متاح عشان الديمو ميقعش.
 *
 * كل الصفحات بتحاول تجيب البيانات من الـ API الأول (src/lib/endpoints.js)،
 * ولو مش متاح بتحوّل للملف ده عن طريق المحوّلات في src/lib/adapters.js.
 * الشكل متعمّد إنه يطابق جداول الخطة (users, problems, submissions, teams,
 * contests) عشان المحوّل يبقى سطر واحد.
 *
 * مفيش أي توكن أو مفتاح هنا — بيانات عرض بس.
 */

export const currentUser = {
  id: 'u-1024',
  name: 'معتز محمد',
  initials: 'م م',
  handle: 'moataz',
  university: 'جامعة عين شمس',
  faculty: 'حاسبات ومعلومات — الفرقة الثالثة',
  role: 'student',
  team: 'Ain Shams Falcons',
  rank: 47,
  rankTotal: 1260,
  solved: 142,
  acceptance: 68,
  streak: 12,
  points: 1840,
  joined: 'سبتمبر 2025',
};

export const topics = [
  'DP',
  'Graphs',
  'Greedy',
  'Data Structures',
  'Strings',
  'Math',
  'Binary Search',
  'Geometry',
];

export const difficulties = ['Easy', 'Medium', 'Hard'];

export const difficultyAr = { Easy: 'سهل', Medium: 'متوسط', Hard: 'صعب' };

const p1Statement = {
  intro:
    'شركة الكهرباء عندها N محطة موزّعة على المدينة، والمحطات مربوطة ببعضها بكابلات. كل كابل له تكلفة صيانة معروفة، والكابل بيوصّل الكهرباء في الاتجاهين. محطة 1 هي مصدر التغذية الرئيسي، ومحطة N هي محطة الحيّ الجديد.',
  ask: 'المطلوب: احسب أقل تكلفة إجمالية لصيانة الكابلات اللي محتاجينها عشان الكهرباء توصل من المحطة 1 للمحطة N. لو مستحيل توصل، اطبع -1.',
  input:
    'السطر الأول فيه عددين N و M (عدد المحطات وعدد الكابلات). بعدهم M سطور، كل سطر فيه u v w — كابل بين المحطتين u و v بتكلفة w.',
  output: 'سطر واحد فيه أقل تكلفة ممكنة، أو -1 لو مفيش مسار.',
  constraints: [
    '2 ≤ N ≤ 100,000',
    '0 ≤ M ≤ 200,000',
    '1 ≤ w ≤ 1,000,000',
    'المحطات مرقّمة من 1 لـ N',
  ],
  samples: [
    {
      input: '5 6\n1 2 4\n1 3 2\n3 2 1\n2 5 7\n3 4 3\n4 5 2',
      output: '9',
      note: 'أرخص مسار بيمر بالمحطة 3 ثم المحطة 4، والمجموع 9.',
    },
  ],
  hints: [
    {
      title: 'فكّر في نوع المسألة',
      text: 'بتدور على أقل تكلفة مسار بين نقطتين في رسم بياني أوزان حروفه موجبة. المسألة مش محتاجة DFS ولا BFS عادي — محتاجة خوارزمية بتحافظ على "أرخص مسافة معروفة" لكل محطة وبتحدّثها تدريجيًا.',
      cost: 'تلميح 1 · بدون خصم',
    },
    {
      title: 'الخوارزمية المناسبة',
      text: 'Dijkstra مع Priority Queue (min-heap). ابدأ من المحطة 1 بمسافة صفر، وكل مرة طلّع أقرب محطة لسه ما اتزارتش، وحدّث جيرانها. تعقيدها O((N + M) log N) وده كافي جدًا للحدود دي.',
      cost: 'تلميح 2 · خصم 10% من نقاط المسألة',
    },
    {
      title: 'الحواف اللي بتوقع الناس',
      text: 'خد بالك من: (1) الرسم ممكن يكون غير متصل فترجع -1؛ (2) فيه كابلات متكررة بين نفس المحطتين بتكاليف مختلفة؛ (3) لو استخدمت int عادي هيفيض مع مجموع التكاليف — استخدم long long.',
      cost: 'تلميح 3 · خصم 20% من نقاط المسألة',
    },
  ],
};

const genericStatement = (problem) => ({
  intro: `مسألة "${problem.title}" من نوع ${problem.topic}، مستوى ${difficultyAr[problem.difficulty]}. المسألة من ${problem.source} ومصنّفة على المنصة بمعدل حل ${problem.solveRate}%.`,
  ask: 'المطلوب: اقرأ المدخلات من الملف القياسي، واطبع الإجابة في سطر واحد. الحل لازم يشتغل داخل حدود الزمن والذاكرة المتاحة (2 ثانية، 256 ميجابايت).',
  input: 'السطر الأول فيه عدد الحالات أو حجم البيانات، وبعده البيانات نفسها حسب وصف المسألة الأصلي.',
  output: 'سطر واحد فيه الإجابة المطلوبة.',
  constraints: ['1 ≤ N ≤ 200,000', 'الزمن المتاح: 2 ثانية', 'الذاكرة المتاحة: 256MB'],
  samples: [
    {
      input: '3\n1 2 3',
      output: '6',
      note: 'مجموع الأرقام الثلاثة.',
    },
  ],
  hints: [
    {
      title: 'ابدأ من الـ brute force',
      text: 'اكتب الحل الساذج الأول وسجّل تعقيده. لو التعقيد O(N²) والحدود 200 ألف، ده معناه إنك محتاج تحسين.',
      cost: 'تلميح 1 · بدون خصم',
    },
    {
      title: 'نمط الحل',
      text: `المسألة دي بتتحل بـ ${problem.topic}. دوّر على الخاصية اللي بتتكرر في البيانات قبل ما تكتب كود.`,
      cost: 'تلميح 2 · خصم 10% من نقاط المسألة',
    },
  ],
});

export const problems = [
  {
    id: 'p1',
    code: 'A',
    title: 'أقصر مسار في شبكة الكهرباء',
    en: 'Power Grid',
    topic: 'Graphs',
    difficulty: 'Medium',
    solveRate: 62,
    attempts: 1284,
    solved: true,
    source: 'ECPC 2024',
    tags: ['Graphs', 'Dijkstra', 'Priority Queue'],
    points: 300,
    statement: p1Statement,
  },
  {
    id: 'p2',
    code: 'B',
    title: 'توزيع المهام على الفرق',
    en: 'Task Assignment',
    topic: 'DP',
    difficulty: 'Hard',
    solveRate: 34,
    attempts: 892,
    solved: false,
    source: 'ICPC Cairo Regional 2023',
    tags: ['DP', 'Bitmask'],
    points: 600,
  },
  {
    id: 'p3',
    code: 'C',
    title: 'أكياس الرز',
    en: 'Rice Bags',
    topic: 'DP',
    difficulty: 'Easy',
    solveRate: 81,
    attempts: 2410,
    solved: true,
    source: 'تدريب داخلي',
    tags: ['DP', 'Coin Change'],
    points: 100,
  },
  {
    id: 'p4',
    code: 'D',
    title: 'قطع الطريق السريع',
    en: 'Highway Segments',
    topic: 'Greedy',
    difficulty: 'Medium',
    solveRate: 55,
    attempts: 1103,
    solved: false,
    source: 'ECPC 2023',
    tags: ['Greedy', 'Sorting'],
    points: 300,
  },
  {
    id: 'p5',
    code: 'E',
    title: 'شجرة العائلة',
    en: 'Family Tree',
    topic: 'Graphs',
    difficulty: 'Easy',
    solveRate: 74,
    attempts: 1902,
    solved: true,
    source: 'تدريب داخلي',
    tags: ['DFS', 'Trees'],
    points: 100,
  },
  {
    id: 'p6',
    code: 'F',
    title: 'طابور المقصف',
    en: 'Cafeteria Queue',
    topic: 'Data Structures',
    difficulty: 'Easy',
    solveRate: 88,
    attempts: 2760,
    solved: true,
    source: 'تدريب داخلي',
    tags: ['Stack', 'Queue'],
    points: 100,
  },
  {
    id: 'p7',
    code: 'G',
    title: 'بحث في مصفوفة مرتبة',
    en: 'Search Sorted Matrix',
    topic: 'Binary Search',
    difficulty: 'Easy',
    solveRate: 91,
    attempts: 3120,
    solved: true,
    source: 'تدريب داخلي',
    tags: ['Binary Search'],
    points: 100,
  },
  {
    id: 'p8',
    code: 'H',
    title: 'أطول سلسلة متزايدة',
    en: 'Longest Increasing Subsequence',
    topic: 'DP',
    difficulty: 'Medium',
    solveRate: 58,
    attempts: 1467,
    solved: false,
    source: 'ECPC 2024',
    tags: ['DP', 'Binary Search'],
    points: 300,
  },
  {
    id: 'p9',
    code: 'I',
    title: 'أقفال الخزنة',
    en: 'Vault Locks',
    topic: 'DP',
    difficulty: 'Hard',
    solveRate: 22,
    attempts: 640,
    solved: false,
    source: 'ICPC Cairo Regional 2024',
    tags: ['DP', 'Bitmask'],
    points: 600,
  },
  {
    id: 'p10',
    code: 'J',
    title: 'شبكة المترو',
    en: 'Metro Network',
    topic: 'Graphs',
    difficulty: 'Medium',
    solveRate: 49,
    attempts: 980,
    solved: true,
    source: 'ECPC 2022',
    tags: ['Graphs', 'BFS'],
    points: 300,
  },
  {
    id: 'p11',
    code: 'K',
    title: 'العد التنازلي',
    en: 'Countdown',
    topic: 'Math',
    difficulty: 'Easy',
    solveRate: 93,
    attempts: 3305,
    solved: true,
    source: 'تدريب داخلي',
    tags: ['Math', 'Number Theory'],
    points: 100,
  },
  {
    id: 'p12',
    code: 'L',
    title: 'حقيبة السفر',
    en: 'Travel Backpack',
    topic: 'DP',
    difficulty: 'Medium',
    solveRate: 61,
    attempts: 1520,
    solved: false,
    source: 'ECPC 2024',
    tags: ['DP', 'Knapsack'],
    points: 300,
  },
  {
    id: 'p13',
    code: 'M',
    title: 'برج القاهرة',
    en: 'Cairo Tower',
    topic: 'Geometry',
    difficulty: 'Hard',
    solveRate: 27,
    attempts: 705,
    solved: false,
    source: 'ICPC Cairo Regional 2023',
    tags: ['Geometry', 'Math'],
    points: 600,
  },
  {
    id: 'p14',
    code: 'N',
    title: 'سلسلة النصوص',
    en: 'String Chain',
    topic: 'Strings',
    difficulty: 'Medium',
    solveRate: 44,
    attempts: 860,
    solved: false,
    source: 'ECPC 2023',
    tags: ['Strings', 'Hashing'],
    points: 300,
  },
  {
    id: 'p15',
    code: 'O',
    title: 'مباراة الكرة',
    en: 'Football Match',
    topic: 'Greedy',
    difficulty: 'Easy',
    solveRate: 86,
    attempts: 2510,
    solved: true,
    source: 'تدريب داخلي',
    tags: ['Sorting', 'Greedy'],
    points: 100,
  },
  {
    id: 'p16',
    code: 'P',
    title: 'إشارات المرور',
    en: 'Traffic Lights',
    topic: 'Greedy',
    difficulty: 'Medium',
    solveRate: 52,
    attempts: 1040,
    solved: false,
    source: 'ECPC 2022',
    tags: ['Greedy', 'Intervals'],
    points: 300,
  },
  {
    id: 'p17',
    code: 'Q',
    title: 'الخلية العصبية',
    en: 'Neural Cell',
    topic: 'DP',
    difficulty: 'Hard',
    solveRate: 19,
    attempts: 512,
    solved: false,
    source: 'ICPC Cairo Regional 2024',
    tags: ['DP on Trees', 'Trees'],
    points: 600,
  },
  {
    id: 'p18',
    code: 'R',
    title: 'ترتيب الأولويات',
    en: 'Priority Order',
    topic: 'Data Structures',
    difficulty: 'Medium',
    solveRate: 47,
    attempts: 930,
    solved: true,
    source: 'تدريب داخلي',
    tags: ['Heap', 'Priority Queue'],
    points: 300,
  },
  {
    id: 'p19',
    code: 'S',
    title: 'مجموع البادئات',
    en: 'Prefix Sums',
    topic: 'Data Structures',
    difficulty: 'Easy',
    solveRate: 90,
    attempts: 2890,
    solved: true,
    source: 'تدريب داخلي',
    tags: ['Prefix Sum', 'Arrays'],
    points: 100,
  },
  {
    id: 'p20',
    code: 'T',
    title: 'كشف التشابه',
    en: 'Similarity Check',
    topic: 'Strings',
    difficulty: 'Hard',
    solveRate: 31,
    attempts: 760,
    solved: false,
    source: 'ICPC Cairo Regional 2024',
    tags: ['Strings', 'Suffix Automaton'],
    points: 600,
  },
].map((p) => ({ ...p, statement: p.statement || genericStatement(p) }));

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
};

/* ============ لوحة المدرب ============ */

export const team = {
  name: 'Ain Shams Falcons',
  university: 'جامعة عين شمس',
  coach: 'د. هالة سمير',
  members: 8,
  since: 'أكتوبر 2025',
  rank: 3,
  rankTotal: 24,
};

export const teamMembers = [
  { id: 'u-1', name: 'أحمد شريف', initials: 'أ ش', solved: 168, acceptance: 62, lastActive: 'منذ ساعتين', status: 'active', trend: [12, 18, 15, 22, 26, 21, 28] },
  { id: 'u-2', name: 'مريم عادل', initials: 'م ع', solved: 151, acceptance: 71, lastActive: 'منذ 5 ساعات', status: 'active', trend: [20, 16, 24, 19, 27, 30, 25] },
  { id: 'u-3', name: 'يوسف فتحي', initials: 'ي ف', solved: 139, acceptance: 58, lastActive: 'منذ يوم', status: 'active', trend: [10, 14, 19, 17, 22, 18, 24] },
  { id: 'u-4', name: 'نور الدين حسن', initials: 'ن ح', solved: 122, acceptance: 64, lastActive: 'منذ 3 أيام', status: 'idle', trend: [18, 21, 16, 12, 9, 7, 4] },
  { id: 'u-5', name: 'سلمى مصطفى', initials: 'س م', solved: 118, acceptance: 69, lastActive: 'منذ ساعة', status: 'active', trend: [8, 12, 15, 21, 24, 26, 29] },
  { id: 'u-6', name: 'كريم عبد الله', initials: 'ك ع', solved: 96, acceptance: 52, lastActive: 'منذ 6 أيام', status: 'stopped', trend: [14, 11, 8, 5, 2, 0, 0] },
  { id: 'u-7', name: 'عمر خالد', initials: 'ع خ', solved: 88, acceptance: 61, lastActive: 'منذ 12 ساعة', status: 'active', trend: [9, 13, 12, 18, 16, 20, 23] },
  { id: 'u-8', name: 'هدير مجدي', initials: 'ه م', solved: 74, acceptance: 66, lastActive: 'منذ يومين', status: 'idle', trend: [6, 9, 11, 14, 12, 15, 17] },
];

export const coachTopics = ['DP', 'Graphs', 'Greedy', 'Strings', 'Math', 'DS'];

/* درجة الإتقان من 0 لـ 100 لكل طالب في كل موضوع */
export const mastery = {
  'u-1': [38, 84, 71, 62, 78, 66],
  'u-2': [72, 61, 80, 74, 68, 55],
  'u-3': [45, 52, 63, 48, 59, 71],
  'u-4': [31, 44, 52, 39, 47, 41],
  'u-5': [66, 47, 58, 69, 62, 74],
  'u-6': [24, 33, 41, 30, 36, 28],
  'u-7': [57, 68, 49, 44, 51, 60],
  'u-8': [42, 38, 55, 57, 45, 49],
};

export const teamAlerts = [
  {
    level: 'danger',
    title: 'كريم عبد الله وقف تدريب 6 أيام',
    text: 'آخر تسليم كان يوم 1 ديسمبر. متوسط الفريق 2.4 مسألة في اليوم — الفرق بقى واضح في ترتيب الفريق.',
    action: 'ابعت تنبيه',
  },
  {
    level: 'warn',
    title: 'DP أضعف موضوع في الفريق',
    text: 'متوسط الإتقان في DP عند 47% مقابل 71% في Greedy. 6 من 8 أعضاء تحت 60%.',
    action: 'افتح مسار تدريب',
  },
  {
    level: 'warn',
    title: 'نور الدين حسن قلّ نشاطه',
    text: 'من 21 مسألة في الأسبوع لـ 4 مسائل. محتاج جلسة مراجعة Graphs قبل المحاكاة الجاية.',
    action: 'حدد جلسة',
  },
];

export const weeklyActivity = [
  { day: 'السبت', solved: 34 },
  { day: 'الأحد', solved: 41 },
  { day: 'الاتنين', solved: 28 },
  { day: 'التلات', solved: 47 },
  { day: 'الأربع', solved: 52 },
  { day: 'الخميس', solved: 39 },
  { day: 'الجمعة', solved: 23 },
];

/* ============ المحاكاة الحية ============ */

export const contest = {
  id: 'c-3',
  name: 'محاكاة جولة القاهرة التجريبية #3',
  problems: ['A', 'B', 'C', 'D', 'E'],
  problemIds: ['p1', 'p2', 'p4', 'p8', 'p10'],
  startAt: '19:30',
  durationMinutes: 300,
  elapsedMinutes: 165,
  teams: 8,
  freezeAfterMinutes: 240,
};

const solved = (time, attempts = 1) => ({ status: 'solved', time, attempts });
const tried = (attempts) => ({ status: 'tried', attempts });

export const scoreboard = [
  {
    rank: 1,
    team: 'Cairo Titans',
    university: 'جامعة القاهرة',
    solved: 5,
    penalty: 612,
    cells: { A: solved('00:18'), B: solved('00:47', 2), C: solved('01:02'), D: solved('01:31', 3), E: solved('02:05') },
  },
  {
    rank: 2,
    team: 'Assiut Wolves',
    university: 'جامعة أسيوط',
    solved: 4,
    penalty: 498,
    cells: { A: solved('00:14'), B: solved('01:12', 4), C: solved('00:41'), D: tried(2), E: solved('01:58') },
  },
  {
    rank: 3,
    team: 'Ain Shams Falcons',
    university: 'جامعة عين شمس',
    solved: 4,
    penalty: 533,
    me: true,
    cells: { A: solved('00:22'), B: tried(3), C: solved('00:38'), D: solved('01:44'), E: solved('02:11', 2) },
  },
  {
    rank: 4,
    team: 'Mansoura Coders',
    university: 'جامعة المنصورة',
    solved: 3,
    penalty: 402,
    cells: { A: solved('00:26'), B: solved('01:55'), C: solved('00:52'), D: tried(1), E: tried(2) },
  },
  {
    rank: 5,
    team: 'Alexandria Byte',
    university: 'جامعة الإسكندرية',
    solved: 3,
    penalty: 447,
    cells: { A: solved('00:31'), B: tried(2), C: solved('01:07'), D: solved('02:02'), E: tried(1) },
  },
  {
    rank: 6,
    team: 'Zagazig Logic',
    university: 'جامعة الزقازيق',
    solved: 2,
    penalty: 288,
    cells: { A: solved('00:19'), B: tried(1), C: solved('01:26'), D: tried(3), E: tried(1) },
  },
  {
    rank: 7,
    team: 'Helwan Orbit',
    university: 'جامعة حلوان',
    solved: 2,
    penalty: 351,
    cells: { A: solved('00:44'), B: tried(2), C: solved('01:49'), D: tried(1), E: tried(2) },
  },
  {
    rank: 8,
    team: 'Tanta Bits',
    university: 'جامعة طنطا',
    solved: 1,
    penalty: 176,
    cells: { A: solved('00:37'), B: tried(3), C: tried(2), D: tried(1), E: tried(1) },
  },
];

export const contestFeed = [
  { time: '02:14', text: 'Cairo Titans حلّوا المسألة E — أول حل في المسابقة', kind: 'first' },
  { time: '02:11', text: 'Ain Shams Falcons حلّوا المسألة E بعد محاولتين', kind: 'ok' },
  { time: '02:05', text: 'Assiut Wolves جرّبوا المسألة D — محاولة غير صحيحة', kind: 'bad' },
  { time: '01:58', text: 'Assiut Wolves حلّوا المسألة E', kind: 'ok' },
  { time: '01:44', text: 'Ain Shams Falcons حلّوا المسألة D', kind: 'ok' },
  { time: '01:31', text: 'Cairo Titans حلّوا المسألة D بعد 3 محاولات', kind: 'ok' },
];

/* ============ الملف الشخصي ============ */

export const topicProgress = [
  { topic: 'DP', value: 74, solved: 38, total: 51 },
  { topic: 'Graphs', value: 88, solved: 42, total: 48 },
  { topic: 'Greedy', value: 81, solved: 26, total: 32 },
  { topic: 'Data Structures', value: 66, solved: 18, total: 27 },
  { topic: 'Strings', value: 42, solved: 9, total: 21 },
  { topic: 'Math', value: 57, solved: 7, total: 12 },
  { topic: 'Binary Search', value: 92, solved: 11, total: 12 },
  { topic: 'Geometry', value: 31, solved: 3, total: 10 },
];

/* 20 أسبوع × 7 أيام — قيم ثابتة (مش عشوائية) عشان الشكل يبقى مستقر */
export const activityGrid = Array.from({ length: 20 }, (_, w) =>
  Array.from({ length: 7 }, (_, d) => (w * 7 + d * 3 + Math.floor((w * d) % 5)) % 6),
);

export const achievements = [
  { title: '100 مسألة', sub: 'حليت 100 مسألة على المنصة', icon: 'star', locked: false },
  { title: 'streak 12 يوم', sub: 'أطول سلسلة تدريب متواصل', icon: 'flame', locked: false },
  { title: 'أول حل في مسابقة', sub: 'أول فريق يحل مسألة في محاكاة', icon: 'bolt', locked: false },
  { title: 'DP Master', sub: '50 مسألة DP — فاضل 12', icon: 'target', locked: true },
];

export const weeklyPlan = [
  { title: 'حل 15 مسألة هذا الأسبوع', done: '14/15', value: 93 },
  { title: 'جلستين مراجعة DP', done: '2/2', value: 100 },
  { title: 'محاكاة حية واحدة', done: '0/1', value: 0 },
];

export const recentSubmissions = [
  { problem: 'أقصر مسار في شبكة الكهرباء', verdict: 'Accepted', time: '0.31s', lang: 'C++17', when: 'اليوم 8:42 م', points: 300 },
  { problem: 'شبكة المترو', verdict: 'Accepted', time: '0.12s', lang: 'C++17', when: 'اليوم 7:58 م', points: 300 },
  { problem: 'أطول سلسلة متزايدة', verdict: 'Wrong Answer', time: '0.08s', lang: 'C++17', when: 'اليوم 7:31 م', points: 0 },
  { problem: 'ترتيب الأولويات', verdict: 'Accepted', time: '0.44s', lang: 'Python 3', when: 'أمس 11:20 م', points: 300 },
  { problem: 'حقيبة السفر', verdict: 'Time Limit', time: '2.01s', lang: 'Python 3', when: 'أمس 10:47 م', points: 0 },
];

export const verdictStyle = {
  Accepted: { cls: 'badge--easy', label: 'مقبول' },
  'Wrong Answer': { cls: 'badge--hard', label: 'إجابة غلط' },
  'Time Limit': { cls: 'badge--warn', label: 'تجاوز الوقت' },
  'Memory Limit': { cls: 'badge--hard', label: 'تجاوز الذاكرة' },
  'Runtime Error': { cls: 'badge--hard', label: 'خطأ تنفيذ' },
  'Compilation Error': { cls: 'badge--muted', label: 'خطأ ترجمة' },
  Pending: { cls: 'badge--muted', label: 'جاري التصحيح' },
  'Internal Error': { cls: 'badge--hard', label: 'خطأ في المحرّك' },
};
