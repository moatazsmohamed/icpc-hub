/**
 * خرائط عرض صغيرة (مش بيانات): نصوص صعوبة المسألة، ألوان الحكم، وكود البداية
 * اللي بيفتح في المحرر قبل ما الطالب يكتب.
 */

export const difficultyAr = { Easy: 'سهل', Medium: 'متوسط', Hard: 'صعب' };

/**
 * قوالب بداية عامة لكل لغة — قراءة الإدخال وطباعة الناتج وبس.
 *
 * قبل كده كانت قوالب Graphs/BFS ثابتة على كل مسألة، فالمحرر كان بيفتح على
 * «Count Divisible by K» بقوالب جراف. القالب دلوقتي محايد، والطالب يبني عليه.
 */
export const starterCode = {
  cpp: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // اقرأ الإدخال هنا، واطبع الناتج بالشكل المطلوب في المسألة.
    // TODO: write your solution here

    return 0;
}`,
  python: `import sys


def main():
    data = sys.stdin.buffer.read().split()
    if not data:
        return
    # اقرأ الإدخال من data، واطبع الناتج بالشكل المطلوب في المسألة.
    # TODO: write your solution here


main()`,
  java: `import java.io.*;
import java.util.*;

public class Main {
    public static void main(String[] args) throws IOException {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        // اقرأ الإدخال من br، واطبع الناتج بالشكل المطلوب في المسألة.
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

