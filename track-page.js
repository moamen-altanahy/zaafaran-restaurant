"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TRACK_JS = exports.TRACK_HTML = void 0;
/**
 * The customer's tracking page: one order, reached by a signed link, refreshed on its own.
 *
 * It carries no inline script, because the app answers every route with a strict policy: the page
 * links /track.js and /styles.css from the same origin.
 */
exports.TRACK_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>زعفران — تتبع الطلب</title>
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<header class="topbar"><div class="brand"><span class="logo">ز</span><div><b>زعفران</b><small>تتبع الطلب</small></div></div>
<a class="ghost" href="/">المنيو</a></header>
<main id="track" class="wrap"><div class="card"><p class="desc">جاري تحميل الطلب…</p></div></main>
<script src="/track.js" defer></script>
</body>
</html>`;
exports.TRACK_JS = `(function(){
  var el = document.getElementById('track');
  var token = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '');
  var STEPS = [['new','جديد'],['preparing','قيد التحضير'],['ready','جاهز'],['delivered','تم التسليم']];
  function money(v){ return Number(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}) + ' ج.م'; }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  function render(o){
    if(!o){ el.innerHTML = '<div class="card"><h2>الرابط غير صالح</h2><p class="desc">الرابط ده مش بيفتح طلب. اطلب الرابط من المطعم تاني.</p></div>'; return; }
    var at = STEPS.findIndex(function(s){ return s[0] === o.status; });
    var bar = STEPS.map(function(s,i){
      return '<div class="step ' + (i <= at ? 'on' : '') + (o.status === 'cancelled' ? ' off' : '') + '"><i></i><span>' + s[1] + '</span></div>';
    }).join('');
    var items = (o.items||[]).map(function(i){
      return '<div class="top-item"><span>' + esc(i.name_snapshot) + ' × ' + i.qty + '</span><b>' + money(i.line_total) + '</b></div>';
    }).join('');
    el.innerHTML = '<div class="card">'
      + '<div class="section-title"><h2>' + esc(o.public_id) + '</h2><span>' + (o.status === 'cancelled' ? 'ملغي' : STEPS[Math.max(at,0)][1]) + '</span></div>'
      + '<div class="steps">' + bar + '</div>'
      + '<div class="card">' + items
      + '<div class="top-item"><span>التوصيل</span><b>' + money(o.delivery_fee) + '</b></div>'
      + '<div class="top-item"><span>ضريبة القيمة المضافة</span><b>' + money(o.vat) + '</b></div>'
      + '<div class="totals grand"><span>الإجمالي</span><b>' + money(o.total) + '</b></div></div>'
      + '<p class="desc">الصفحة بتتحدث لوحدها كل 15 ثانية. اتحفظ الرابط ده عشان تتابع طلبك.</p></div>';
  }
  function load(){
    fetch('/api/track?t=' + encodeURIComponent(token), { headers: { accept: 'application/json' } })
      .then(function(r){ if(!r.ok) throw new Error('bad'); return r.json(); })
      .then(function(d){ render(d.order); })
      .catch(function(){ render(null); });
  }
  load();
  setInterval(load, 15000);
})();`;
