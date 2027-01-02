/* The page is written in Arabic. This file carries its English, so it can open in English with
   the Arabic switch beside it: the rule for every app in the portfolio. Arabic stays the source;
   nothing here changes what the API stores. */
(function () {
  var PAIRS = [
    ["(قاعدة بيانات مفتوحة) · الأسعار قائمة أسعار المطعم بالجنيه المصري · الطلبات محفوظة في PostgreSQL.", "(an open database) · prices are the restaurant's own list in Egyptian pounds · orders are stored in PostgreSQL."],
    ["اكتب الكاش اللي عدّيته، والتقرير هيقول الفرق بينه وبين اللي اليوم سجّله.", "Enter the cash you counted and the report shows the difference from what the day recorded."],
    ["الرابط بيعرض حالة الطلب ده بس، ومش بيفتح طلبات حد تاني.", "The link shows this order's status only and does not open anyone else's orders."],
    ["مفيش طلبات نشطة دلوقتي. أي طلب جديد هيظهر هنا على طول.", "No active orders right now. A new order shows up here straight away."],
    ["— البيانات تجريبية وتُمسح بعد ساعتين. Demo data, cleared after two hours.", "— demo data, cleared after two hours."],
    ["مطبخ مصري وشرقي · فرع وسط البلد", "Egyptian and Levantine kitchen · Downtown branch"],
    ["زعفران — طلبات المطعم", "Zaafaran — restaurant orders"],
    ["إدارة المنيو للمسؤولين بس.", "Menu management is for staff only."],
    ["أرقام اليوم للمسؤولين", "Today's numbers, for staff"],
    ["أو اختار استلام من الفرع.", "Or choose pickup at the branch."],
    ["محسوبة من الطلبات المحفوظة", "computed from the saved orders"],
    ["لسه مفيش طلبات النهاردة", "No orders yet today"],
    ["جاري تحميل أرقام اليوم…", "Loading today's numbers…"],
    ["صنف · الحفظ في قاعدة البيانات", "item · saved in the database"],
    ["تقرير آخر اليوم (Z)", "End-of-day report (Z)"],
    ["البيانات تجريبية", "demo data"],
    ["ج.م قبل التوصيل. ضيف أطباق بقيمة $", "EGP before delivery. Add dishes worth $"],
    ["احفظ وأغلق اليوم", "Save and close the day"],
    ["اعرض حالة الطلب", "Show the order status"],
    ["تم استلام الطلب", "Order received"],
    ["المطبخ بيحضّر", "The kitchen is preparing"],
    ["جاهز للتسليم", "Ready to deliver"],
    ["ضريبة القيمة المضافة 14", "VAT 14"],
    ["ضريبة القيمة المضافة", "VAT"],
    ["الكاش مقابل المسجّل", "Cash against the recorded"],
    ["المتوقع في الدرج", "Expected in the drawer"],
    ["الإجمالي المحصّل", "Collected total"],
    ["الإجمالي قبل الضريبة", "Total before tax"],
    ["المبيعات قبل الضريبة", "Sales before tax"],
    ["الأكثر طلباً", "Most ordered"],
    ["متوسط الطلب", "Average order"],
    ["عدد الطلبات", "Order count"],
    ["طلبات ملغية", "Cancelled orders"],
    ["طلبات جديدة", "New orders"],
    ["طلبات اليوم", "Today's orders"],
    ["ضريبة مستحقة", "VAT due"],
    ["إيراد يومي", "Daily revenue"],
    ["إيراد اليوم", "Revenue today"],
    ["آخر 7 أيام", "Last 7 days"],
    ["تقارير اليوم", "Today's reports"],
    ["حالة التشغيل", "Operating status"],
    ["رابط تتبع الطلب", "Order tracking link"],
    ["مفتاح الموظف", "Staff key"],
    ["منطقة التوصيل", "Delivery zone"],
    ["رقم الموبايل", "Mobile number"],
    ["رقم الطلب", "Order number"],
    ["تحديث الحالة", "Update the status"],
    ["تحديث الأرقام", "Refresh the numbers"],
    ["اعرض الأرقام", "Show the numbers"],
    ["افتح الإدارة", "Open management"],
    ["ابدأ التحضير", "Start preparing"],
    ["طباعة التذكرة", "Print the ticket"],
    ["انسخ الرابط", "Copy the link"],
    ["اختار الرابط وانسخه", "Select the link and copy it"],
    ["أقل قيمة للطلب $", "Minimum order $"],
    ["السعر والحالة", "Price and status"],
    ["صنف جديد", "New item"],
    ["أضف الصنف", "Add the item"],
    ["اختار من المنيو", "Choose from the menu"],
    ["مفيش طبق بالاسم ده", "No dish by that name"],
    ["تعذر تحميل المنيو: ", "Could not load the menu: "],
    ["يظهر على المنيو فورًا", "shows on the menu at once"],
    ["يتفتح من أي موبايل", "opens on any phone"],
    ["جاري التحميل…", "Loading…"],
    ["… جارٍ التحميل", "… Loading"],
    ["جاري الإرسال…", "Sending…"],
    ["تأكيد الطلب · ", "Confirm order · "],
    ["عرض السلة (", "View cart ("],
    ["الحالة الحالية", "Current status"],
    ["خطأ في الاتصال", "Connection error"],
    ["اكتب رقم الطلب", "Enter the order number"],
    ["تم إنشاء الطلب ", "Order created "],
    ["تم تحديث الطلب", "Order updated"],
    ["تم حفظ السعر", "Price saved"],
    ["تم حفظ تقرير اليوم", "The day's report is saved"],
    ["تمت إضافة الصنف", "Item added"],
    ["تمت إضافة ", "Added "],
    ["الصنف متوفر", "Item is available"],
    ["الصنف خلصان", "Item is sold out"],
    ["0 طلب نشط", "0 active orders"],
    ["طلب نشط", "active orders"],
    ["مفتوح الآن", "Open now"],
    ["جلسة تجربة ·", "Trial session ·"],
    ["إعادة · Reset", "Reset"],
    ["خروج · Exit", "Exit"],
    ["جرّبه · Try it", "Try it"],
    ["زعفران · Zaafaran", "Zaafaran"],
    ["زعفران", "Zaafaran"],
    ["المنيو للمسؤولين", "Menu for staff"],
    ["إدارة المنيو", "Menu management"],
    ["تتبع طلبك", "Track your order"],
    ["الطلب ملغي.", "The order is cancelled."],
    ["السلة فاضية.", "Your cart is empty."],
    ["تم تسليمها", "delivered"],
    ["تم التسليم", "Delivered"],
    ["قيد التحضير", "Being prepared"],
    ["جاهزة", "ready"],
    ["جاهز", "Ready"],
    ["خلصان", "Sold out"],
    ["متوفر", "Available"],
    ["مفيش طلبات", "No orders"],
    ["لا يوجد", "None"],
    ["للمسؤولين", "for staff"],
    ["أضف للسلة", "Add to cart"],
    ["المنيو", "Menu"],
    ["المطبخ", "Kitchen"],
    ["التقارير", "Reports"],
    ["السلة", "Cart"],
    ["الدرج", "Drawer"],
    ["الفرق", "Difference"],
    ["التوصيل $", "Delivery $"],
    ["التوصيل", "Delivery"],
    ["العنوان", "Address"],
    ["الاسم", "Name"],
    ["الإجمالي", "Total"],
    ["الأصناف", "Items"],
    ["حفظ", "Save"],
    ["إلغاء", "Cancel"],
    ["مجاني", "Free"],
    ["(مجاني فوق ", "(free over "],
    ["النهاردة", "today"],
    ["اليوم", "the day"],
    ["دقيقة", "min"],
    ["قطعة", "items"],
    ["جديد", "New"],
    ["بيتحضر", "Preparing"],
    ["الكل", "All"],
    ["اتنسخ", "Copied"],
    ["طلب $", "order $"],
    ["طلب", "order"],
    ["أطباق رئيسية", "Main dishes"],
    ["ساندوتشات", "Sandwiches"],
    ["حلويات", "Desserts"],
    ["مقبلات", "Starters"],
    ["فطار", "Breakfast"],
    ["دوّر على طبق… (كشري، شاورما)", "Search for a dish… (koshari, shawarma)"],
    ["استلام من الفرع", "Pickup at the branch"],
    ["وسط البلد", "Downtown"],
    ["المعادي", "Maadi"],
    ["مدينة نصر", "Nasr City"],
    ["6 أكتوبر", "6th of October"],
    ["معروض", "shown"],
    ["طبق", "dishes"],
    ["رقم موبايل مصري غير صحيح (11 رقم يبدأ ب 01)", "That is not a valid Egyptian mobile number (11 digits starting 01)"],
    ["محتاج مفتاح المطبخ (X-Staff-Key)", "The kitchen key is required (X-Staff-Key)"],
    [" جنيه قبل التوصيل", " EGP before delivery"],
    ["أقل قيمة للطلب ", "Minimum order "],
    ["مفتاح الموظف", "Staff key"],
    ["أقل قيمة للطلب", "Minimum order"],
    ["رقم موبايل", "mobile number"],
    ["بيانات الأطباق والصور من", "Dish data and pictures from"],
    ["طبق · $", "dish · $"],
    ["ج.م", "EGP"],
    ["«", "\""],
    ["»", "\""]
  ];
  PAIRS.sort(function (a, b) { return b[0].length - a[0].length; });

  var LANG = 'en';
  try { LANG = localStorage.getItem('zaafaran_lang') === 'ar' ? 'ar' : 'en'; } catch (e) {}

  function translate(text) {
    var out = text;
    for (var i = 0; i < PAIRS.length; i++) {
      if (out.indexOf(PAIRS[i][0]) !== -1) out = out.split(PAIRS[i][0]).join(PAIRS[i][1]);
    }
    return out;
  }

  var ARABIC = /[\u0600-\u06FF]/;
  // The dish names are the menu's own rows: each one carries the English the database holds for it.
  var DISHES = {};

  function dishName(text) {
    var key = text.trim();
    return DISHES[key] || null;
  }

  function walk(node) {
    if (node.nodeType === 3) {
      if (node.parentElement && node.parentElement.closest('[data-raw]')) return;
      var t = node.nodeValue;
      if (!t || !ARABIC.test(t)) return;
      var named = dishName(t);
      var next = named || translate(t);
      if (next !== t) node.nodeValue = next;
      return;
    }
    if (node.nodeType !== 1) return;
    if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;
    if (node.hasAttribute && node.hasAttribute('data-raw')) return;
    for (var i = 0; i < node.childNodes.length; i++) walk(node.childNodes[i]);
    ['placeholder', 'title', 'aria-label', 'alt'].forEach(function (attr) {
      if (node.hasAttribute && node.hasAttribute(attr)) {
        var v = node.getAttribute(attr);
        if (v && ARABIC.test(v)) {
          var named = dishName(v);
          var next = named || translate(v);
          if (next !== v) node.setAttribute(attr, next);
        }
      }
    });
  }

  function observe() {
    new MutationObserver(function (records) {
      records.forEach(function (r) {
        for (var i = 0; i < r.addedNodes.length; i++) walk(r.addedNodes[i]);
        if (r.type === 'characterData') walk(r.target);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function loadDishes(done) {
    fetch('/api/menu', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var rows = Array.isArray(data) ? data : (data && (data.dishes || data.items)) || [];
        rows.forEach(function (d) {
          if (d && d.name_ar && d.name_en) DISHES[d.name_ar.trim()] = d.name_en;
        });
      })
      .catch(function () {})
      .then(done);
  }

  function toggle() {
    try { localStorage.setItem('zaafaran_lang', LANG === 'en' ? 'ar' : 'en'); } catch (e) {}
    location.reload();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'lang-toggle';
    btn.setAttribute('lang', LANG === 'en' ? 'ar' : 'en');
    btn.textContent = LANG === 'en' ? 'العربية' : 'English';
    btn.addEventListener('click', toggle);
    var bar = document.querySelector('.topbar');
    if (bar) {
      // in the header, so it never covers the open-now badge
      btn.style.cssText = 'background:#8a2b12;border:1px solid #ffffff66;color:#fff;padding:5px 12px;' +
        'border-radius:999px;cursor:pointer;font:inherit;font-size:13px;white-space:nowrap';
      bar.appendChild(btn);
    } else {
      btn.style.cssText = 'position:fixed;top:12px;inset-inline-end:12px;z-index:2147483001;' +
        'background:#8a2b12;border:1px solid #ffffff66;color:#fff;padding:6px 12px;border-radius:6px;' +
        'cursor:pointer;font:inherit;font-size:13px;box-shadow:0 2px 10px rgba(0,0,0,.18)';
      document.body.appendChild(btn);
    }
    if (LANG !== 'en') return;

    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    // The dish names arrive with their own English, so the first walk waits for them: translating a
    // dish name word by word before it lands would leave half a name behind.
    loadDishes(function () {
      walk(document.body);
      document.title = translate(document.title);
      observe();
    });
  });
})();
