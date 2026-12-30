// The customer and kitchen interface. One page, five tabs, no framework: the state lives here,
// render() turns it into HTML and bind() attaches the handlers to what it just rendered.

interface Dish {
  id: number;
  slug?: string;
  name_ar: string;
  name_en: string;
  category: string;
  price: number;
  description?: string | null;
  image_url?: string | null;
  prep_minutes: number;
  available: boolean;
}

interface CartLine {
  id: number;
  name: string;
  price: number;
  qty: number;
}

interface Zone {
  label: string;
  fee: number;
}

interface Config {
  zones: Record<string, Zone>;
  vat_rate: number;
  free_delivery_min: number;
  min_order: number;
  labels: Record<string, string>;
}

interface OrderItem {
  name_snapshot: string;
  qty: number;
  line_total: number;
}

interface KitchenItem {
  name: string;
  qty: number;
}

interface Order {
  public_id: string;
  created_at: string;
  status: string;
  total: number;
  delivery_fee: number;
  items: OrderItem[];
  customer_name?: string;
  phone?: string;
  zone?: string;
}

interface KitchenOrder {
  public_id: string;
  status: string;
  items: KitchenItem[];
  customer_name: string;
  phone: string;
  zone: string;
  total: number;
}

interface ZReport {
  day: string;
  sales: { orders: number; sales: number; vat: number; delivery: number; gross: number; average: number; cancelled: number; delivered: number };
  by_zone: { zone: string; orders: number; gross: number }[];
  top: { name: string; qty: number; revenue: number }[];
  cash: { counted: number; non_cash: number; expected_cash: number; difference: number; note?: string } | null;
}

interface Stats {
  totals: { orders: number; revenue: number; avg_order: number; vat: number };
  top: { name: string; qty: number; revenue: number }[];
  week: { day: string; revenue: number }[];
  live: { new_orders: number; preparing: number; ready: number; delivered: number };
}

interface State {
  tab: string;
  dishes: Dish[];
  config: Config | null;
  cart: CartLine[];
  category: string;
  query: string;
  zone: string;
  placed: Order | null;
  trackToken: string;
  trackId: string;
  track: Order | null;
  kitchen: KitchenOrder[];
  dishesAdmin: Dish[];
  stats: Stats | null;
  demo: DemoState | null;
  z: ZReport | null;
  statsError: string;
  error: string;
  busy: boolean;
}

const app = document.getElementById('app') as HTMLElement;
const cartCount = document.getElementById('cartCount') as HTMLElement;
const CART_KEY = 'zaafaran_cart_v2';

const state: State = {
  tab: 'menu',
  dishes: [],
  config: null,
  cart: JSON.parse(localStorage.getItem(CART_KEY) || '[]') as CartLine[],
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
const staffKey = (): string => sessionStorage.getItem(STAFF_KEY) || '';
const saveStaffKey = (v: string): void => {
  if (v) sessionStorage.setItem(STAFF_KEY, v);
  else sessionStorage.removeItem(STAFF_KEY);
};
const esc = (v: unknown): string =>
  String(v ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

const money = (n: number): string =>
  Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ج.م';

function byId<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

function apiHeaders(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  const k = staffKey();
  if (k) h['x-staff-key'] = k;  // the header the API actually reads for the staff screens
  return h;
}

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = Object.assign(apiHeaders(), (options && options.headers) || {});
  const res = await fetch(API_BASE + '/api/' + path, Object.assign({}, options || {}, { headers }));
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(String(data.error || 'خطأ في الاتصال'));
  return data as T;
}

function saveCart(): void {
  localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
  const n = state.cart.reduce((s, l) => s + l.qty, 0);
  cartCount.textContent = String(n);
  cartCount.style.display = n ? 'block' : 'none';
  updateCartBar();
}

function cartTotal(): number {
  return state.cart.reduce((s, l) => s + l.price * l.qty, 0);
}

function updateCartBar(): void {
  let bar = byId<HTMLButtonElement>('cartBar');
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

function toast(msg: string): void {
  let el = document.querySelector('.toast') as (HTMLElement & { _t?: number }) | null;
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

function setTab(tab: string): void {
  state.tab = tab;
  state.error = '';
  document.querySelectorAll('#tabbar button').forEach((b) => {
    const btn = b as HTMLElement;
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  render();
  if (tab === 'kitchen') loadKitchen();
  if (tab === 'reports') { loadStats(); loadZ(); }
  if (tab === 'manage') loadMenuAdmin();
  window.scrollTo({ top: 0 });
}

function dishCard(d: Dish): string {
  return `<article class="dish">
    <img src="${d.image_url}" alt="${d.name_ar}" loading="lazy">
    <div class="body">
      <h3>${d.name_ar}</h3>
      <p class="desc">${esc(d.description || '')}</p>
      <div class="row">
        <div class="price">${money(d.price)} <small>· ${d.prep_minutes} دقيقة</small></div>
        <button class="add" data-add="${d.id}">أضف للسلة</button>
      </div>
    </div>
  </article>`;
}

function renderMenu(): string {
  const cats = ['الكل', ...new Set(state.dishes.map((d) => d.category))];
  const q = state.query.trim();
  const list = state.dishes.filter(
    (d) =>
      (state.category === 'الكل' || d.category === state.category) &&
      (!q || d.name_ar.includes(q) || d.name_en.toLowerCase().includes(q.toLowerCase())),
  );
  return `
  <div class="section-title"><h2>المنيو</h2><span>${state.dishes.length} طبق · ${list.length} معروض</span></div>
  <input class="search" id="search" placeholder="دوّر على طبق… (كشري، شاورما)" value="${esc(state.query)}">
  <div class="chips">${cats.map((c) => `<button class="chip ${c === state.category ? 'active' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>
  <div class="menu-grid">${list.map(dishCard).join('') || '<div class="empty">مفيش طبق بالاسم ده</div>'}</div>`;
}

function renderCart(): string {
  if (!state.cart.length) {
    return `<div class="section-title"><h2>السلة</h2></div><div class="empty">السلة فاضية.<br><button class="primary" id="toMenu">اختار من المنيو</button></div>`;
  }
  const config = state.config as Config;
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
      .map(
        (l) => `<div class="cart-line">
        <div class="name">${l.name}<br><small class="tag">${money(l.price)}</small></div>
        <div class="qty">
          <button data-dec="${l.id}">−</button><span>${l.qty}</span><button data-inc="${l.id}">+</button>
        </div>
        <b>${money(l.price * l.qty)}</b>
      </div>`,
      )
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

function renderTrack(): string {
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
  const steps: [string, string][] = [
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
      .map(
        (s, i) => `<li class="${o.status === 'cancelled' ? '' : i < idx ? 'done' : i === idx ? 'current' : ''}">
      <b>${s[1]}</b><small>${i === idx ? 'الحالة الحالية' : i < idx ? 'تم' : 'لسه'}</small></li>`,
      )
      .join('')}</ul>
    ${o.status === 'cancelled' ? '<div class="err">الطلب ملغي.</div>' : ''}
    <div class="totals"><span>الإجمالي</span><span>${money(o.total)}</span></div>
    <div class="totals"><span>التوصيل</span><span>${o.delivery_fee > 0 ? money(o.delivery_fee) : 'مجاني'}</span></div>
    ${o.items.map((i) => `<div class="cart-line"><span class="name">${i.name_snapshot} × ${i.qty}</span><b>${money(i.line_total)}</b></div>`).join('')}
    <button class="ghost" id="trackRefresh" style="margin-top:12px">تحديث الحالة</button>
  </div>`;
}

function ticketHtml(o: (typeof state.kitchen)[number]): string {
  const config = state.config as Config;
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

function renderKitchen(): string {
  const config = state.config as Config;
  if (!state.kitchen.length)
    return `<div class="section-title"><h2>المطبخ</h2><span>0 طلب نشط</span></div><div class="empty">مفيش طلبات نشطة دلوقتي. أي طلب جديد هيظهر هنا على طول.</div>`;
  const card = (o: (typeof state.kitchen)[number]): string => `<div class="card kcard ${o.status}">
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
  const columns: [string, string][] = [['new', 'جديد'], ['preparing', 'بيتحضر'], ['ready', 'جاهز للتسليم']];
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
async function loadMenuAdmin(): Promise<void> {
  try {
    state.dishesAdmin = (await api<{ dishes: Dish[] }>('menu?v=' + Date.now())).dishes;
  } catch (e) {
    state.statsError = (e as Error).message;
  }
  if (state.tab === 'manage') render();
}

function renderManage(): string {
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

function renderReports(): string {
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
function renderZ(): string {
  const z = state.z;
  if (!z) return `<div class="card"><div class="section-title"><h2>تقرير آخر اليوم (Z)</h2></div><p class="desc">جاري التحميل…</p></div>`;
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

function render(): void {
  const views: Record<string, () => string> = {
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
  const back = byId<HTMLButtonElement>('toMenu');
  if (back) back.onclick = () => setTab('menu');
  bind();
}

function bind(): void {
  document.querySelectorAll<HTMLElement>('[data-add]').forEach((b) => {
    b.onclick = () => {
      const d = state.dishes.find((x) => x.id === Number(b.dataset.add));
      if (!d) return;
      const line = state.cart.find((l) => l.id === d.id);
      if (line) line.qty++;
      else state.cart.push({ id: d.id, name: d.name_ar, price: Number(d.price), qty: 1 });
      saveCart();
      toast('تمت إضافة ' + d.name_ar);
    };
  });
  document.querySelectorAll<HTMLElement>('[data-inc]').forEach((b) => {
    b.onclick = () => {
      const l = state.cart.find((x) => x.id === Number(b.dataset.inc));
      if (l) l.qty++;
      saveCart();
      render();
    };
  });
  document.querySelectorAll<HTMLElement>('[data-dec]').forEach((b) => {
    b.onclick = () => {
      const i = state.cart.findIndex((x) => x.id === Number(b.dataset.dec));
      if (i < 0) return;
      state.cart[i].qty--;
      if (state.cart[i].qty <= 0) state.cart.splice(i, 1);
      saveCart();
      render();
    };
  });
  document.querySelectorAll<HTMLElement>('[data-cat]').forEach((b) => {
    b.onclick = () => {
      state.category = String(b.dataset.cat);
      render();
    };
  });
  const search = byId<HTMLInputElement>('search');
  if (search)
    search.oninput = (e: Event) => {
      const target = e.target as HTMLInputElement;
      state.query = target.value;
      const v = target.value;
      render();
      const s2 = byId<HTMLInputElement>('search');
      if (s2) {
        s2.focus();
        s2.value = v;
        s2.setSelectionRange(v.length, v.length);
      }
    };
  const zone = byId<HTMLSelectElement>('zone');
  if (zone)
    zone.onchange = (e: Event) => {
      state.zone = (e.target as HTMLSelectElement).value;
      render();
    };
  const place = byId<HTMLButtonElement>('place');
  if (place) place.onclick = () => void placeOrder();
  const tb = byId<HTMLButtonElement>('trackBtn');
  if (tb) tb.onclick = () => void trackOrder((byId<HTMLInputElement>('trackId') as HTMLInputElement).value.trim());
  const tr = byId<HTMLButtonElement>('trackRefresh');
  if (tr) tr.onclick = () => void trackOrder(state.track ? state.track.public_id : '');
  const sr = byId<HTMLButtonElement>('statsRefresh');
  if (sr) sr.onclick = () => void loadStats();
  document.querySelectorAll<HTMLElement>('[data-save]').forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.save;
      const input = document.querySelector<HTMLInputElement>('[data-price="' + id + '"]');
      try {
        await api('menu/' + id, { method: 'PATCH', body: JSON.stringify({ price: Number(input?.value) }) });
        toast('تم حفظ السعر');
        await loadMenuAdmin();
        await boot();
      } catch (e) {
        toast((e as Error).message);
      }
    };
  });
  document.querySelectorAll<HTMLElement>('[data-toggle]').forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.toggle;
      const next = b.dataset.avail !== '1';
      try {
        await api('menu/' + id, { method: 'PATCH', body: JSON.stringify({ available: next }) });
        toast(next ? 'الصنف متوفر' : 'الصنف خلصان');
        await loadMenuAdmin();
        await boot();
      } catch (e) {
        toast((e as Error).message);
      }
    };
  });
  document.querySelectorAll<HTMLElement>('[data-print]').forEach((b) => {
    b.onclick = () => {
      const o = state.kitchen.find((k) => k.public_id === b.dataset.print);
      if (!o) return;
      const ticket = byId<HTMLElement>('ticket');
      if (!ticket) return;
      ticket.innerHTML = ticketHtml(o);
      ticket.classList.add('on');
      // the browser prints only the ticket: everything else is hidden by the print stylesheet.
      // It stays on screen until the print dialog has actually finished with it.
      const clear = (): void => ticket.classList.remove('on');
      window.addEventListener('afterprint', clear, { once: true });
      window.print();
      setTimeout(clear, 1500);
    };
  });
  const zSave = byId<HTMLButtonElement>('zSave');
  if (zSave) {
    zSave.onclick = async () => {
      const counted = byId<HTMLInputElement>('zCounted');
      const nonCash = byId<HTMLInputElement>('zNonCash');
      try {
        state.z = await api<ZReport>('z', { method: 'POST', body: JSON.stringify({
          counted: Number(counted && counted.value || 0),
          non_cash: Number(nonCash && nonCash.value || 0),
        }) });
        toast('تم حفظ تقرير اليوم');
        render();
      } catch (e) {
        toast((e as Error).message);
      }
    };
  }
  const copyLink = byId<HTMLButtonElement>('copyLink');
  if (copyLink) {
    copyLink.onclick = async () => {
      const input = byId<HTMLInputElement>('trackLink');
      if (!input) return;
      try {
        await navigator.clipboard.writeText(input.value);
        toast('اتنسخ');
      } catch {
        input.select();
        toast('اختار الرابط وانسخه');
      }
    };
  }
  const newGo = byId<HTMLButtonElement>('newGo');
  if (newGo) {
    newGo.onclick = async () => {
      const name = byId<HTMLInputElement>('newName');
      const price = byId<HTMLInputElement>('newPrice');
      const category = byId<HTMLInputElement>('newCategory');
      try {
        await api('menu', { method: 'POST', body: JSON.stringify({
          name_ar: (name && name.value || '').trim(),
          price: Number(price && price.value),
          category: (category && category.value || '').trim() || undefined,
        }) });
        toast('تمت إضافة الصنف');
        await loadMenuAdmin();
        await boot();
      } catch (e) {
        toast((e as Error).message);
      }
    };
  }
  const keyGo = byId<HTMLButtonElement>('staffGo');
  if (keyGo) {
    keyGo.onclick = () => {
      const input = byId<HTMLInputElement>('staffKey');
      saveStaffKey((input && input.value || '').trim());
      state.stats = null;
      state.z = null;
      state.statsError = '';
      render();
      void loadStats();
      void loadZ();
    };
  }
  document.querySelectorAll<HTMLElement>('[data-move]').forEach((b) => {
    b.onclick = async () => {
      b.setAttribute('disabled', 'true');
      try {
        await api('status?id=' + encodeURIComponent(String(b.dataset.move)), {
          method: 'POST',
          body: JSON.stringify({ to: b.dataset.to }),
        });
        toast('تم تحديث الطلب');
        await loadKitchen();
      } catch (e) {
        toast((e as Error).message);
        b.removeAttribute('disabled');
      }
    };
  });
}

async function placeOrder(): Promise<void> {
  state.error = '';
  const name = (byId<HTMLInputElement>('cname') as HTMLInputElement).value.trim();
  const phone = (byId<HTMLInputElement>('cphone') as HTMLInputElement).value.trim();
  const address = (byId<HTMLInputElement>('caddr') as HTMLInputElement).value.trim();
  state.busy = true;
  render();
  try {
    const { order, token } = await api<{ order: Order; token: string }>('orders', {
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
  } catch (e) {
    state.busy = false;
    state.error = (e as Error).message;
    render();
  }
}

async function trackOrder(id: string): Promise<void> {
  if (!id) {
    state.error = 'اكتب رقم الطلب';
    render();
    return;
  }
  state.error = '';
  try {
    const { order } = await api<{ order: Order }>('order?id=' + encodeURIComponent(id));
    state.track = order;
    state.trackId = id;
    render();
  } catch (e) {
    state.error = (e as Error).message;
    state.track = null;
    render();
  }
}

async function loadKitchen(): Promise<void> {
  try {
    const { orders } = await api<{ orders: KitchenOrder[] }>('orders?scope=active');
    state.kitchen = orders;
    if (state.tab === 'kitchen') render();
  } catch {
    /* the board keeps the orders it already shows */
  }
}

async function loadZ(): Promise<void> {
  try {
    state.z = await api<ZReport>('z');
  } catch {
    state.z = null;
  }
  if (state.tab === 'reports') render();
}

async function loadStats(): Promise<void> {
  try {
    state.stats = await api<Stats>('stats');
    state.statsError = '';
  } catch (e) {
    // Say what happened: a screen that loads forever tells nobody anything.
    state.statsError = (e as Error).message;
  }
  if (state.tab === 'reports') render();
}

type DemoState = { active: boolean; expires_in_minutes: number; max_orders: number };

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

function demoPaint(): void {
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
  (bar as HTMLElement).hidden = !on;
  if (on) {
    bar.innerHTML =
      '<span>جلسة تجربة · <b>Demo session</b> — البيانات تجريبية وتُمسح بعد ساعتين. Demo data, cleared after two hours.</span>' +
      '<button id="demoReset" type="button">إعادة · Reset</button>' +
      '<button id="demoExit" type="button">خروج · Exit</button>';
    const r = document.getElementById('demoReset') as HTMLButtonElement | null;
    if (r) r.onclick = async () => { await api('demo/reset', { method: 'POST' }); location.reload(); };
    const x = document.getElementById('demoExit') as HTMLButtonElement | null;
    if (x) x.onclick = async () => { await api('demo/exit', { method: 'POST' }); location.reload(); };
  }
  let pill = document.getElementById('demoStart') as HTMLButtonElement | null;
  if (!on && !pill) {
    pill = document.createElement('button');
    pill.id = 'demoStart';
    pill.type = 'button';
    pill.textContent = 'جرّبه · Try it';
    document.body.appendChild(pill);
  }
  if (pill) {
    (pill as HTMLElement).hidden = on;
    pill.onclick = async () => { await api('demo', { method: 'POST' }); location.reload(); };
  }
}

async function loadDemo(): Promise<void> {
  try {
    state.demo = await api<DemoState>('demo');
  } catch {
    state.demo = { active: false, expires_in_minutes: 120, max_orders: 20 };
  }
  demoPaint();
}

async function boot(): Promise<void> {
  try {
    const [cfg, menu] = await Promise.all([api<Config>('config'), api<{ dishes: Dish[] }>('menu')]);
    state.config = cfg;
    state.dishes = menu.dishes;
  } catch (e) {
    app.innerHTML = '<div class="empty">تعذر تحميل المنيو: ' + (e as Error).message + '</div>';
    return;
  }
  saveCart();
  // A link from the portfolio says ?demo=1: start a session and get out of the way.
  const params = new URLSearchParams(location.search);
  if (params.get('demo') === '1') {
    try {
      const started = await api<{ demo: string }>('demo', { method: 'POST' });
      if (started && started.demo) {
        params.delete('demo');
        const rest = params.toString();
        location.replace(location.pathname + (rest ? '?' + rest : ''));
        return;
      }
    } catch {
      /* a failed start leaves the normal shop in place */
    }
  }
  const t = new URLSearchParams(location.search).get('tab');
  if (t && ['menu', 'cart', 'track', 'kitchen', 'manage', 'reports'].includes(t)) {
    setTab(t);
  } else {
    render();
  }
  void loadDemo();
  setInterval(loadKitchen, 15000);
}

document.querySelectorAll<HTMLElement>('#tabbar button').forEach((b) => {
  b.onclick = () => setTab(String(b.dataset.tab));
});
void boot();
