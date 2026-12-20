# Case study: Zaafaran, a restaurant bill the customer cannot edit

**Live.** https://zaafaran-restaurant.vercel.app · **Code.** https://github.com/moamen-altanahy/zaafaran-restaurant

Numbers below come from `status.json` (19 December 2026).

## The problem

A restaurant's online order usually goes wrong in the arithmetic: the page computes the total, the kitchen gets a different
one, VAT is added twice or not at all, and the delivery fee depends on who is asking. The second failure is the kitchen
screen: an order that can jump from placed to delivered tells nobody anything.

## What was built

An ordering system where the bill is computed on the server from the restaurant's own menu table: subtotal, 14% VAT,
delivery by zone, free delivery above 300 EGP, a 60 EGP minimum. Orders are rows in Postgres with a readable id
(ZF-YYMMDD-0001), their unit prices frozen at the time of the order, and a strict status machine (placed, confirmed,
preparing, ready, delivered, cancelled only before preparing). The kitchen screen moves orders through that machine, and the
daily report — revenue, average order, VAT due, top dishes, last seven days — is a SQL aggregate over the stored orders. The
menu is 27 real dishes with ingredients and photos from TheMealDB.

## How it is put together

Node 22 serverless functions on Vercel with Neon Postgres, the pricing and status rules as pure modules in `lib/`, a vanilla
front end with no build step, and one hardening layer for the request id, headers, budgets, logs and the error sink. Detail
in `docs/ARCHITECTURE.md`; the reasoning in `docs/DECISIONS.md`.

## The hard parts, and what was done about them

**A total the customer cannot edit.** The browser posts dishes and quantities; the server prices them from its own table and
returns the total. A cart that posts its own total is a cart that can be changed.

**Historical prices that do not move.** Each order line keeps the unit price it was placed at, so a menu update never
rewrites yesterday's invoice.

**A kitchen screen that cannot skip a step.** The state machine is code, not a dropdown, and a transition outside it is
refused.

**Reports from the orders.** Revenue and VAT due are aggregates over the stored rows, so a cancelled order changes the report
immediately.

## Numbers, measured

| Measure | Number | Where it came from |
| --- | --- | --- |
| Tests | 52 (29 unit, 23 end-to-end), 0 failed | `status.json`, 19 December 2026 |
| Coverage | 69.6% statements, 66.7% branches, 78.6% functions | the coverage summary of that run |
| Response time | p95 26.7 ms over 200 requests, 0 errors | the load test in that run |

## What is deliberately not there

No payment processing and no delivery tracking: the order ends at the kitchen. No customer accounts. Coverage is honestly
69.6% on statements because the front-end script is not covered. No restore drill recorded, and no staging deployment with
its own database.

---

# دراسة حالة: زعفران — فاتورة العميل مش قادر يعدّلها

**النسخة الشغالة.** https://zaafaran-restaurant.vercel.app · **الكود.** https://github.com/moamen-altanahy/zaafaran-restaurant

الأرقام تحت من `status.json` (19 ديسمبر 2026).

## المشكلة

طلب مطعم أونلاين عادةً بيتكسر في الحساب: الصفحة بتحسب الإجمالي، والمطبخ بيوصله رقم تاني، والضريبة بتتحسب مرتين أو مش
بتتحسب، ورسوم التوصيل بتعتمد على مين اللي بيسأل. والفشل التاني شاشة المطبخ: طلب يقدر ينط من placed لِ delivered مش بيقول
لحد أي حاجة.

## إيه اللي اتبنى

نظام طلبات الفاتورة فيه محسوبة على السيرفر من جدول منيو المطعم نفسه: الإجمالي قبل الضريبة، ضريبة 14%، توصيل حسب المنطقة،
توصيل مجاني فوق 300 جنيه، وحد أدنى 60 جنيه. والطلبات سطور في Postgres برقم مقروء (ZF-YYMMDD-0001)، وأسعار الوحدات مجمّدة
وقت الطلب، وماكينة حالات صارمة (placed, confirmed, preparing, ready, delivered، والإلغاء قبل preparing بس). وشاشة المطبخ
بتحرك الطلب في الماكينة، وتقرير اليوم — الإيراد، متوسط الطلب، الضريبة المستحقة، أعلى الأطباق، آخر سبع أيام — تجميع SQL على
الطلبات المحفوظة. والمنيو 27 طبق حقيقي بمكوناته وصوره من TheMealDB.

## إزاي مبني

دوال Node 22 serverless على Vercel مع Neon Postgres، وقواعد السعر والحالة كوحدات نقية في `lib/`، وواجهة vanilla من غير
build، وطبقة hardening واحدة للـrequest id والهيدرز والحدود واللوجات ومستقبل الأخطاء. التفاصيل في `docs/ARCHITECTURE.md`
والقرارات في `docs/DECISIONS.md`.

## أصعب الحاجات، وإيه اللي اتعمل فيها

**إجمالي العميل مش قادر يعدّله.** المتصفح بيبعت الأطباق والكميات؛ والسيرفر بيسعّرها من جدوله ويرجّع الإجمالي. سلة بتبعت
إجماليها هي سلة قابلة للتعديل.

**أسعار تاريخية مش بتتحرك.** كل سطر طلب بيحتفظ بسعر الوحدة وقت الطلب، فتحديث المنيو مستحيل يعيد كتابة فاتورة أمس.

**شاشة مطبخ مستحيل تنط خطوة.** ماكينة الحالات كود مش dropdown، والانتقال اللي براها بيترفض.

**تقارير من الطلبات.** الإيراد والضريبة المستحقة تجميعات على السطور المحفوظة، فطلب ملغي بيغيّر التقرير فورًا.

## الأرقام، مقاسة

| المقياس | الرقم | مصدره |
| --- | --- | --- |
| الاختبارات | 52 (29 unit و23 end-to-end)، صفر فاشل | `status.json`، 19 ديسمبر 2026 |
| التغطية | 69.6% statements، 66.7% branches، 78.6% functions | ملخص التغطية لنفس التشغيل |
| زمن الاستجابة | p95 = 26.7 مللي على 200 طلب، صفر أخطاء | اختبار الضغط في نفس التشغيل |

## اللي مش موجود بالقصد

مفيش دفع ولا تتبع توصيل: الطلب بينتهي عند المطبخ. مفيش حسابات عملاء. والتغطية بأمانة 69.6% على statements لأن سكربت
الواجهة مش متغطي. مفيش اختبار استعادة مسجل، ومفيش بيئة staging بقاعدة بيانات خاصة.
