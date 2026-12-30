const app = document.getElementById('app');
const cartCount = document.getElementById('cartCount');
const CART_KEY = 'zaafaran_cart_v2';

const state = {
  tab: 'menu',
  dishes: [],
  config: null,
  cart: JSON.parse(localStorage.getItem(CART_KEY) || '[]'),
  category: 'All',
  catEn: { 'أطباق رئيسية': 'Main dishes', 'حلويات': 'Desserts', 'ساندوتشات': 'Sandwiches', 'فطار': 'Breakfast', 'مقبلات': 'Starters' },
  query: '',
  zone: 'maadi',
  placed: null,
  trackId: '',
  track: null,
  kitchen: [],
  stats: null,
  error: '',
  busy: false
};

const API_BASE = location.hostname.endsWith('github.io') ? 'https://zaafaran-restaurant.vercel.app' : '';
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

const money = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' EGP';

async function api(path, options) {
  const res = await fetch(API_BASE + '/api/' + path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {}));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Connection error');
  return data;
}

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
  const n = state.cart.reduce((s, l) => s + l.qty, 0);
  cartCount.textContent = n;
  cartCount.style.display = n ? 'block' : 'none';
}

function cartTotal() {
  return state.cart.reduce((s, l) => s + l.price * l.qty, 0);
}

function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 1900);
}

function setTab(tab) {
  state.tab = tab;
  state.error = '';
  document.querySelectorAll('#tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  render();
  if (tab === 'kitchen') loadKitchen();
  if (tab === 'reports') loadStats();
  window.scrollTo({ top: 0 });
}

function dishCard(d) {
  return `<article class="dish">
    <img src="${d.image_url}" alt="${d.name_en}" loading="lazy">
    <div class="body">
      <h3>${d.name_en}</h3>
      <p class="desc">${(d.ingredients || []).slice(0, 3).join(' · ')}</p>
      <div class="row">
        <div class="price">${money(d.price)} <small>· ${d.prep_minutes} min</small></div>
        <button class="add" data-add="${d.id}">Add to cart</button>
      </div>
    </div>
  </article>`;
}

function renderMenu() {
  const catName = c => (state.catEn && state.catEn[c]) || c;
  const cats = ['All', ...new Set(state.dishes.map(d => d.category))];
  const q = state.query.trim();
  const list = state.dishes.filter(d =>
    (state.category === 'All' || d.category === state.category) &&
    (!q || d.name_en.includes(q) || d.name_en.toLowerCase().includes(q.toLowerCase()))
  );
  return `
  <div class="section-title"><h2>Menu</h2><span>${state.dishes.length} dishes · ${list.length} shown</span></div>
  <input class="search" id="search" placeholder="Search dishes… (koshary, shawarma)" value="${esc(state.query)}">
  <div class="chips">${cats.map(c => `<button class="chip ${c === state.category ? 'active' : ''}" data-cat="${c}">${catName(c)}</button>`).join('')}</div>
  <div class="menu-grid">${list.map(dishCard).join('') || '<div class="empty">No dish matches that name</div>'}</div>`;
}

function renderCart() {
  if (!state.cart.length) {
    return `<div class="section-title"><h2>Cart</h2></div><div class="empty">Your cart is empty. Pick dishes from the menu and come back.</div>`;
  }
  const sub = cartTotal();
  const zone = state.config.zones[state.zone];
  const vat = Math.round(sub * state.config.vat_rate * 100) / 100;
  const freeDelivery = state.zone !== 'pickup' && sub >= state.config.free_delivery_min;
  const fee = state.zone === 'pickup' || freeDelivery ? 0 : zone.fee;
  const total = Math.round((sub + vat + fee) * 100) / 100;
  const belowMin = sub < state.config.min_order && state.zone !== 'pickup';
  return `
  <div class="section-title"><h2>Cart</h2><span>${state.cart.reduce((s, l) => s + l.qty, 0)} items</span></div>
  <div class="card">
    ${state.cart.map(l => `<div class="cart-line">
        <div class="name">${l.name}<br><small class="tag">${money(l.price)}</small></div>
        <div class="qty">
          <button data-dec="${l.id}">−</button><span>${l.qty}</span><button data-inc="${l.id}">+</button>
        </div>
        <b>${money(l.price * l.qty)}</b>
      </div>`).join('')}
    <div class="totals"><span>Subtotal before VAT</span><span>${money(sub)}</span></div>
    <div class="totals"><span>VAT 14%</span><span>${money(vat)}</span></div>
    <div class="totals"><span>Delivery ${freeDelivery ? '(free over ' + state.config.free_delivery_min + ' EGP)' : ''}</span><span>${fee ? money(fee) : 'Free'}</span></div>
    <div class="totals grand"><span>Total</span><span>${money(total)}</span></div>
  </div>
  <div class="card">
    <label>Delivery area</label>
    <select id="zone">${Object.entries(state.config.zones).map(([k, v]) => `<option value="${k}" ${k === state.zone ? 'selected' : ''}>${v.label}${v.fee ? ' — ' + v.fee + ' EGP' : ''}</option>`).join('')}</select>
    <label>Name</label><input id="cname" placeholder="Customer name">
    <label>Mobile number</label><input id="cphone" inputmode="numeric" placeholder="01xxxxxxxxx">
    <label>Address</label><input id="caddr" placeholder="Street, building, floor">
    ${belowMin ? `<div class="err">Minimum order ${state.config.min_order} EGP before delivery. Add ${money(state.config.min_order - sub)} more, or choose pickup at the branch.</div>` : ''}
    ${state.error ? `<div class="err">${esc(state.error)}</div>` : ''}
    <button class="primary" id="place" ${state.busy || belowMin ? 'disabled' : ''}>${state.busy ? 'Sending…' : 'Confirm order · ' + money(total)}</button>
  </div>`;
}

function renderTrack() {
  const o = state.track;
  if (!o) {
    return `<div class="section-title"><h2>Track your order</h2></div>
    <div class="card">
      <label>Order number</label>
      <input id="trackId" placeholder="ZF-261204-0001" value="${state.trackId}">
      <button class="primary" id="trackBtn">Check order status</button>
      ${state.error ? `<div class="err">${esc(state.error)}</div>` : ''}
    </div>`;
  }
  const steps = [['new', 'Order received'], ['preparing', 'Kitchen is preparing'], ['ready', 'Ready'], ['delivered', 'Delivered']];
  const idx = steps.findIndex(s => s[0] === o.status);
  return `<div class="section-title"><h2>Order ${o.public_id}</h2><span>${new Date(o.created_at).toLocaleString('en-GB')}</span></div>
  <div class="card">
    <ul class="timeline">${steps.map((s, i) => `<li class="${o.status === 'cancelled' ? '' : i < idx ? 'done' : i === idx ? 'current' : ''}">
      <b>${s[1]}</b><small>${i === idx ? 'Current status' : i < idx ? 'OK' : 'yet'}</small></li>`).join('')}</ul>
    ${o.status === 'cancelled' ? '<div class="err">This order was cancelled.</div>' : ''}
    <div class="totals"><span>Total</span><span>${money(o.total)}</span></div>
    <div class="totals"><span>Delivery</span><span>${o.delivery_fee > 0 ? money(o.delivery_fee) : 'Free'}</span></div>
    ${o.items.map(i => `<div class="cart-line"><span class="name">${i.name_snapshot} × ${i.qty}</span><b>${money(i.line_total)}</b></div>`).join('')}
    <button class="ghost" id="trackRefresh" style="margin-top:12px">Update status</button>
  </div>`;
}

function renderKitchen() {
  if (!state.kitchen.length) return `<div class="section-title"><h2>Kitchen</h2><span>0 active orders</span></div><div class="empty">No active orders right now. A new order shows up here straight away.</div>`;
  return `<div class="section-title"><h2>Kitchen</h2><span>${state.kitchen.length} active orders</span></div>
  ${state.kitchen.map(o => `<div class="card kcard ${o.status}">
    <div class="khead"><b>${o.public_id}</b><span class="tag">${state.config.labels[o.status]}</span></div>
    <div class="kitems">${esc(o.items.map(i => i.name + ' × ' + i.qty).join(' · '))}</div>
    <div class="kitems">${esc(o.customer_name)} · ${esc(o.phone)} · ${state.config.zones[o.zone] ? state.config.zones[o.zone].label : o.zone} · ${money(o.total)}</div>
    <div class="kactions">
      ${o.status === 'new' ? `<button class="go" data-move="${o.public_id}" data-to="preparing">Start preparing</button>` : ''}
      ${o.status === 'preparing' ? `<button class="go" data-move="${o.public_id}" data-to="ready">Ready</button>` : ''}
      ${o.status === 'ready' ? `<button class="go" data-move="${o.public_id}" data-to="delivered">Delivered</button>` : ''}
      ${o.status === 'new' || o.status === 'preparing' ? `<button class="bad" data-move="${o.public_id}" data-to="cancelled">Cancel</button>` : ''}
    </div>
  </div>`).join('')}`;
}

function renderReports() {
  const s = state.stats;
  if (!s) return `<div class="section-title"><h2>Reports</h2></div><div class="empty">Loading today's numbers…</div>`;
  const maxRev = Math.max(1, ...s.week.map(w => Number(w.revenue)));
  return `<div class="section-title"><h2>Today's reports</h2><span>computed from the stored orders</span></div>
  <div class="kpis">
    <div class="kpi"><span>Today's orders</span><b>${s.totals.orders}</b></div>
    <div class="kpi"><span>Today's revenue</span><b>${money(s.totals.revenue)}</b></div>
    <div class="kpi"><span>Average order</span><b>${money(s.totals.avg_order)}</b></div>
    <div class="kpi"><span>VAT due</span><b>${money(s.totals.vat)}</b></div>
  </div>
  <div class="card">
    <div class="section-title"><h2>Best sellers</h2><span>Today</span></div>
    ${s.top.length ? s.top.map(t => `<div class="top-item"><span>${t.name}</span><b>${t.qty} × · ${money(t.revenue)}</b></div>`).join('') : '<div class="empty">No orders yet today</div>'}
  </div>
  <div class="card">
    <div class="section-title"><h2>Last 7 days</h2><span>Daily revenue</span></div>
    <div class="bars">${s.week.map(w => `<div class="bar"><i style="height:${Math.round(Number(w.revenue) / maxRev * 90)}px"></i><span>${w.day}</span></div>`).join('') || '<div class="empty">None</div>'}</div>
  </div>
  <div class="card">
    <div class="section-title"><h2>Live status</h2><span>Today</span></div>
    <div class="top-item"><span>New orders</span><b>${s.live.new_orders}</b></div>
    <div class="top-item"><span>Preparing</span><b>${s.live.preparing}</b></div>
    <div class="top-item"><span>ready</span><b>${s.live.ready}</b></div>
    <div class="top-item"><span>delivered</span><b>${s.live.delivered}</b></div>
    <button class="ghost" id="statsRefresh" style="margin-top:10px">Refresh numbers</button>
  </div>`;
}

function render() {
  const views = { menu: renderMenu, cart: renderCart, track: renderTrack, kitchen: renderKitchen, reports: renderReports };
  app.innerHTML = (views[state.tab] || renderMenu)();
  bind();
}

function bind() {
  document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => {
    const d = state.dishes.find(x => x.id === Number(b.dataset.add));
    const line = state.cart.find(l => l.id === d.id);
    if (line) line.qty++; else state.cart.push({ id: d.id, name: d.name_en, price: Number(d.price), qty: 1 });
    saveCart(); toast('Added ' + d.name_en);
  });
  document.querySelectorAll('[data-inc]').forEach(b => b.onclick = () => {
    const l = state.cart.find(x => x.id === Number(b.dataset.inc)); l.qty++; saveCart(); render();
  });
  document.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => {
    const i = state.cart.findIndex(x => x.id === Number(b.dataset.dec));
    state.cart[i].qty--; if (state.cart[i].qty <= 0) state.cart.splice(i, 1); saveCart(); render();
  });
  document.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { state.category = b.dataset.cat; render(); });
  const search = document.getElementById('search');
  if (search) search.oninput = e => { state.query = e.target.value; const v = e.target.value; render(); const s2 = document.getElementById('search'); if (s2) { s2.focus(); s2.value = v; s2.setSelectionRange(v.length, v.length); } };
  const zone = document.getElementById('zone');
  if (zone) zone.onchange = e => { state.zone = e.target.value; render(); };
  const place = document.getElementById('place');
  if (place) place.onclick = placeOrder;
  const tb = document.getElementById('trackBtn');
  if (tb) tb.onclick = () => trackOrder(document.getElementById('trackId').value.trim());
  const tr = document.getElementById('trackRefresh');
  if (tr) tr.onclick = () => trackOrder(state.track.public_id);
  const sr = document.getElementById('statsRefresh');
  if (sr) sr.onclick = loadStats;
  document.querySelectorAll('[data-move]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try {
      await api('status?id=' + encodeURIComponent(b.dataset.move), { method: 'POST', body: JSON.stringify({ to: b.dataset.to }) });
      toast('Order updated');
      await loadKitchen();
    } catch (e) { toast(e.message); b.disabled = false; }
  });
}

async function placeOrder() {
  state.error = '';
  const name = document.getElementById('cname').value.trim();
  const phone = document.getElementById('cphone').value.trim();
  const address = document.getElementById('caddr').value.trim();
  state.busy = true; render();
  try {
    const { order } = await api('orders', {
      method: 'POST',
      body: JSON.stringify({ items: state.cart.map(l => ({ dish_id: l.id, qty: l.qty })), zone: state.zone, customer_name: name, phone, address })
    });
    state.cart = []; saveCart(); state.busy = false; state.placed = order; state.track = order; state.trackId = order.public_id;
    toast('Order created ' + order.public_id);
    setTab('track');
  } catch (e) {
    state.busy = false; state.error = e.message; render();
  }
}

async function trackOrder(id) {
  if (!id) { state.error = 'Order number'; render(); return; }
  state.error = '';
  try {
    const { order } = await api('order?id=' + encodeURIComponent(id));
    state.track = order; state.trackId = id; render();
  } catch (e) { state.error = e.message; state.track = null; render(); }
}

async function loadKitchen() {
  try { const { orders } = await api('orders?scope=active'); state.kitchen = orders; if (state.tab === 'kitchen') render(); } catch (e) {}
}

async function loadStats() {
  try { state.stats = await api('stats'); if (state.tab === 'reports') render(); } catch (e) {}
}

async function boot() {
  try {
    const [cfg, menu] = await Promise.all([api('config'), api('menu')]);
    state.config = cfg; state.dishes = menu.dishes;
  } catch (e) {
    app.innerHTML = '<div class="empty">Could not load the menu: ' + e.message + '</div>';
    return;
  }
  saveCart();
  const t = new URLSearchParams(location.search).get('tab');
  if (t && ['menu','cart','track','kitchen','reports'].includes(t)) { setTab(t); } else { render(); }
  setInterval(loadKitchen, 15000);
}
document.querySelectorAll('#tabbar button').forEach(b => b.onclick = () => setTab(b.dataset.tab));
boot();
