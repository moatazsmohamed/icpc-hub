# تشغيل Tin جوه المشروع (MCP)

[Tin](https://tin.computer) بيشتغل كـ MCP server مستضاف على `https://app.tin.computer/mcp`، وبالتالي مفيش أي تثبيت محلي ولا مفتاح في الريبو.

الريبو فيه إعدادات جاهزة:

| الملف | الأداة |
| --- | --- |
| `.mcp.json` | Claude Code (نطاق المشروع) |
| `.cursor/mcp.json` | Cursor (نطاق المشروع) |

## Claude Code

```bash
claude mcp add --transport http tin https://app.tin.computer/mcp
```

أو استخدم `.mcp.json` اللي في الريبو على طول — Claude Code بيقراه لما تشغّل `claude` من جوه المجلد.

## Codex

```bash
codex mcp add tin --url https://app.tin.computer/mcp
```

## Cursor

`.cursor/mcp.json` موجود بالفعل. لو محتاج تضيفه يدوي: Settings → MCP → Add server، أو انسخ نفس الملف لـ `~/.cursor/mcp.json` لو عايزه في كل المشاريع.

## بعد أول تشغيل

أول مرة بتستخدم فيها Tin، بيتفتح تبويب في المتصفح لتفويض الحساب: دوس **Allow** وارجع للطرفية. بعدها Tin يقدر يقرا الريبو ويجهّز خطة الشغل.

## تنبيه

كريدت Tin ($300) مخصص لهاكاثون Judge Hackathon بس. متستخدمهوش في شغل تاني بعد الهاكاثون، ومتشاركوش مع حد برّه الفريق.

## ملاحظة أمان

`app.tin.computer` بيطلب تفويض OAuth لكل مستخدم على حدة. الإعدادات هنا مالهاش أي توكن أو سر — أي حد يفتح الريبو لازم يعمل Allow بحسابه هو.
