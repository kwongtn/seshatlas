# M9 slice W1b: zh-CN wording for review (sessions in the reading screens)

Area `professionalSession` (`apps/web/src/lib/i18n/{en,zh-CN}/professional-session.ts`, generated `zh-TW/professional-session.ts`), written 2026-11-19. The orchestrator merges this file into `docs/WORDING-REVIEW.md` as the subsection "M9 (Professional): sessions in the reading screens (`professionalSession`, W1b)". Mechanics only (P2): labels, hints and errors; the summary and the booking reference are the person's own words and the app writes none of them.

## Badge and the choice in the reading form

- `professionalSession.badge` · **English:** Session · **简体中文:** 咨询
- `professionalSession.kind.label` · **English:** Kind of entry · **简体中文:** 记录类型
- `professionalSession.kind.reading` · **English:** Reading · **简体中文:** 占卜
- `professionalSession.kind.session` · **English:** Session · **简体中文:** 咨询
- `professionalSession.kind.hint` · **English:** A session is a reading you did for a client. It also records the length, the fee and a summary your client may read in a report. Reports are made later, from the saved session; nothing is sent anywhere. · **简体中文:** 咨询是你为客户做的一次占卜。它还会记录时长、费用，以及客户可以在报告里读到的摘要。报告以后再从保存好的咨询生成；不会向任何地方发送内容。

## Session fields (new and edit reading form)

- `professionalSession.fields.legend` · **English:** Session details · **简体中文:** 咨询详情
- `professionalSession.client.label` · **English:** Client · **简体中文:** 客户
- `professionalSession.client.find` · **English:** Find a client · **简体中文:** 查找客户
- `professionalSession.client.findHint` · **English:** Only people marked as clients are listed. · **简体中文:** 只列出已标为客户的人。
- `professionalSession.client.change` · **English:** Change client · **简体中文:** 更换客户
- `professionalSession.client.none` · **English:** You have not added a client yet. A session is always for a client. · **简体中文:** 你还没有添加客户。咨询总是为某位客户而做。
- `professionalSession.client.add` · **English:** Add a client · **简体中文:** 添加客户
- `professionalSession.client.addNote` · **English:** What you have entered here is kept on this device while you do. · **简体中文:** 你在这里已填的内容会留在本设备上。
- `professionalSession.client.required` · **English:** Choose the client this session is for. · **简体中文:** 请选择这次咨询的客户。
- `professionalSession.client.notClient` · **English:** This person is not marked as a client. Choose a client, or mark them as a client on their own page first. · **简体中文:** 这个人没有被标为客户。请选择一位客户，或先在他的页面上把他标为客户。
- `professionalSession.duration.label` · **English:** Length in minutes · **简体中文:** 时长（分钟）
- `professionalSession.duration.hint` · **English:** Optional. Whole minutes, from 1 to 1440. · **简体中文:** 可选。整数分钟，1 到 1440。
- `professionalSession.duration.error` · **English:** Enter whole minutes from 1 to 1440, or leave it empty. · **简体中文:** 请输入 1 到 1440 的整数分钟，或留空。
- `professionalSession.mode.label` · **English:** How it was held · **简体中文:** 进行方式
- `professionalSession.mode` · **English:** {mode, select, in_person {In person} online {Online} email {By email} recorded {Recorded} other {{mode}}} · **简体中文:** {mode, select, in_person {当面} online {线上} email {电子邮件} recorded {录制} other {{mode}}}
- `professionalSession.fee.label` · **English:** Fee · **简体中文:** 费用
- `professionalSession.fee.hint` · **English:** Optional. You see it here; a report shows it only if you include it. · **简体中文:** 可选。你在这里能看到费用；报告只有在你选择包含时才会显示。
- `professionalSession.fee.error` · **English:** Enter an amount of 0 or more with at most two decimals, or leave it empty. · **简体中文:** 请输入不小于 0、最多两位小数的金额，或留空。
- `professionalSession.currency.label` · **English:** Currency · **简体中文:** 币种
- `professionalSession.currency.hint` · **English:** Three letters, such as EUR or MYR. · **简体中文:** 三个字母，例如 EUR 或 MYR。
- `professionalSession.currency.error` · **English:** Use a three-letter currency code, such as EUR. · **简体中文:** 请使用三个字母的币种代码，例如 EUR。
- `professionalSession.booking.label` · **English:** Booking reference or link · **简体中文:** 预约编号或链接
- `professionalSession.booking.hint` · **English:** Optional. Free text or a web link, for example to your booking tool. Seshatlas only keeps it. · **简体中文:** 可选。可以是文字，也可以是网页链接，例如你的预约工具。Seshatlas 只负责保存。
- `professionalSession.summary.label` · **English:** Summary for the client · **简体中文:** 给客户的摘要
- `professionalSession.summary.hint` · **English:** Optional. Your own words, as you want your client to read them. A report for this client prints this text as written; Seshatlas never writes or changes it. · **简体中文:** 可选。用你自己的话，按你希望客户读到的方式来写。这位客户的报告会按原样打印这段文字；Seshatlas 不会撰写或修改它。

## Session card (reading page)

- `professionalSession.card.title` · **English:** Session · **简体中文:** 咨询
- `professionalSession.card.duration` · **English:** Length · **简体中文:** 时长
- `professionalSession.card.minutes` · **English:** {count, plural, one {# minute} other {# minutes}} · **简体中文:** {count, plural, other {# 分钟}}
- `professionalSession.card.mode` · **English:** Held · **简体中文:** 进行方式
- `professionalSession.card.fee` · **English:** Fee · **简体中文:** 费用
- `professionalSession.card.feeNote` · **English:** Only you see this. A report includes it only if you choose to. · **简体中文:** 只有你能看到。报告只有在你选择时才会包含它。
- `professionalSession.card.booking` · **English:** Booking reference · **简体中文:** 预约编号
- `professionalSession.card.summary` · **English:** Shared with the client in reports · **简体中文:** 报告中会与客户分享
- `professionalSession.card.summaryEmpty` · **English:** No summary written yet. · **简体中文:** 还没有写摘要。
- `professionalSession.card.report` · **English:** Create a report · **简体中文:** 生成报告
## Existing strings whose text changed (the calendar feed now lists sessions)

- `settings.ics.lead` · **English:** Subscribe from a calendar app to see when your predictions are due for a check-in. Your sessions with clients appear too, each only as “Seshatlas session” with a link back: never a name, a question, a fee or a summary. · **简体中文:** 在日历应用中订阅，即可看到各项预测何时需要回顾。你与客户的咨询也会出现在里面，每条只显示为“Seshatlas session”并带有返回链接：不含姓名、问题、费用或摘要。
- `help.app.ics-feed.short` · **English:** … It lists a 30-minute event for each prediction that is waiting for its check-in, and an event for each session with a client. · **简体中文:** …每条等待回顾的预测，在里面都是一个 30 分钟的日程；与客户的每次咨询也是一个日程。
- `help.app.ics-feed.body` · **English:** Each check-in event is titled “Seshatlas check-in” and links to the reading; the prediction’s own text is not in the feed. Each session event is titled “Seshatlas session” and links to the session; it lasts as long as the session you recorded (30 minutes when none), and holds no name, question, fee or summary. … · **简体中文:** 每个回顾日程的标题都是“Seshatlas check-in”，并带有指向那次占卜的链接；预测的文字本身不在订阅内容里。每个咨询日程的标题是“Seshatlas session”，带有指向那次咨询的链接，时长与你记录的一致（没记录时为 30 分钟），里面没有姓名、问题、费用或摘要。…

## Key terms

- Session · **简体中文:** 咨询 (as `professionalSettings` and `professionalReport` already write it). Client · 客户. Report · 报告 (the link "Create a report" is 生成报告).
- How it was held · 进行方式; in person 当面, online 线上, by email 电子邮件, recorded 录制.
- Booking reference · 预约编号; "Shared with the client in reports" · 报告中会与客户分享.

## For a native reader

- `browse.kind` (the Filter panel, existing) writes a session as 连场占卜, while every M9 string writes 咨询. Should the filter word follow 咨询? (Not changed: `browse.ts` is not W1b's.)
- Is 进行方式 the natural label for "how it was held" (in person, online, by email, recorded), or would 形式 read better?
- The feed text keeps the title “Seshatlas session” in English on purpose: it is the literal event title the server writes and a calendar app shows.
- zh-TW is machine converted: 生成報告 would be 產生報告 in Taiwan usage, 諮詢 is right as converted. A term pair in `zh-TW/overrides.ts` (not W1b's file) would fix the first.
