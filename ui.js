"use strict";
// The customer and kitchen interface. One page, five tabs, no framework: the state lives here,
// render() turns it into HTML and bind() attaches the handlers to what it just rendered.
const app = document.getElementById('app');
const cartCount = document.getElementById('cartCount');
const CART_KEY = 'zaafaran_cart_v2';
const state = {
    tab: 'menu',
    dishes: [],
    config: null,
    cart: JSON.parse(localStorage.getItem(CART_KEY) || '[]'),
    category: 'الكل',
    query: '',
    zone: 'maadi',
    placed: null,
    trackToken: '',
    trackId: '',
    track: null,
    kitchen: [],
    dishesAdmin: [],
    stats: null,
    demo: null,
    z: null,
    statsError: '',
    error: '',
    busy: false,
};
const API_BASE = location.hostname.endsWith('github.io') ? 'https://zaafaran-restaurant.vercel.app' : '';
// The reports screen is the owner's screen: the API answers it only to a caller holding the staff
// key. The page asks for it once and keeps it for the session, never in the URL of a shared link.
const STAFF_KEY = 'zaafaran.staff';
const staffKey = () => sessionStorage.getItem(STAFF_KEY) || '';
const saveStaffKey = (v) => {
    if (v)
        sessionStorage.setItem(STAFF_KEY, v);
    else
        sessionStorage.removeItem(STAFF_KEY);
};
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const money = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ج.م';
function byId(id) {
    return document.getElementById(id);
}
function apiHeaders() {
    const h = { 'Content-Type': 'application/json' };
    const k = staffKey();
    if (k)
        h['x-staff-key'] = k; // the header the API actually reads for the staff screens
    return h;
}
async function api(path, options) {
    const headers = Object.assign(apiHeaders(), (options && options.headers) || {});
    const res = await fetch(API_BASE + '/api/' + path, Object.assign({}, options || {}, { headers }));
    const data = (await res.json().catch(() => ({})));
    if (!res.ok)
        throw new Error(String(data.error || 'خطأ في الاتصال'));
    return data;
}
function saveCart() {
    localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
    const n = state.cart.reduce((s, l) => s + l.qty, 0);
    cartCount.textContent = String(n);
    cartCount.style.display = n ? 'block' : 'none';
    updateCartBar();
}
function cartTotal() {
    return state.cart.reduce((s, l) => s + l.price * l.qty, 0);
}
function updateCartBar() {
    let bar = byId('cartBar');
    if (!bar) {
        bar = document.createElement('button');
        bar.id = 'cartBar';
        bar.type = 'button';
        bar.onclick = () => setTab('cart');
        document.body.appendChild(bar);
    }
    const n = state.cart.reduce((s, l) => s + l.qty, 0);
    bar.hidden = !n || state.tab !== 'menu';
    bar.textContent = 'عرض السلة (' + n + ') · ' + money(cartTotal());
}
function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) {
        const created = document.createElement('div');
        created.className = 'toast';
        document.body.appendChild(created);
        el = created;
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = window.setTimeout(() => el && el.classList.remove('show'), 1900);
}
function setTab(tab) {
    state.tab = tab;
    state.error = '';
    document.querySelectorAll('#tabbar button').forEach((b) => {
        const btn = b;
        btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    render();
    if (tab === 'kitchen')
        loadKitchen();
    if (tab === 'reports') {
        loadStats();
        loadZ();
    }
    if (tab === 'manage')
        loadMenuAdmin();
    window.scrollTo({ top: 0 });
}
function dishCard(d) {
    return `<article class="dish">
    <img src="${d.image_url}" alt="${d.name_ar}" loading="lazy">
    <div class="body">
      <h3>${d.name_ar}</h3>
      <p class="desc" data-raw>${esc(d.description || '')}</p>
      <div class="row">
        <div class="price">${money(d.price)} <small>· ${d.prep_minutes} دقيقة</small></div>
        <button class="add" data-add="${d.id}">أضف للسلة</button>
      </div>
    </div>
  </article>`;
}
function renderMenu() {
    const cats = ['الكل', ...new Set(state.dishes.map((d) => d.category))];
    const q = state.query.trim();
    const list = state.dishes.filter((d) => (state.category === 'الكل' || d.category === state.category) &&
        (!q || d.name_ar.includes(q) || d.name_en.toLowerCase().includes(q.toLowerCase())));
    return `
  <div class="section-title"><h2>المنيو</h2><span>${state.dishes.length} طبق · ${list.length} معروض</span></div>
  <input class="search" id="search" placeholder="دوّر على طبق… (كشري، شاورما)" value="${esc(state.query)}">
  <div class="chips">${cats.map((c) => `<button class="chip ${c === state.category ? 'active' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>
  <div class="menu-grid">${list.map(dishCard).join('') || '<div class="empty">مفيش طبق بالاسم ده</div>'}</div>`;
}
function renderCart() {
    if (!state.cart.length) {
        return `<div class="section-title"><h2>السلة</h2></div><div class="empty">السلة فاضية.<br><button class="primary" id="toMenu">اختار من المنيو</button></div>`;
    }
    const config = state.config;
    const sub = cartTotal();
    const zone = config.zones[state.zone];
    const vat = Math.round(sub * config.vat_rate * 100) / 100;
    const freeDelivery = state.zone !== 'pickup' && sub >= config.free_delivery_min;
    const fee = state.zone === 'pickup' || freeDelivery ? 0 : zone.fee;
    const total = Math.round((sub + vat + fee) * 100) / 100;
    const belowMin = sub < config.min_order && state.zone !== 'pickup';
    return `
  <div class="section-title"><h2>السلة</h2><span>${state.cart.reduce((s, l) => s + l.qty, 0)} قطعة</span></div>
  <div class="card">
    ${state.cart
        .map((l) => `<div class="cart-line">
        <div class="name">${l.name}<br><small class="tag">${money(l.price)}</small></div>
        <div class="qty">
          <button data-dec="${l.id}">−</button><span>${l.qty}</span><button data-inc="${l.id}">+</button>
        </div>
        <b>${money(l.price * l.qty)}</b>
      </div>`)
        .join('')}
    <div class="totals"><span>الإجمالي قبل الضريبة</span><span>${money(sub)}</span></div>
    <div class="totals"><span>ضريبة القيمة المضافة 14%</span><span>${money(vat)}</span></div>
    <div class="totals"><span>التوصيل ${freeDelivery ? '(مجاني فوق ' + config.free_delivery_min + ' ج.م)' : ''}</span><span>${fee ? money(fee) : 'مجاني'}</span></div>
    <div class="totals grand"><span>الإجمالي</span><span>${money(total)}</span></div>
  </div>
  <div class="card">
    <label>منطقة التوصيل</label>
    <select id="zone">${Object.entries(config.zones)
        .map(([k, v]) => `<option value="${k}" ${k === state.zone ? 'selected' : ''}>${v.label}${v.fee ? ' — ' + v.fee + ' ج.م' : ''}</option>`)
        .join('')}</select>
    <label>الاسم</label><input id="cname" placeholder="اسم صاحب الطلب">
    <label>رقم الموبايل</label><input id="cphone" inputmode="numeric" placeholder="01xxxxxxxxx">
    <label>العنوان</label><input id="caddr" placeholder="الشارع، رقم العمارة، الدور">
    ${belowMin ? `<div class="err">أقل قيمة للطلب ${config.min_order} ج.م قبل التوصيل. ضيف أطباق بقيمة ${money(config.min_order - sub)} أو اختار استلام من الفرع.</div>` : ''}
    ${state.error ? `<div class="err">${esc(state.error)}</div>` : ''}
    <button class="primary" id="place" ${state.busy || belowMin ? 'disabled' : ''}>${state.busy ? 'جاري الإرسال…' : 'تأكيد الطلب · ' + money(total)}</button>
  </div>`;
}
function renderTrack() {
    const o = state.track;
    if (!o) {
        return `<div class="section-title"><h2>تتبع طلبك</h2></div>
    <div class="card">
      <label>رقم الطلب</label>
      <input id="trackId" placeholder="ZF-261204-0001" value="${state.trackId}">
      <button class="primary" id="trackBtn">اعرض حالة الطلب</button>
      ${state.error ? `<div class="err">${esc(state.error)}</div>` : ''}
    </div>`;
    }
    const steps = [
        ['new', 'تم استلام الطلب'],
        ['preparing', 'المطبخ بيحضّر'],
        ['ready', 'جاهز'],
        ['delivered', 'تم التسليم'],
    ];
    const idx = steps.findIndex((s) => s[0] === o.status);
    // The link he can share: it carries a signed token, so opening it shows this order only.
    const share = state.trackToken
        ? `<div class="card"><div class="section-title"><h2>رابط تتبع الطلب</h2><span>يتفتح من أي موبايل</span></div>
      <input id="trackLink" readonly value="${esc(location.origin + '/track/' + state.trackToken)}">
      <button class="ghost" id="copyLink" type="button">انسخ الرابط</button>
      <p class="desc">الرابط بيعرض حالة الطلب ده بس، ومش بيفتح طلبات حد تاني.</p></div>`
        : '';
    return `<div class="section-title"><h2>طلب ${o.public_id}</h2><span>${new Date(o.created_at).toLocaleString('ar-EG')}</span></div>
  <div class="card">
    <ul class="timeline">${steps
        .map((s, i) => `<li class="${o.status === 'cancelled' ? '' : i < idx ? 'done' : i === idx ? 'current' : ''}">
      <b>${s[1]}</b><small>${i === idx ? 'الحالة الحالية' : i < idx ? 'تم' : 'لسه'}</small></li>`)
        .join('')}</ul>
    ${o.status === 'cancelled' ? '<div class="err">الطلب ملغي.</div>' : ''}
    <div class="totals"><span>الإجمالي</span><span>${money(o.total)}</span></div>
    <div class="totals"><span>التوصيل</span><span>${o.delivery_fee > 0 ? money(o.delivery_fee) : 'مجاني'}</span></div>
    ${o.items.map((i) => `<div class="cart-line"><span class="name">${i.name_snapshot} × ${i.qty}</span><b>${money(i.line_total)}</b></div>`).join('')}
    <button class="ghost" id="trackRefresh" style="margin-top:12px">تحديث الحالة</button>
  </div>`;
}
function ticketHtml(o) {
    const config = state.config;
    const zone = config.zones[o.zone] ? config.zones[o.zone].label : o.zone;
    const when = new Date().toLocaleString('en-GB', { hour12: false });
    const lines = o.items
        .map((i) => `<div class="tline"><span>${esc(i.name)}</span><b>× ${i.qty}</b></div>`)
        .join('');
    return `<div class="tshop">زعفران · Zaafaran</div>
  <div class="tnum">${esc(o.public_id)}</div>
  <div class="tmeta">${esc(when)}</div>
  <div class="tmeta">${esc(zone)} · ${esc(o.phone)}</div>
  <hr>
  ${lines}
  <hr>
  <div class="tline"><span>الإجمالي</span><b>${money(o.total)}</b></div>
  <div class="tmeta">${esc(o.customer_name)}</div>
  <div class="tmeta">${o.status === 'new' ? 'جديد' : config.labels[o.status]}</div>`;
}
function renderKitchen() {
    const config = state.config;
    if (!state.kitchen.length)
        return `<div class="section-title"><h2>المطبخ</h2><span>0 طلب نشط</span></div><div class="empty">مفيش طلبات نشطة دلوقتي. أي طلب جديد هيظهر هنا على طول.</div>`;
    const card = (o) => `<div class="card kcard ${o.status}">
    <div class="khead"><b>${o.public_id}</b><span class="tag">${config.labels[o.status]}</span></div>
    <div class="kitems">${esc(o.items.map((i) => i.name + ' × ' + i.qty).join(' · '))}</div>
    <div class="kitems">${esc(o.customer_name)} · ${esc(o.phone)} · ${config.zones[o.zone] ? config.zones[o.zone].label : o.zone} · ${money(o.total)}</div>
    <div class="kactions">
      ${o.status === 'new' ? `<button class="go" data-move="${o.public_id}" data-to="preparing">ابدأ التحضير</button>` : ''}
      ${o.status === 'preparing' ? `<button class="go" data-move="${o.public_id}" data-to="ready">جاهز</button>` : ''}
      ${o.status === 'ready' ? `<button class="go" data-move="${o.public_id}" data-to="delivered">تم التسليم</button>` : ''}
      ${o.status === 'new' || o.status === 'preparing' ? `<button class="bad" data-move="${o.public_id}" data-to="cancelled">إلغاء</button>` : ''}
      <button class="ghost" data-print="${o.public_id}" type="button">طباعة التذكرة</button>
    </div>
  </div>`;
    const columns = [['new', 'جديد'], ['preparing', 'بيتحضر'], ['ready', 'جاهز للتسليم']];
    const orders = state.kitchen;
    return `<div class="section-title"><h2>المطبخ</h2><span>${orders.length} طلب نشط</span></div>
  <div class="board">${columns
        .map(([status, title]) => {
        const list = orders.filter((o) => o.status === status);
        return `<section class="column"><h3>${title} <span>${list.length}</span></h3>${list.map(card).join('') || '<p class="empty">مفيش طلبات</p>'}</section>`;
    })
        .join('')}</div>`;
}
// The owner's screen: add a dish, change a price, mark one sold out. Every save is a row in the
// database, so the customer menu and the dashboard see it on the next load.
async function loadMenuAdmin() {
    try {
        state.dishesAdmin = (await api('menu?v=' + Date.now())).dishes;
    }
    catch (e) {
        state.statsError = e.message;
    }
    if (state.tab === 'manage')
        render();
}
function renderManage() {
    if (!staffKey()) {
        return `<div class="section-title"><h2>إدارة المنيو</h2><span>للمسؤولين</span></div>
  <div class="card">
    <div class="section-title"><h2>المنيو للمسؤولين</h2><span>مفتاح الموظف</span></div>
    <p class="desc">${esc(state.statsError || 'إدارة المنيو للمسؤولين بس.')}</p>
    <input class="search" id="staffKey" placeholder="مفتاح الموظف" value="" autocomplete="off">
    <button class="add" id="staffGo" style="margin-top:10px">افتح الإدارة</button>
  </div>`;
    }
    const list = state.dishesAdmin || [];
    return `<div class="section-title"><h2>إدارة المنيو</h2><span>${list.length} صنف · الحفظ في قاعدة البيانات</span></div>
  <div class="card">
    <div class="section-title"><h2>صنف جديد</h2><span>يظهر على المنيو فورًا</span></div>
    <input class="search" id="newName" placeholder="اسم الصنف" autocomplete="off">
    <div class="row" style="gap:8px;margin-top:8px;display:flex;flex-wrap:wrap">
      <input class="search" id="newPrice" placeholder="السعر" inputmode="decimal" style="max-width:110px">
      <input class="search" id="newCategory" placeholder="القسم" style="max-width:150px">
      <button class="add" id="newGo" type="button">أضف الصنف</button>
    </div>
  </div>
  <div class="card">
    <div class="section-title"><h2>الأصناف</h2><span>السعر والحالة</span></div>
    ${list.map((d) => `<div class="top-item" data-dish="${d.id}">
      <span>${esc(d.name_ar)}</span>
      <b><input class="search" data-price="${d.id}" value="${d.price}" inputmode="decimal" style="max-width:96px">
      <button class="ghost" data-save="${d.id}" type="button">حفظ</button>
      <button class="ghost" data-toggle="${d.id}" data-avail="${d.available ? '1' : '0'}" type="button">${d.available ? 'متوفر' : 'خلصان'}</button></b>
    </div>`).join('')}
  </div>`;
}
function renderReports() {
    const s = state.stats;
    if (!s) {
        if (!state.statsError) {
            return `<div class="section-title"><h2>التقارير</h2></div><div class="empty">جاري تحميل أرقام اليوم…</div>`;
        }
        return `<div class="section-title"><h2>التقارير</h2><span>للمسؤولين</span></div>
  <div class="card">
    <div class="section-title"><h2>أرقام اليوم للمسؤولين</h2><span>مفتاح الموظف</span></div>
    <p class="desc">${esc(state.statsError)}</p>
    <input class="search" id="staffKey" placeholder="مفتاح الموظف" value="${esc(staffKey())}" autocomplete="off">
    <button class="add" id="staffGo" style="margin-top:10px">اعرض الأرقام</button>
  </div>`;
    }
    const maxRev = Math.max(1, ...s.week.map((w) => Number(w.revenue)));
    return `<div class="section-title"><h2>تقارير اليوم</h2><span>محسوبة من الطلبات المحفوظة</span></div>
  <div class="kpis">
    <div class="kpi"><span>طلبات اليوم</span><b>${s.totals.orders}</b></div>
    <div class="kpi"><span>إيراد اليوم</span><b>${money(s.totals.revenue)}</b></div>
    <div class="kpi"><span>متوسط الطلب</span><b>${money(s.totals.avg_order)}</b></div>
    <div class="kpi"><span>ضريبة مستحقة</span><b>${money(s.totals.vat)}</b></div>
  </div>
  <div class="card">
    <div class="section-title"><h2>الأكثر طلباً</h2><span>اليوم</span></div>
    ${s.top.length ? s.top.map((t) => `<div class="top-item"><span>${t.name}</span><b>${t.qty} × · ${money(t.revenue)}</b></div>`).join('') : '<div class="empty">لسه مفيش طلبات النهاردة</div>'}
  </div>
  <div class="card">
    <div class="section-title"><h2>آخر 7 أيام</h2><span>إيراد يومي</span></div>
    <div class="bars">${s.week.map((w) => `<div class="bar"><i style="height:${Math.round((Number(w.revenue) / maxRev) * 90)}px"></i><span>${w.day}</span></div>`).join('') || '<div class="empty">لا يوجد</div>'}</div>
  </div>
  <div class="card">
    <div class="section-title"><h2>حالة التشغيل</h2><span>النهاردة</span></div>
    <div class="top-item"><span>طلبات جديدة</span><b>${s.live.new_orders}</b></div>
    <div class="top-item"><span>قيد التحضير</span><b>${s.live.preparing}</b></div>
    <div class="top-item"><span>جاهزة</span><b>${s.live.ready}</b></div>
    <div class="top-item"><span>تم تسليمها</span><b>${s.live.delivered}</b></div>
    <button class="ghost" id="statsRefresh" style="margin-top:10px">تحديث الأرقام</button>
  </div>
  ${renderZ()}`;
}
// The end of the day: the takings from the same rows the dashboard reads, and the cash the owner
// counted against what the day says should be in the drawer.
function renderZ() {
    const z = state.z;
    if (!z)
        return `<div class="card"><div class="section-title"><h2>تقرير آخر اليوم (Z)</h2></div><p class="desc">جاري التحميل…</p></div>`;
    const s2 = z.sales;
    const diff = z.cash ? z.cash.difference : 0;
    const diffCls = z.cash ? (Math.abs(diff) < 0.01 ? 'pos' : 'neg') : '';
    return `<div class="card">
    <div class="section-title"><h2>تقرير آخر اليوم (Z)</h2><span>${esc(z.day)}</span></div>
    <div class="kpis">
      <div class="kpi"><span>عدد الطلبات</span><b>${s2.orders}</b></div>
      <div class="kpi"><span>المبيعات قبل الضريبة</span><b>${money(s2.sales)}</b></div>
      <div class="kpi"><span>ضريبة القيمة المضافة</span><b>${money(s2.vat)}</b></div>
      <div class="kpi"><span>الإجمالي المحصّل</span><b>${money(s2.gross)}</b></div>
    </div>
    <div class="top-item"><span>التوصيل</span><b>${money(s2.delivery)}</b></div>
    <div class="top-item"><span>متوسط الطلب</span><b>${money(s2.average)}</b></div>
    <div class="top-item"><span>طلبات ملغية</span><b>${s2.cancelled}</b></div>
    ${z.by_zone.map((x) => `<div class="top-item"><span>${esc(x.zone)}</span><b>${money(x.gross)} · ${x.orders} طلب</b></div>`).join('')}
    <div class="section-title" style="margin-top:12px"><h2>الدرج</h2><span>الكاش مقابل المسجّل</span></div>
    <div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      <input class="search" id="zCounted" placeholder="الكاش الموجود" inputmode="decimal" value="${z.cash ? z.cash.counted : ''}">
      <input class="search" id="zNonCash" placeholder="فيزا وأونلاين" inputmode="decimal" value="${z.cash ? z.cash.non_cash : ''}">
      <button class="add" id="zSave" type="button">احفظ وأغلق اليوم</button>
    </div>
    ${z.cash ? `<div class="top-item"><span>المتوقع في الدرج</span><b>${money(z.cash.expected_cash)}</b></div>
    <div class="top-item"><span>الفرق</span><b class="${diffCls}">${money(z.cash.difference)}</b></div>` :
        '<p class="desc">اكتب الكاش اللي عدّيته، والتقرير هيقول الفرق بينه وبين اللي اليوم سجّله.</p>'}
  </div>`;
}
function render() {
    const views = {
        menu: renderMenu,
        cart: renderCart,
        track: renderTrack,
        kitchen: renderKitchen,
        manage: renderManage,
        reports: renderReports,
    };
    app.dataset.view = state.tab;
    app.innerHTML = (views[state.tab] || renderMenu)();
    updateCartBar();
    const back = byId('toMenu');
    if (back)
        back.onclick = () => setTab('menu');
    bind();
}
function bind() {
    document.querySelectorAll('[data-add]').forEach((b) => {
        b.onclick = () => {
            const d = state.dishes.find((x) => x.id === Number(b.dataset.add));
            if (!d)
                return;
            const line = state.cart.find((l) => l.id === d.id);
            if (line)
                line.qty++;
            else
                state.cart.push({ id: d.id, name: d.name_ar, price: Number(d.price), qty: 1 });
            saveCart();
            toast('تمت إضافة ' + d.name_ar);
        };
    });
    document.querySelectorAll('[data-inc]').forEach((b) => {
        b.onclick = () => {
            const l = state.cart.find((x) => x.id === Number(b.dataset.inc));
            if (l)
                l.qty++;
            saveCart();
            render();
        };
    });
    document.querySelectorAll('[data-dec]').forEach((b) => {
        b.onclick = () => {
            const i = state.cart.findIndex((x) => x.id === Number(b.dataset.dec));
            if (i < 0)
                return;
            state.cart[i].qty--;
            if (state.cart[i].qty <= 0)
                state.cart.splice(i, 1);
            saveCart();
            render();
        };
    });
    document.querySelectorAll('[data-cat]').forEach((b) => {
        b.onclick = () => {
            state.category = String(b.dataset.cat);
            render();
        };
    });
    const search = byId('search');
    if (search)
        search.oninput = (e) => {
            const target = e.target;
            state.query = target.value;
            const v = target.value;
            render();
            const s2 = byId('search');
            if (s2) {
                s2.focus();
                s2.value = v;
                s2.setSelectionRange(v.length, v.length);
            }
        };
    const zone = byId('zone');
    if (zone)
        zone.onchange = (e) => {
            state.zone = e.target.value;
            render();
        };
    const place = byId('place');
    if (place)
        place.onclick = () => void placeOrder();
    const tb = byId('trackBtn');
    if (tb)
        tb.onclick = () => void trackOrder(byId('trackId').value.trim());
    const tr = byId('trackRefresh');
    if (tr)
        tr.onclick = () => void trackOrder(state.track ? state.track.public_id : '');
    const sr = byId('statsRefresh');
    if (sr)
        sr.onclick = () => void loadStats();
    document.querySelectorAll('[data-save]').forEach((b) => {
        b.onclick = async () => {
            const id = b.dataset.save;
            const input = document.querySelector('[data-price="' + id + '"]');
            try {
                await api('menu/' + id, { method: 'PATCH', body: JSON.stringify({ price: Number(input?.value) }) });
                toast('تم حفظ السعر');
                await loadMenuAdmin();
                await boot();
            }
            catch (e) {
                toast(e.message);
            }
        };
    });
    document.querySelectorAll('[data-toggle]').forEach((b) => {
        b.onclick = async () => {
            const id = b.dataset.toggle;
            const next = b.dataset.avail !== '1';
            try {
                await api('menu/' + id, { method: 'PATCH', body: JSON.stringify({ available: next }) });
                toast(next ? 'الصنف متوفر' : 'الصنف خلصان');
                await loadMenuAdmin();
                await boot();
            }
            catch (e) {
                toast(e.message);
            }
        };
    });
    document.querySelectorAll('[data-print]').forEach((b) => {
        b.onclick = () => {
            const o = state.kitchen.find((k) => k.public_id === b.dataset.print);
            if (!o)
                return;
            const ticket = byId('ticket');
            if (!ticket)
                return;
            ticket.innerHTML = ticketHtml(o);
            ticket.classList.add('on');
            // the browser prints only the ticket: everything else is hidden by the print stylesheet.
            // It stays on screen until the print dialog has actually finished with it.
            const clear = () => ticket.classList.remove('on');
            window.addEventListener('afterprint', clear, { once: true });
            window.print();
            setTimeout(clear, 1500);
        };
    });
    const zSave = byId('zSave');
    if (zSave) {
        zSave.onclick = async () => {
            const counted = byId('zCounted');
            const nonCash = byId('zNonCash');
            try {
                state.z = await api('z', { method: 'POST', body: JSON.stringify({
                        counted: Number(counted && counted.value || 0),
                        non_cash: Number(nonCash && nonCash.value || 0),
                    }) });
                toast('تم حفظ تقرير اليوم');
                render();
            }
            catch (e) {
                toast(e.message);
            }
        };
    }
    const copyLink = byId('copyLink');
    if (copyLink) {
        copyLink.onclick = async () => {
            const input = byId('trackLink');
            if (!input)
                return;
            try {
                await navigator.clipboard.writeText(input.value);
                toast('اتنسخ');
            }
            catch {
                input.select();
                toast('اختار الرابط وانسخه');
            }
        };
    }
    const newGo = byId('newGo');
    if (newGo) {
        newGo.onclick = async () => {
            const name = byId('newName');
            const price = byId('newPrice');
            const category = byId('newCategory');
            try {
                await api('menu', { method: 'POST', body: JSON.stringify({
                        name_ar: (name && name.value || '').trim(),
                        price: Number(price && price.value),
                        category: (category && category.value || '').trim() || undefined,
                    }) });
                toast('تمت إضافة الصنف');
                await loadMenuAdmin();
                await boot();
            }
            catch (e) {
                toast(e.message);
            }
        };
    }
    const keyGo = byId('staffGo');
    if (keyGo) {
        keyGo.onclick = () => {
            const input = byId('staffKey');
            saveStaffKey((input && input.value || '').trim());
            state.stats = null;
            state.z = null;
            state.statsError = '';
            render();
            void loadStats();
            void loadZ();
        };
    }
    document.querySelectorAll('[data-move]').forEach((b) => {
        b.onclick = async () => {
            b.setAttribute('disabled', 'true');
            try {
                await api('status?id=' + encodeURIComponent(String(b.dataset.move)), {
                    method: 'POST',
                    body: JSON.stringify({ to: b.dataset.to }),
                });
                toast('تم تحديث الطلب');
                await loadKitchen();
            }
            catch (e) {
                toast(e.message);
                b.removeAttribute('disabled');
            }
        };
    });
}
async function placeOrder() {
    state.error = '';
    const name = byId('cname').value.trim();
    const phone = byId('cphone').value.trim();
    const address = byId('caddr').value.trim();
    state.busy = true;
    render();
    try {
        const { order, token } = await api('orders', {
            method: 'POST',
            body: JSON.stringify({
                items: state.cart.map((l) => ({ dish_id: l.id, qty: l.qty })),
                zone: state.zone,
                customer_name: name,
                phone,
                address,
            }),
        });
        state.cart = [];
        saveCart();
        state.busy = false;
        state.placed = order;
        state.trackToken = token;
        state.track = order;
        state.trackId = order.public_id;
        toast('تم إنشاء الطلب ' + order.public_id);
        setTab('track');
    }
    catch (e) {
        state.busy = false;
        state.error = e.message;
        render();
    }
}
async function trackOrder(id) {
    if (!id) {
        state.error = 'اكتب رقم الطلب';
        render();
        return;
    }
    state.error = '';
    try {
        const { order } = await api('order?id=' + encodeURIComponent(id));
        state.track = order;
        state.trackId = id;
        render();
    }
    catch (e) {
        state.error = e.message;
        state.track = null;
        render();
    }
}
async function loadKitchen() {
    try {
        const { orders } = await api('orders?scope=active');
        state.kitchen = orders;
        if (state.tab === 'kitchen')
            render();
    }
    catch {
        /* the board keeps the orders it already shows */
    }
}
async function loadZ() {
    try {
        state.z = await api('z');
    }
    catch {
        state.z = null;
    }
    if (state.tab === 'reports')
        render();
}
async function loadStats() {
    try {
        state.stats = await api('stats');
        state.statsError = '';
    }
    catch (e) {
        // Say what happened: a screen that loads forever tells nobody anything.
        state.statsError = e.message;
    }
    if (state.tab === 'reports')
        render();
}
// The demo entry: a visitor can try the whole app, kitchen and Z report included, on their own
// seeded rows. The banner has to be visible the whole time, and it says where the reset is.
const DEMO_CSS = `<style>
#demoBar{position:sticky;top:0;z-index:60;display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;
  padding:8px 10px;background:#3b2a00;color:#ffe6a8;font-size:13px;border-bottom:1px solid #6b4d00}
#demoBar[hidden]{display:none}
#demoBar b{color:#fff}
#demoBar button{font:inherit;font-size:12px;padding:5px 10px;border-radius:999px;border:1px solid #8a6a12;background:#4d3a05;color:#ffe6a8}
#demoStart{position:fixed;inset-inline-end:12px;bottom:12px;z-index:55;font:inherit;font-size:13px;font-weight:700;
  padding:10px 16px;border-radius:999px;border:0;background:#0f7b4f;color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.25)}
</style>`;
function demoPaint() {
    if (!document.getElementById('demoStyle')) {
        const st = document.createElement('style');
        st.id = 'demoStyle';
        st.textContent = DEMO_CSS.replace(/^<style>|<\/style>$/g, '');
        document.head.appendChild(st);
    }
    let bar = document.getElementById('demoBar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'demoBar';
        document.body.insertBefore(bar, document.body.firstChild);
    }
    const on = Boolean(state.demo && state.demo.active);
    bar.hidden = !on;
    if (on) {
        bar.innerHTML =
            '<span>جلسة تجربة · <b>Demo session</b> — البيانات تجريبية وتُمسح بعد ساعتين. Demo data, cleared after two hours.</span>' +
                '<button id="demoReset" type="button">إعادة · Reset</button>' +
                '<button id="demoExit" type="button">خروج · Exit</button>';
        const r = document.getElementById('demoReset');
        if (r)
            r.onclick = async () => { await api('demo/reset', { method: 'POST' }); location.reload(); };
        const x = document.getElementById('demoExit');
        if (x)
            x.onclick = async () => { await api('demo/exit', { method: 'POST' }); location.reload(); };
    }
    let pill = document.getElementById('demoStart');
    if (!on && !pill) {
        pill = document.createElement('button');
        pill.id = 'demoStart';
        pill.type = 'button';
        pill.textContent = 'جرّبه · Try it';
        document.body.appendChild(pill);
    }
    if (pill) {
        pill.hidden = on;
        pill.onclick = async () => { await api('demo', { method: 'POST' }); location.reload(); };
    }
}
async function loadDemo() {
    try {
        state.demo = await api('demo');
    }
    catch {
        state.demo = { active: false, expires_in_minutes: 120, max_orders: 20 };
    }
    demoPaint();
}
async function boot() {
    try {
        const [cfg, menu] = await Promise.all([api('config'), api('menu')]);
        state.config = cfg;
        state.dishes = menu.dishes;
    }
    catch (e) {
        app.innerHTML = '<div class="empty">تعذر تحميل المنيو: ' + e.message + '</div>';
        return;
    }
    saveCart();
    // A link from the portfolio says ?demo=1: start a session and get out of the way.
    const params = new URLSearchParams(location.search);
    if (params.get('demo') === '1') {
        try {
            const started = await api('demo', { method: 'POST' });
            if (started && started.demo) {
                params.delete('demo');
                const rest = params.toString();
                location.replace(location.pathname + (rest ? '?' + rest : ''));
                return;
            }
        }
        catch {
            /* a failed start leaves the normal shop in place */
        }
    }
    const t = new URLSearchParams(location.search).get('tab');
    if (t && ['menu', 'cart', 'track', 'kitchen', 'manage', 'reports'].includes(t)) {
        setTab(t);
    }
    else {
        render();
    }
    void loadDemo();
    setInterval(loadKitchen, 15000);
}
document.querySelectorAll('#tabbar button').forEach((b) => {
    b.onclick = () => setTab(String(b.dataset.tab));
});
void boot();
