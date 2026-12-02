'use strict';
/* পাওনান যুব সংঘ — member app frontend (vanilla JS, same pattern as NASIBA). */

const GALLERY = [
  { src: 'gallery-1.jpg', cap: 'দলীয় ছবি — রাতের ম্যাচে আমাদের দল' },
  { src: 'gallery-2.jpg', cap: 'জয়ের উদ্‌যাপনে সবাই একসাথে' },
  { src: 'gallery-3.jpg', cap: 'চ্যাম্পিয়ন ট্রফি হাতে' },
  { src: 'gallery-4.jpg', cap: 'ট্রফি আর মেডেল নিয়ে বিজয়ীরা' },
  { src: 'gallery-5.jpg', cap: 'পাওনান প্রিমিয়ার লিগের খেলোয়াড়েরা' },
  { src: 'gallery-6.jpg', cap: 'ম্যাচ শুরুর আগে মাঠে দুই দল' },
  { src: 'gallery-7.jpg', cap: 'মাঠে আমাদের ফুটবল দল' },
  { src: 'gallery-8.jpg', cap: 'পুরস্কার বিতরণী অনুষ্ঠান — মঞ্চে ট্রফি হস্তান্তর' },
  { src: 'gallery-9.jpg', cap: 'চ্যাম্পিয়ন ট্রফি হাতে পাওনান বিডি টাইগার্স' },
  { src: 'gallery-10.jpg', cap: 'রানার্স-আপ পাওনান কিংস XI — ট্রফি হাতে দুই খেলোয়াড়' },
];

const BN = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const toBn = (n) => String(n).replace(/[0-9]/g, (d) => BN[+d]);
const fmtDate = (ms) => {
  if (!ms) return '—';
  const d = new Date(Number(ms));
  return toBn(d.toLocaleDateString('en-GB')) + ', ' + toBn(d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let token = localStorage.getItem('pjs_token') || '';
let me = null;
let currentView = 'home';

async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error && (data.error.bn || data.error.en)) || 'কিছু সমস্যা হয়েছে');
  return data;
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), 2600);
}

function avatarHtml(photoData, name, xl = false) {
  if (photoData) return `<img class="avatar${xl ? ' xl' : ''}" src="${photoData}" alt="">`;
  const initial = esc((name || '?').trim().charAt(0) || '?');
  return `<span class="avatar-fallback${xl ? ' xl' : ''}">${initial}</span>`;
}

/* ------------------------------------------------------------ photo picker */
function readPhoto(input, cb, maxSize = 512, square = false) {
  const file = input.files && input.files[0];
  if (!file) return cb('');
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    const max = maxSize;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (square) {
      /* Center-crop to a square, then shrink — profile photos stay light. */
      const side = Math.min(img.width, img.height);
      const out = Math.min(max, side);
      canvas.width = out;
      canvas.height = out;
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out);
    } else {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
    URL.revokeObjectURL(url);
    cb(canvas.toDataURL('image/jpeg', 0.85));
  };
  img.onerror = () => { URL.revokeObjectURL(url); cb(''); };
  img.src = url;
}

/* ---------------------------------------------------------------- gallery */
function galleryHtml() {
  return `<div class="gallery">${GALLERY.map((g, i) => `
    <button class="g-item" type="button" data-lb="${i}">
      <img src="${g.src}" alt="${esc(g.cap)}" loading="lazy">
      <span class="g-cap">${esc(g.cap)}</span>
    </button>`).join('')}</div>`;
}
function bindGallery(scope) {
  scope.querySelectorAll('[data-lb]').forEach((b) => b.addEventListener('click', () => openLb(+b.dataset.lb)));
}
let lbIndex = 0;
function renderLb() {
  const g = GALLERY[lbIndex];
  document.getElementById('lbImg').src = g.src;
  document.getElementById('lbTitle').textContent = g.cap;
  document.getElementById('lbCount').textContent = toBn(lbIndex + 1) + ' / ' + toBn(GALLERY.length);
  document.getElementById('lbPrev').disabled = lbIndex === 0;
  document.getElementById('lbNext').disabled = lbIndex === GALLERY.length - 1;
}
function openLb(i) {
  lbIndex = i;
  renderLb();
  document.getElementById('lightbox').classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeLb() {
  document.getElementById('lightbox').classList.remove('open');
  document.body.style.overflow = '';
}
document.getElementById('lbClose').addEventListener('click', closeLb);
document.getElementById('lbPrev').addEventListener('click', () => { if (lbIndex > 0) { lbIndex--; renderLb(); } });
document.getElementById('lbNext').addEventListener('click', () => { if (lbIndex < GALLERY.length - 1) { lbIndex++; renderLb(); } });
document.getElementById('lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeLb(); });

/* ------------------------------------------------------------------- auth */
const landingEl = document.getElementById('landing');
const appEl = document.getElementById('app');
/* ------------------------------------------------------------ ad banners */
let sliderTimer = null;
function defaultBannerHtml() {
  return `<div class="bslider"><div class="bslide on bslide-default">
    <span class="ad-tag">বিজ্ঞাপন</span>
    <div class="bd-title">PAWNAN PREMIER LEAGUE</div>
    <div class="bd-sub">ডে-নাইট ক্রিকেট টুর্নামেন্ট · ১৬ ডিসেম্বর</div>
    <div class="bd-place">পাওনান · হাটিপাড়া, বংখুরী · মানিকগঞ্জ সদর</div>
  </div></div>`;
}
function bannerSliderHtml(banners) {
  if (!banners || !banners.length) return defaultBannerHtml();
  const slides = banners.map((b, i) => `
    <div class="bslide${i === 0 ? ' on' : ''}"><img src="${b.photoData}" alt="${esc(b.title || 'বিজ্ঞাপন')}">${b.title ? `<div class="bslide-cap">${esc(b.title)}</div>` : ''}</div>`).join('');
  const multi = banners.length > 1;
  return `<div class="bslider">${slides}
    ${multi ? `<button type="button" class="barrow prev" aria-label="আগের ছবি">‹</button><button type="button" class="barrow next" aria-label="পরের ছবি">›</button>
    <div class="bdots">${banners.map((_, i) => `<button type="button" class="bdot${i === 0 ? ' on' : ''}" data-dot="${i}" aria-label="ছবি ${i + 1}"></button>`).join('')}</div>` : ''}
  </div>`;
}
function initSlider(root) {
  if (sliderTimer) { clearInterval(sliderTimer); sliderTimer = null; }
  if (!root) return;
  const slides = root.querySelectorAll('.bslide');
  if (slides.length < 2) return;
  const dots = root.querySelectorAll('.bdot');
  let idx = 0;
  const go = (n) => {
    idx = (n + slides.length) % slides.length;
    slides.forEach((sl, i) => sl.classList.toggle('on', i === idx));
    dots.forEach((d, i) => d.classList.toggle('on', i === idx));
  };
  const prev = root.querySelector('.barrow.prev'), next = root.querySelector('.barrow.next');
  if (prev) prev.addEventListener('click', () => go(idx - 1));
  if (next) next.addEventListener('click', () => go(idx + 1));
  dots.forEach((d) => d.addEventListener('click', () => go(+d.dataset.dot)));
  sliderTimer = setInterval(() => go(idx + 1), 4000);
}
async function loadBannersInto(el) {
  if (!el) return;
  try { const r = await api('/banners'); el.innerHTML = bannerSliderHtml(r.banners); }
  catch (e) { el.innerHTML = defaultBannerHtml(); }
  initSlider(el);
}
loadBannersInto(document.getElementById('landingBanner'));

async function loadShowcase() {
  try {
    const r = await api('/showcase');
    const sec = document.getElementById('showcaseSection');
    const grid = document.getElementById('showcaseGrid');
    if (!r.members || !r.members.length) { sec.classList.add('hidden'); return; }
    grid.innerHTML = r.members.map((m) => `
      <div class="sc-card${m.vip ? ' vip' : ''}">${m.vip ? '<span class="sc-vip-badge">⭐ VIP</span>' : ''}${avatarHtml(m.photoData, m.name, true)}<div class="sc-name">${esc(m.name)}</div><div class="sc-role">${esc(m.roleLabel)}</div></div>`).join('');
    sec.classList.remove('hidden');
  } catch (e) { /* showcase is optional on the landing */ }
}
loadShowcase();


document.getElementById('landingGallery').innerHTML = galleryHtml();
bindGallery(landingEl);

const tabLogin = document.getElementById('tabLogin');
const tabRegister = document.getElementById('tabRegister');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
function showTab(reg) {
  tabLogin.classList.toggle('active', !reg);
  tabRegister.classList.toggle('active', reg);
  loginForm.classList.toggle('hidden', reg);
  registerForm.classList.toggle('hidden', !reg);
  const t = document.getElementById('authTitle'), st = document.getElementById('authSubtitle');
  if (t) t.textContent = reg ? 'Join Our Club!' : 'Welcome Back!';
  if (st) st.textContent = reg ? 'পাওনান যুব সংঘের সদস্য হতে রেজিস্ট্রেশন করুন' : 'আপনার অ্যাকাউন্টে লগইন করুন';
}
tabLogin.addEventListener('click', () => showTab(false));
tabRegister.addEventListener('click', () => showTab(true));

let regPhotoData = '';
document.getElementById('regPhoto').addEventListener('change', (e) => {
  readPhoto(e.target, (d) => {
    regPhotoData = d;
    const p = document.getElementById('regPhotoPreview');
    if (d) { p.src = d; p.classList.remove('hidden'); } else p.classList.add('hidden');
  }, 512, true);
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = document.getElementById('loginError');
  err.textContent = '';
  try {
    const r = await api('/login', { method: 'POST', body: { mobile: document.getElementById('loginMobile').value.trim(), password: document.getElementById('loginPassword').value } });
    token = r.token; me = r.user;
    localStorage.setItem('pjs_token', token);
    enterApp();
  } catch (ex) { err.textContent = ex.message; }
});

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = document.getElementById('registerError');
  err.textContent = '';
  try {
    const r = await api('/register', {
      method: 'POST',
      body: {
        name: document.getElementById('regName').value.trim(),
        mobile: document.getElementById('regMobile').value.trim(),
        address: document.getElementById('regAddress').value.trim(),
        roleInClub: 'সদস্য',
        password: document.getElementById('regPassword').value,
        photoData: regPhotoData,
      },
    });
    token = r.token; me = r.user;
    localStorage.setItem('pjs_token', token);
    toast('রেজিস্ট্রেশন সম্পন্ন! স্বাগতম 🎉');
    enterApp();
  } catch (ex) { err.textContent = ex.message; }
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  try { await api('/logout', { method: 'POST' }); } catch (_) { /* ignore */ }
  token = ''; me = null;
  localStorage.removeItem('pjs_token');
  appEl.classList.add('hidden');
  landingEl.classList.remove('hidden');
  window.scrollTo(0, 0);
});

/* --------------------------------------------------------------- app shell */
const IC = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const NAV = [
  { id: 'home', label: 'হোম', icon: IC('<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>') },
  { id: 'members', label: 'সদস্য', icon: IC('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="17" cy="9.5" r="2.6"/><path d="M15.6 15.2c2.3.1 4.1 1.5 4.7 4.3"/>') },
  { id: 'notices', label: 'নোটিশ', icon: IC('<path d="M4 10.5v3h3l7 4V6.5l-7 4H4z"/><path d="M17.8 9.2a4 4 0 0 1 0 5.6"/><path d="M8 14.3V17a2.2 2.2 0 0 0 4.4 0v-1.4"/>') },
  { id: 'chat', label: 'চ্যাট', icon: IC('<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H12l-4.6 3.6v-3.6h-.9A2.5 2.5 0 0 1 4 13.5v-7z"/><circle cx="8.4" cy="10" r="1.15" fill="currentColor" stroke="none"/><circle cx="12" cy="10" r="1.15" fill="currentColor" stroke="none"/><circle cx="15.6" cy="10" r="1.15" fill="currentColor" stroke="none"/>') },
  { id: 'gallery', label: 'গ্যালারি', icon: IC('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4.5 17.5l4.3-3.8 3.4 2.9 2.9-2.4 4.4 3.3"/>') },
  { id: 'invite', label: 'আমন্ত্রণ', icon: IC('<path d="M20.5 3.5L10.2 13.8"/><path d="M20.5 3.5L14.2 20.5l-4-6.7-6.7-4 17-6.3z"/>') },
  { id: 'fund', label: 'ফান্ড', icon: IC('<rect x="3.5" y="6.5" width="17" height="12" rx="2.5"/><path d="M3.5 10.2h17"/><circle cx="16.8" cy="14.4" r="1.15" fill="currentColor" stroke="none"/>') },
  { id: 'activity', label: 'আসা-যাওয়া', icon: IC('<path d="M4.6 8.6A8.5 8.5 0 1 1 3.6 13"/><path d="M3.5 4.5v4.2h4.2"/><path d="M12 8v4.5l3 1.8"/>'), admin: true },
  { id: 'profile', label: 'প্রোফাইল', icon: IC('<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4"/>') },
];
function buildNav() {
  const items = NAV.filter((n) => !n.admin || (me && me.isAdmin));
  const top = document.getElementById('topNav');
  if (top) {
    top.innerHTML = items.map((n) =>
      `<button type="button" class="tnav-btn nv-${n.id}${currentView === n.id ? ' active' : ''}" data-nav="${n.id}" aria-label="${n.label}"><span class="ic">${n.icon}</span><span class="lbl">${n.label}</span></button>`).join('');
    top.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => showView(b.dataset.nav)));
    if (!window.__quickBound) { window.__quickBound = true; document.addEventListener('click', (e) => { const q = e.target.closest('[data-quick]'); if (q) showView(q.dataset.quick); }); }
    const act = top.querySelector('.tnav-btn.active');
    if (act) act.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
}
function showView(id) {
  currentView = id;
  document.querySelectorAll('#appMain .view').forEach((v) => v.classList.add('hidden'));
  document.getElementById('view-' + id).classList.remove('hidden');
  buildNav();
  ({ home: renderHome, members: renderMembers, notices: renderNotices, chat: renderChat, gallery: renderGalleryView, invite: renderInvite, fund: renderFund, profile: renderProfile, activity: renderActivity }[id] || (() => {}))();
  window.scrollTo(0, 0);
}
function enterApp() {
  landingEl.classList.add('hidden');
  appEl.classList.remove('hidden');
  showView('home');
}

/* ------------------------------------------------------------------- home */
async function renderHome() {
  const el = document.getElementById('view-home');
  let count = '';
  try { const r = await api('/members'); count = toBn(r.members.length); } catch (_) { /* ignore */ }
  el.innerHTML = `
    <div id="homeBanner"></div>
    <div class="hero-photo" style="border-radius:16px;box-shadow:var(--shadow)"><img src="hero.jpg" alt="পাওনান যুব সংঘের দল"></div>
    <p class="muted" style="text-align:center;margin:10px 0 16px">স্বাগতম, <strong>${esc(me.name)}</strong>${me.isAdmin ? '<span class="admin-badge">অ্যাডমিন</span>' : ''} · মোট সদস্য: ${count} জন</p>
    <div class="quick-bar">
      <button type="button" class="quick-btn q-fund" data-quick="fund"><span class="q-ic">💰</span>চাঁদা দিন</button>
      <button type="button" class="quick-btn q-ledger" data-quick="fund"><span class="q-ic">📊</span>আয়-ব্যয়</button>
      <button type="button" class="quick-btn q-gallery" data-quick="gallery"><span class="q-ic">🖼️</span>গ্যালারি</button>
    </div>
    <article class="notice">
      <div class="notice-banner">
        <div class="notice-date"><div class="d">১৬</div><div class="m">ডিসেম্বর</div></div>
        <div><h3>পাওনান প্রিমিয়ার লিগ (PPL)</h3><p>ডে-নাইট ক্রিকেট টুর্নামেন্ট</p></div>
      </div>
      <div class="notice-body">
        <p>পাওনান যুব সংঘের আয়োজনে <strong>পাওনান প্রিমিয়ার লিগ (PPL)</strong> ডে-নাইট ক্রিকেট টুর্নামেন্ট — স্থান: পাওনান, হাটিপাড়া, বংখুরী, মানিকগঞ্জ সদর।</p>
        <div class="ppl-count" data-countdown></div>
        <div class="invite-banner">সবাই আমন্ত্রিত — মাঠে দেখা হবে!</div>
      </div>
    </article>
    <div class="about" style="margin-top:14px">
      <h3 class="about-motto">খেলা, সেবা আর মানবিকতা — এই আমাদের অঙ্গীকার</h3>
      <p>মাঠে ক্রিকেট আর ফুটবল, মাঠের বাইরে মানুষের পাশে — খাদ্য সহায়তা আর রক্তদানসহ এলাকার সব ভালো কাজে পাওনান যুব সংঘ।</p>
    </div>
    ${me.isAdmin ? `<div class="card" style="margin-top:14px">
      <h3>বিজ্ঞাপনের ছবি — উপরে দেখায়</h3>
      <p class="muted">এখানে ছবি বসালে অ্যাপ আর ওয়েবসাইটের একদম উপরে বড় করে দেখাবে। কয়েকটা ছবি দিলে একটার পর একটা নিজে নিজে বদলাবে।</p>
      <form class="inline-form" id="bnForm">
        <label>ছবির উপরে লেখা (না দিলেও চলবে)<input id="bnTitle" placeholder="যেমন: পাওনান প্রিমিয়ার লিগ — ১৬ ডিসেম্বর"></label>
        <div class="photo-row"><img id="bnPhotoPreview" class="banner-preview hidden" alt=""><label class="btn-secondary file-btn">ছবি বেছে নিন<input id="bnPhoto" type="file" accept="image/*" hidden></label></div>
        <p class="form-error" id="bnError"></p>
        <button class="btn-primary" type="submit">বিজ্ঞাপন যোগ করুন</button>
      </form>
      <div id="bnAdminList"></div>
    </div>` : ''}`;
  loadBannersInto(document.getElementById('homeBanner'));
  if (me.isAdmin) {
    bnPhotoData = '';
    const drawBnList = async () => {
      try {
        const r = await api('/banners');
        const box = document.getElementById('bnAdminList');
        if (!box) return;
        box.innerHTML = (r.banners || []).map((b) => `
          <div class="sc-admin-row"><img class="bn-thumb" src="${b.photoData}" alt=""><span class="m-info"><span class="m-name">${esc(b.title) || 'বিজ্ঞাপনের ছবি'}</span></span><button type="button" class="btn-danger" data-bn-del="${b.id}">সরান</button></div>`).join('');
        box.querySelectorAll('[data-bn-del]').forEach((btn) => btn.addEventListener('click', async () => {
          if (!confirm('এই বিজ্ঞাপনের ছবিটা সরিয়ে দেবেন?')) return;
          try { await api('/admin/banners/' + btn.dataset.bnDel, { method: 'DELETE' }); toast('সরানো হয়েছে'); renderHome(); } catch (ex) { toast(ex.message); }
        }));
      } catch (e) { /* ignore */ }
    };
    drawBnList();
    document.getElementById('bnPhoto').addEventListener('change', (e) => readPhoto(e.target, (d) => {
      bnPhotoData = d || '';
      const pv = document.getElementById('bnPhotoPreview');
      if (d) { pv.src = d; pv.classList.remove('hidden'); } else pv.classList.add('hidden');
    }, 1024));
    document.getElementById('bnForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = document.getElementById('bnError'); err.textContent = '';
      if (!bnPhotoData) { err.textContent = 'আগে একটা ছবি বেছে নিন'; return; }
      try {
        await api('/admin/banners', { method: 'POST', body: { title: document.getElementById('bnTitle').value.trim(), photoData: bnPhotoData } });
        toast('বিজ্ঞাপন যোগ হয়েছে — উপরে দেখা যাচ্ছে');
        renderHome();
      } catch (ex) { err.textContent = ex.message; }
    });
  }
}
let bnPhotoData = '';

/* ---------------------------------------------------------------- members */
let allMembers = [];
let scPhotoData = '';
async function renderMembers() {
  const el = document.getElementById('view-members');
  el.innerHTML = `<h2 class="view-title">সদস্য তালিকা</h2>${me.isAdmin ? `
    <div class="card">
      <h3>ছবিসহ সদস্য যোগ করুন</h3>
      <p class="muted">এখানে যোগ করা সদস্যদের ছবি আর নাম ওয়েবসাইটের সামনের পেজে "আমাদের সদস্যরা" অংশে সবাই দেখতে পাবে। এক এক করে যোগ করুন।</p>
      <form class="inline-form" id="scForm">
        <label>নাম<input id="scName" required placeholder="সদস্যের নাম"></label>
        <label>পদবি<select id="scRole">${roleOptions('সদস্য')}</select></label>
        <label class="check-row"><input type="checkbox" id="scVip"> ⭐ VIP হিসেবে যোগ করুন (সভাপতি / ক্যাশিয়ারের জন্য)</label>
        <div class="photo-row"><img id="scPhotoPreview" class="avatar-preview hidden" alt=""><label class="btn-secondary file-btn">ছবি বেছে নিন<input id="scPhoto" type="file" accept="image/*" hidden></label></div>
        <p class="form-error" id="scError"></p>
        <button class="btn-primary" type="submit">যোগ করুন</button>
      </form>
      <div id="scAdminList"></div>
    </div>` : ''}<input class="search-input" id="memberSearch" placeholder="নাম, এলাকা বা ভূমিকা দিয়ে খুঁজুন…"><div id="memberList"><p class="muted">লোড হচ্ছে…</p></div>`;
  if (me.isAdmin) {
    scPhotoData = '';
    const drawScList = async () => {
      try {
        const r = await api('/showcase');
        const box = document.getElementById('scAdminList');
        box.innerHTML = (r.members || []).map((m) => `
          <div class="sc-admin-row">${avatarHtml(m.photoData, m.name)}<span class="m-info"><span class="m-name">${esc(m.name)}${m.vip ? ' <span class="vip-badge">⭐ VIP</span>' : ''}</span><br><span class="m-sub">${esc(m.roleLabel)}</span></span><button type="button" class="btn-secondary" data-sc-vip="${m.id}" data-vip="${m.vip ? 1 : 0}">${m.vip ? 'VIP সরান' : '⭐ VIP করুন'}</button><button type="button" class="btn-danger" data-sc-del="${m.id}">সরান</button></div>`).join('');
        box.querySelectorAll('[data-sc-del]').forEach((b) => b.addEventListener('click', async () => {
          if (!confirm('এই সদস্যকে সামনের পেজ থেকে সরিয়ে দেবেন?')) return;
          try { await api('/admin/showcase/' + b.dataset.scDel, { method: 'DELETE' }); toast('সরানো হয়েছে'); drawScList(); } catch (ex) { toast(ex.message); }
        }));
        box.querySelectorAll('[data-sc-vip]').forEach((b) => b.addEventListener('click', async () => {
          try { await api('/admin/showcase/' + b.dataset.scVip + '/vip', { method: 'POST', body: { vip: b.dataset.vip !== '1' } }); toast('আপডেট হয়েছে'); drawScList(); } catch (ex) { toast(ex.message); }
        }));
      } catch (e) { /* ignore */ }
    };
    drawScList();
    document.getElementById('scPhoto').addEventListener('change', (e) => readPhoto(e.target, (d) => {
      scPhotoData = d || '';
      const pv = document.getElementById('scPhotoPreview');
      if (d) { pv.src = d; pv.classList.remove('hidden'); } else pv.classList.add('hidden');
    }));
    document.getElementById('scForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = document.getElementById('scError'); err.textContent = '';
      try {
        await api('/admin/showcase', { method: 'POST', body: { name: document.getElementById('scName').value.trim(), roleLabel: document.getElementById('scRole').value.trim() || 'সদস্য', photoData: scPhotoData, vip: document.getElementById('scVip').checked } });
        toast('সদস্য যোগ হয়েছে — সামনের পেজে দেখা যাচ্ছে');
        renderMembers();
      } catch (ex) { err.textContent = ex.message; }
    });
  }
  try {
    const r = await api('/members');
    allMembers = r.members;
    drawMembers('');
    document.getElementById('memberSearch').addEventListener('input', (e) => drawMembers(e.target.value));
  } catch (ex) { el.insertAdjacentHTML('beforeend', `<p class="form-error">${esc(ex.message)}</p>`); }
}
const VERIFIED_BADGE = '<svg class="vbadge" viewBox="0 0 24 24" aria-label="Verified"><path fill="#facc15" d="M12 1l2.6 2 3.2-.3 1.2 3 2.8 1.6-.6 3.2L22 12l-1.8 2.5.6 3.2-2.8 1.6-1.2 3-3.2-.3L12 23l-2.6-2-3.2.3-1.2-3-2.8-1.6.6-3.2L2 12l1.8-2.5-.6-3.2 2.8-1.6 1.2-3 3.2.3z"/><path d="M7.5 12.3l3 3 6-6.3" fill="none" stroke="#07271a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const USER_ICON = '<svg class="pcard-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>';

function drawMembers(q) {
  const list = document.getElementById('memberList');
  const s = String(q || '').toLowerCase();
  const rows = allMembers.filter((m) => !s || (m.name + ' ' + m.address + ' ' + m.roleInClub + ' ' + (m.bio || '')).toLowerCase().includes(s));
  const cards = rows.map((m) => `
    <div class="pcard" data-member="${m.id}" role="button" tabindex="0">
      <div class="pcard-photo">${m.photoData ? `<img src="${m.photoData}" alt="">` : `<span class="pcard-ini">${esc(String(m.name || '?').trim().charAt(0))}</span>`}</div>
      <div class="pcard-frost"></div>
      <div class="pcard-body">
        <div class="pcard-name">${esc(m.name)}${m.verified ? VERIFIED_BADGE : ''}${m.isAdmin ? '<span class="admin-badge">অ্যাডমিন</span>' : ''}${m.blocked ? '<span class="blocked-badge">ব্লক করা</span>' : ''}</div>
        <p class="pcard-bio">${esc(m.bio || m.roleInClub)}</p>
        <div class="pcard-row">
          <span class="pcard-count">${USER_ICON}<span data-fcount="${m.id}">${toBn(m.followersCount || 0)}</span></span>
          ${m.id !== me.id ? `<button type="button" class="pcard-follow${m.following ? ' on' : ''}" data-follow="${m.id}">${m.following ? 'Following ✓' : 'Follow +'}</button>` : ''}
        </div>
      </div>
    </div>`).join('');
  list.innerHTML = `<p class="muted">মোট ${toBn(rows.length)} জন সদস্য</p>` + (cards ? `<div class="member-grid">${cards}</div>` : '<p class="muted">কেউ পাওয়া যায়নি।</p>');
  list.querySelectorAll('[data-member]').forEach((c) => c.addEventListener('click', () => openMember(c.dataset.member)));
  list.querySelectorAll('[data-follow]').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    const id = b.dataset.follow;
    const m = allMembers.find((x) => x.id === id);
    const next = !(m && m.following);
    try {
      const r = await api('/members/' + id + (next ? '/follow' : '/unfollow'), { method: 'POST' });
      if (m) { m.following = r.following; m.followersCount = r.followersCount; }
      b.classList.toggle('on', r.following);
      b.textContent = r.following ? 'Following ✓' : 'Follow +';
      const fc = list.querySelector(`[data-fcount="${id}"]`);
      if (fc) fc.textContent = toBn(r.followersCount);
    } catch (ex) { toast(ex.message); }
  }));
}
async function openMember(id) {
  const el = document.getElementById('view-member');
  document.querySelectorAll('#appMain .view').forEach((v) => v.classList.add('hidden'));
  el.classList.remove('hidden');
  el.innerHTML = '<p class="muted">লোড হচ্ছে…</p>';
  window.scrollTo(0, 0);
  try {
    const r = await api('/members/' + id);
    const m = r.member;
    el.innerHTML = `
      <button type="button" class="small-btn" id="backToMembers">← সদস্য তালিকায় ফিরুন</button>
      <div class="card profile-head" style="margin-top:12px">
        ${avatarHtml(m.photoData, m.name, true)}
        <h3 style="font-size:1.3rem">${esc(m.name)}${m.verified ? VERIFIED_BADGE : ''}${m.isAdmin ? '<span class="admin-badge">অ্যাডমিন</span>' : ''}${m.blocked ? '<span class="blocked-badge">ব্লক করা</span>' : ''}</h3>
        ${m.bio ? `<p class="profile-bio">${esc(m.bio)}</p>` : ''}
        <div class="profile-counts"><span class="pcard-count">${USER_ICON}<b data-pf-count>${toBn(m.followersCount || 0)}</b>&nbsp;ফলোয়ার</span></div>
        <div class="row-actions" style="justify-content:center">
          ${m.id !== me.id ? `<button type="button" class="pcard-follow${m.following ? ' on' : ''}" id="pfFollow">${m.following ? 'Following ✓' : 'Follow +'}</button>` : ''}
          ${me.isAdmin ? `<button type="button" class="btn-secondary" id="toggleVerified">${m.verified ? 'ভেরিফাইড ✓ — বন্ধ করুন' : 'ভেরিফাইড করুন'}</button>` : ''}
        </div>
        <div class="kv">
          <span class="k">ভূমিকা</span><span class="v">${esc(m.roleInClub)}</span>
          <span class="k">ঠিকানা</span><span class="v">${esc(m.address) || '—'}</span>
          <span class="k">মোবাইল</span><span class="v"><a href="tel:${esc(m.mobile)}">${esc(toBn(m.mobile))}</a></span>
          <span class="k">যোগদান</span><span class="v">${fmtDate(m.joinedAt)}</span>
        </div>
        ${me.isAdmin ? `<div class="role-edit"><label>পদবি (শুধু অ্যাডমিন বদলাতে পারে)<select id="roleInput">${roleOptions(m.roleInClub)}</select></label><button type="button" class="btn-secondary" id="saveRole">পদবি সেভ করুন</button></div>` : ''}
        ${me.isAdmin && !m.isAdmin ? `<div class="row-actions">${m.blocked ? '<button type="button" class="btn-secondary" id="unblockMember">ব্লক খুলুন</button>' : '<button type="button" class="btn-danger" id="blockMember">ব্লক করুন</button>'}<button type="button" class="btn-danger" id="removeMember">সদস্য সরিয়ে দিন</button></div>` : ''}
      </div>`;
    document.getElementById('backToMembers').addEventListener('click', () => showView('members'));
    const pf = document.getElementById('pfFollow');
    if (pf) pf.addEventListener('click', async () => {
      const next = !m.following;
      try {
        const r = await api('/members/' + id + (next ? '/follow' : '/unfollow'), { method: 'POST' });
        m.following = r.following; m.followersCount = r.followersCount;
        pf.classList.toggle('on', r.following);
        pf.textContent = r.following ? 'Following ✓' : 'Follow +';
        const fc = el.querySelector('[data-pf-count]');
        if (fc) fc.textContent = toBn(r.followersCount);
      } catch (ex) { toast(ex.message); }
    });
    const sr = document.getElementById('saveRole');
    if (sr) sr.addEventListener('click', async () => {
      const role = document.getElementById('roleInput').value.trim() || 'সদস্য';
      try {
        await api('/admin/members/' + id + '/role', { method: 'POST', body: { roleInClub: role } });
        toast('পদবি সেভ হয়েছে ✓');
        openMember(id);
      } catch (ex) { toast(ex.message); }
    });
    const tv = document.getElementById('toggleVerified');
    if (tv) tv.addEventListener('click', async () => {
      try {
        await api('/members/' + id + '/verified', { method: 'POST', body: { verified: !m.verified } });
        toast(m.verified ? 'ভেরিফাইড বন্ধ করা হয়েছে' : 'ভেরিফাইড করা হয়েছে ✓');
        openMember(id);
      } catch (ex) { toast(ex.message); }
    });
    const bm = document.getElementById('blockMember');
    if (bm) bm.addEventListener('click', async () => {
      if (!confirm(m.name + '-কে ব্লক করবেন? তিনি আর লগইন করতে পারবেন না।')) return;
      try { await api('/admin/members/' + id + '/block', { method: 'POST' }); toast('সদস্যকে ব্লক করা হয়েছে'); openMember(id); }
      catch (ex) { toast(ex.message); }
    });
    const ub = document.getElementById('unblockMember');
    if (ub) ub.addEventListener('click', async () => {
      try { await api('/admin/members/' + id + '/unblock', { method: 'POST' }); toast('ব্লক খোলা হয়েছে'); openMember(id); }
      catch (ex) { toast(ex.message); }
    });
    const rm = document.getElementById('removeMember');
    if (rm) rm.addEventListener('click', async () => {
      if (!confirm(m.name + '-কে সদস্য তালিকা থেকে সরিয়ে দেবেন?')) return;
      try { await api('/admin/members/' + id, { method: 'DELETE' }); toast('সদস্য সরানো হয়েছে'); showView('members'); }
      catch (ex) { toast(ex.message); }
    });
  } catch (ex) { el.innerHTML = `<p class="form-error">${esc(ex.message)}</p>`; }
}

/* ---------------------------------------------------------------- notices */
async function renderNotices() {
  const el = document.getElementById('view-notices');
  el.innerHTML = `<h2 class="view-title">নোটিশ বোর্ড</h2>
    ${me.isAdmin ? `<div class="card"><h3>নতুন নোটিশ দিন</h3>
      <form class="inline-form" id="noticeForm">
        <label>শিরোনাম<input id="ntTitle" required></label>
        <label>লেখা<textarea id="ntBody" rows="3" required></textarea></label>
        <div class="photo-row"><img id="ntPhotoPreview" class="avatar-preview hidden" alt=""><label class="btn-secondary file-btn">ছবি যোগ করুন (ঐচ্ছিক)<input id="ntPhoto" type="file" accept="image/*" hidden></label></div>
        <p class="form-error" id="ntError"></p>
        <button class="btn-primary" type="submit">নোটিশ প্রকাশ করুন</button>
      </form></div>` : ''}
    <div id="noticeList"><p class="muted">লোড হচ্ছে…</p></div>`;
  let ntPhotoData = '';
  if (me.isAdmin) {
    document.getElementById('ntPhoto').addEventListener('change', (e) => readPhoto(e.target, (d) => {
      ntPhotoData = d;
      const p = document.getElementById('ntPhotoPreview');
      if (d) { p.src = d; p.classList.remove('hidden'); } else p.classList.add('hidden');
    }));
    document.getElementById('noticeForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/notices', { method: 'POST', body: { title: document.getElementById('ntTitle').value.trim(), body: document.getElementById('ntBody').value.trim(), photoData: ntPhotoData } });
        toast('নোটিশ প্রকাশ হয়েছে');
        renderNotices();
      } catch (ex) { document.getElementById('ntError').textContent = ex.message; }
    });
  }
  try {
    const r = await api('/notices');
    const list = document.getElementById('noticeList');
    list.innerHTML = r.notices.map((n) => `
      <div class="card notice-item">
        <h3>${esc(n.title)}</h3>
        <p class="n-meta">${esc(n.authorName)} · ${fmtDate(n.createdAt)}</p>
        <p style="white-space:pre-wrap">${esc(n.body)}</p>
        ${n.photoData ? `<img class="n-photo" src="${n.photoData}" alt="">` : ''}
        ${me.isAdmin ? `<div class="row-actions"><button type="button" class="btn-danger" data-del-notice="${n.id}">মুছে দিন</button></div>` : ''}
      </div>`).join('') || '<p class="muted">এখনো কোনো নোটিশ নেই।</p>';
    list.querySelectorAll('[data-del-notice]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('এই নোটিশটি মুছে দেবেন?')) return;
      try { await api('/notices/' + b.dataset.delNotice, { method: 'DELETE' }); renderNotices(); } catch (ex) { toast(ex.message); }
    }));
  } catch (ex) { document.getElementById('noticeList').innerHTML = `<p class="form-error">${esc(ex.message)}</p>`; }
}

/* ------------------------------------------------------------------- chat */
async function renderChat() {
  const el = document.getElementById('view-chat');
  el.innerHTML = `<h2 class="view-title">গ্রুপ চ্যাট</h2>
    <div class="chat-list" id="chatList"><p class="muted">লোড হচ্ছে…</p></div>
    <form class="chat-form" id="chatForm">
      <textarea id="chatText" rows="2" placeholder="মেসেজ লিখুন…" required></textarea>
      <button type="submit">পাঠান</button>
    </form>`;
  document.getElementById('chatForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const ta = document.getElementById('chatText');
    const text = ta.value.trim();
    if (!text) return;
    try { await api('/chat', { method: 'POST', body: { text } }); ta.value = ''; loadChat(); }
    catch (ex) { toast(ex.message); }
  });
  loadChat();
}
async function loadChat() {
  const list = document.getElementById('chatList');
  if (!list) return;
  try {
    const r = await api('/chat');
    list.innerHTML = r.messages.map((m) => `
      <div class="chat-msg">
        ${avatarHtml(m.authorPhoto, m.authorName)}
        <div class="chat-bubble">
          <div class="c-head"><strong>${esc(m.authorName)}</strong> · ${fmtDate(m.createdAt)} ${m.canDelete ? `<button type="button" class="chat-del" data-del-msg="${m.id}">মুছুন</button>` : ''}</div>
          <p>${esc(m.text)}</p>
        </div>
      </div>`).join('') || '<p class="muted">এখনো কোনো মেসেজ নেই — প্রথম মেসেজটা আপনিই পাঠান!</p>';
    list.querySelectorAll('[data-del-msg]').forEach((b) => b.addEventListener('click', async () => {
      try { await api('/chat/' + b.dataset.delMsg, { method: 'DELETE' }); loadChat(); } catch (ex) { toast(ex.message); }
    }));
    window.scrollTo(0, document.body.scrollHeight);
  } catch (ex) { list.innerHTML = `<p class="form-error">${esc(ex.message)}</p>`; }
}

/* ---------------------------------------------------------------- gallery */
function renderGalleryView() {
  const el = document.getElementById('view-gallery');
  el.innerHTML = `<h2 class="view-title">ছবির গ্যালারি</h2>` + galleryHtml();
  bindGallery(el);
}

/* Club committee positions — the admin only selects, never types. */
const CLUB_ROLES = ['সভাপতি', 'সহ-সভাপতি', 'সাধারণ সম্পাদক', 'যুগ্ম সাধারণ সম্পাদক', 'সাংগঠনিক সম্পাদক', 'ক্যাশিয়ার (কোষাধ্যক্ষ)', 'অর্থ সম্পাদক', 'প্রচার সম্পাদক', 'দপ্তর সম্পাদক', 'ক্রীড়া সম্পাদক', 'সাংস্কৃতিক সম্পাদক', 'সমাজকল্যাণ সম্পাদক', 'অধিনায়ক', 'সহ-অধিনায়ক', 'টিম ম্যানেজার', 'কোচ', 'কার্যকরী সদস্য', 'সদস্য'];
function roleOptions(current) {
  const list = CLUB_ROLES.includes(current) ? CLUB_ROLES : [current, ...CLUB_ROLES];
  return list.map((r) => `<option value="${esc(r)}"${r === current ? ' selected' : ''}>${esc(r)}</option>`).join('');
}

/* ----------------------------------------------------------------- invite */
function inviteMessage() {
  const url = location.origin + '/';
  return `আসসালামু আলাইকুম! আমি ${me.name}, পাওনান যুব সংঘের পক্ষ থেকে তোমাকে আমাদের ক্লাবের ওয়েবসাইটে আমন্ত্রণ জানাচ্ছি। ক্রিকেট, ফুটবল আর এলাকার মানুষের পাশে থাকার আমাদের সংগঠন — পাওনান যুব সংঘ। এই লিংকে গিয়ে রেজিস্ট্রেশন করো: ${url} — রেজিস্ট্রেশন করলেই সদস্য তালিকা, নোটিশ বোর্ড আর গ্রুপ চ্যাট দেখতে পারবে। ধন্যবাদ!`;
}
async function renderInvite() {
  const el = document.getElementById('view-invite');
  const url = location.origin + '/';
  const msg = inviteMessage();
  el.innerHTML = `<h2 class="view-title">বন্ধুকে আমন্ত্রণ</h2>
    <div class="card">
      <p style="margin-top:0">নাম-নম্বর কিছু লাগবে না — শুধু ওয়েবসাইটের লিংকটা শেয়ার করলেই হবে। বন্ধু লিংকে গিয়ে নিজে রেজিস্ট্রেশন করলেই সদস্য হয়ে যাবে।</p>
      <div class="share-link-box">${esc(url)}</div>
      <button type="button" class="btn-primary" id="shareBtn" style="margin-top:12px">📤 শেয়ার করুন</button>
      <div class="share-grid">
        <a class="share-btn" href="fb-messenger://share/?link=${encodeURIComponent(url)}">💬 Messenger</a>
        <a class="share-btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">🟢 WhatsApp</a>
        <a class="share-btn" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}">📘 Facebook</a>
        <button type="button" class="share-btn" id="copyLinkBtn">🔗 লিংক কপি করুন</button>
      </div>
      <div style="margin-top:16px">
        <label style="font-weight:600">আমন্ত্রণের মেসেজ (কপি করে যেকোনো জায়গায় পাঠাতে পারো)</label>
        <textarea id="inviteMsg" rows="5" readonly style="width:100%;margin-top:6px;padding:11px;border:1px solid var(--line);border-radius:12px">${esc(msg)}</textarea>
        <div class="row-actions">
          <button type="button" class="btn-secondary" id="copyMsg">মেসেজ কপি করুন</button>
        </div>
      </div>
    </div>`;
  document.getElementById('shareBtn').addEventListener('click', async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'পাওনান যুব সংঘ', text: msg, url }); } catch (_) {}
    } else {
      copyText(url);
    }
  });
  document.getElementById('copyLinkBtn').addEventListener('click', () => copyText(url));
  document.getElementById('copyMsg').addEventListener('click', () => copyText(document.getElementById('inviteMsg').value));
}
/* ------------------------------------------------------- PPL countdown */
const PPL_TARGET = new Date('2026-12-16T00:00:00+06:00').getTime();
function tickCountdown() {
  const els = document.querySelectorAll('[data-countdown]');
  if (!els.length) return;
  const diff = PPL_TARGET - Date.now();
  let html;
  if (diff <= 0 && Date.now() < PPL_TARGET + 86400000) {
    html = '<span class="pc-big">আজই ম্যাচের দিন! 🏏</span>';
  } else if (diff <= 0) {
    html = '<span class="pc-big">টুর্নামেন্ট সম্পন্ন হয়েছে</span>';
  } else {
    const d = Math.floor(diff / 86400000), h = Math.floor(diff / 3600000) % 24, m = Math.floor(diff / 60000) % 60, sec = Math.floor(diff / 1000) % 60;
    html = `<span class="pc-label">খেলা শুরু হতে বাকি</span><span class="pc-nums"><b>${toBn(d)}</b> দিন <b>${toBn(String(h).padStart(2, '0'))}</b> ঘণ্টা <b>${toBn(String(m).padStart(2, '0'))}</b> মিনিট <b>${toBn(String(sec).padStart(2, '0'))}</b> সেকেন্ড</span>`;
  }
  els.forEach((e) => { e.innerHTML = html; });
}
setInterval(tickCountdown, 1000);
document.addEventListener('DOMContentLoaded', tickCountdown);

async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('কপি হয়েছে ✓'); }
  catch (_) { toast('কপি হয়নি — হাতে কপি করুন'); }
}

/* ------------------------------------------------------------------- fund */
async function renderFund() {
  const el = document.getElementById('view-fund');
  el.innerHTML = `<h2 class="view-title">ফান্ডের হিসাব</h2>
    <div class="pay-card">
      <h3>ফান্ডে টাকা পাঠান</h3>
      <div class="pay-chips"><span class="chip bkash">বিকাশ</span><span class="chip nagad">নগদ</span></div>
      <p class="pay-num">01608-728827</p>
      <button type="button" class="btn-secondary" id="copyPayNum">📋 নম্বর কপি করুন</button>
      <p class="pay-note">টাকা পাঠিয়ে অ্যাডমিনকে জানিয়ে দিন — আপনার নামে এন্ট্রি যোগ হয়ে যাবে।</p>
    </div>
    <div id="fundTotal"></div>
    <div id="fundTop"></div>
    ${me.isAdmin ? `<div class="card"><h3>নতুন এন্ট্রি যোগ করুন</h3>
      <form class="inline-form" id="fundForm">
        <label>ধরন<select id="fdKind"><option value="in">আয় — সদস্যের চাঁদা / টাকা দেওয়া</option><option value="out">ব্যয় — খরচ</option></select></label>
        <label><span id="fdNameLbl">সদস্যের নাম</span><input id="fdName" required></label>
        <label>পরিমাণ (টাকা)<input id="fdAmount" type="number" min="1" required></label>
        <label>তারিখ<input id="fdDate" type="date" required></label>
        <label>নোট (ঐচ্ছিক)<input id="fdNote" placeholder="যেমন: মাসিক চাঁদা"></label>
        <p class="form-error" id="fdError"></p>
        <button class="btn-primary" type="submit">যোগ করুন</button>
      </form></div>` : ''}
    <div id="fundList"><p class="muted">লোড হচ্ছে…</p></div>`;
  document.getElementById('copyPayNum').addEventListener('click', () => copyText('01608728827'));
  const fdKind = document.getElementById('fdKind');
  if (fdKind) fdKind.addEventListener('change', () => {
    document.getElementById('fdNameLbl').textContent = fdKind.value === 'out' ? 'ব্যয়ের খাত (যেমন: মাঠের খরচ)' : 'সদস্যের নাম';
  });
  if (me.isAdmin) {
    document.getElementById('fdDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('fundForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/fund', { method: 'POST', body: { memberName: document.getElementById('fdName').value.trim(), amountTaka: Number(document.getElementById('fdAmount').value), entryDate: new Date(document.getElementById('fdDate').value).getTime(), note: document.getElementById('fdNote').value.trim(), kind: document.getElementById('fdKind').value } });
        toast('ফান্ড এন্ট্রি যোগ হয়েছে');
        renderFund();
      } catch (ex) { document.getElementById('fdError').textContent = ex.message; }
    });
  }
  try {
    const r = await api('/fund');
    document.getElementById('fundTotal').innerHTML = `<div class="fund-summary">
      <div class="fs-box in"><span class="fs-lbl">মোট আয়</span><span class="fs-amt">৳ ${toBn((r.totalIn || 0).toLocaleString('en-IN'))}</span></div>
      <div class="fs-box out"><span class="fs-lbl">মোট ব্যয়</span><span class="fs-amt">৳ ${toBn((r.totalOut || 0).toLocaleString('en-IN'))}</span></div>
      <div class="fs-box bal"><span class="fs-lbl">বর্তমান ব্যালেন্স</span><span class="fs-amt">৳ ${toBn((r.balance || 0).toLocaleString('en-IN'))}</span></div>
    </div>`;
    const sums = {};
    (r.entries || []).filter((f) => f.kind !== 'out').forEach((f) => { sums[f.memberName] = (sums[f.memberName] || 0) + f.amountTaka; });
    const top3 = Object.entries(sums).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const medals = ['🥇', '🥈', '🥉'];
    document.getElementById('fundTop').innerHTML = top3.length ? `<div class="card top-donors"><h3>🏆 শীর্ষ দাতা</h3>${top3.map((t, i) => `<div class="td-row"><span class="td-medal">${medals[i]}</span><span class="td-name">${esc(t[0])}</span><span class="td-amt">৳ ${toBn(t[1].toLocaleString('en-IN'))}</span></div>`).join('')}</div>` : '';
    const list = document.getElementById('fundList');
    list.innerHTML = r.entries.map((f) => `
      <div class="card fund-row ${f.kind === 'out' ? 'is-out' : 'is-in'}">
        <div><strong>${esc(f.memberName)}</strong><br><span class="muted">${fmtDate(f.entryDate)}${f.note ? ' · ' + esc(f.note) : ''}</span></div>
        <div><span class="amt">${f.kind === 'out' ? '−' : '+'} ৳ ${toBn(f.amountTaka.toLocaleString('en-IN'))}</span>
        ${me.isAdmin ? `<br><button type="button" class="chat-del" data-del-fund="${f.id}">মুছুন</button>` : ''}</div>
      </div>`).join('') || '<p class="muted">এখনো কোনো এন্ট্রি নেই।</p>';
    list.querySelectorAll('[data-del-fund]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('এই এন্ট্রিটি মুছে দেবেন?')) return;
      try { await api('/fund/' + b.dataset.delFund, { method: 'DELETE' }); renderFund(); } catch (ex) { toast(ex.message); }
    }));
  } catch (ex) { document.getElementById('fundList').innerHTML = `<p class="form-error">${esc(ex.message)}</p>`; }
}

/* ------------------------------------------------------------- ID card */
function loadImg(src) { return new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src; }); }
async function downloadIdCard() {
  try {
    const W = 1040, H = 640;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#052e1b'); g.addColorStop(.55, '#0b5130'); g.addColorStop(1, '#083d24');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#d4a017'; x.lineWidth = 10; x.strokeRect(14, 14, W - 28, H - 28);
    x.strokeStyle = 'rgba(245,211,41,.35)'; x.lineWidth = 2; x.strokeRect(30, 30, W - 60, H - 60);
    const logo = await loadImg('logo.jpg');
    if (logo) { x.save(); x.beginPath(); x.arc(118, 112, 62, 0, 7); x.clip(); x.drawImage(logo, 56, 50, 124, 124); x.restore(); x.strokeStyle = '#f5d329'; x.lineWidth = 4; x.beginPath(); x.arc(118, 112, 62, 0, 7); x.stroke(); }
    x.fillStyle = '#ffffff'; x.font = '900 47px system-ui, sans-serif'; x.textBaseline = 'middle';
    x.fillText('PAWNAN JUBO SONGHO', 205, 92);
    x.fillStyle = '#f5d329'; x.font = '700 25px system-ui, sans-serif';
    x.fillText('M E M B E R   I D   C A R D', 207, 140);
    x.fillStyle = 'rgba(245,211,41,.85)'; x.fillRect(207, 162, 420, 3);
    const photo = me.photoData ? await loadImg(me.photoData) : null;
    x.save(); x.beginPath(); x.arc(190, 380, 118, 0, 7); x.clip();
    if (photo) { const sc = Math.max(236 / photo.width, 236 / photo.height); const w = photo.width * sc, h = photo.height * sc; x.drawImage(photo, 190 - w / 2, 380 - h / 2, w, h); }
    else { x.fillStyle = '#15803d'; x.fillRect(72, 262, 236, 236); x.fillStyle = '#fff'; x.font = '900 110px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText((me.name || 'স').trim().charAt(0), 190, 386); x.textAlign = 'left'; }
    x.restore(); x.strokeStyle = '#f5d329'; x.lineWidth = 5; x.beginPath(); x.arc(190, 380, 118, 0, 7); x.stroke();
    const rows = [['নাম', me.name || ''], ['পদবি', me.roleInClub || 'সদস্য'], ['মোবাইল', me.mobile || ''], ['ঠিকানা', me.address || 'পাওনান, মানিকগঞ্জ']];
    let yy = 268;
    rows.forEach((r) => {
      x.fillStyle = '#f5d329'; x.font = '700 27px system-ui, sans-serif'; x.fillText(r[0], 360, yy);
      x.fillStyle = '#ffffff'; x.font = '800 33px system-ui, sans-serif'; x.fillText(String(r[1]), 470, yy);
      yy += 66;
    });
    x.fillStyle = 'rgba(255,255,255,.75)'; x.font = '600 23px system-ui, sans-serif';
    x.fillText('পাওনান, হাটিপাড়া, বংখুরী, মানিকগঞ্জ সদর', 360, yy + 16);
    const a = document.createElement('a'); a.download = 'pawnan-id-card.png'; a.href = cv.toDataURL('image/png'); a.click();
    toast('আইডি কার্ড ডাউনলোড হচ্ছে ✓');
  } catch (e) { toast('দুঃখিত, কার্ড বানানো যায়নি'); }
}

/* ---------------------------------------------------------------- profile */
let profPhotoData = null;
async function renderProfile() {
  const el = document.getElementById('view-profile');
  profPhotoData = me.photoData || '';
  el.innerHTML = `<h2 class="view-title">আমার প্রোফাইল</h2>
    <div class="card">
      <form class="inline-form" id="profileForm">
        <div class="photo-row" style="justify-content:center">
          ${avatarHtml(me.photoData, me.name, true)}
        </div>
        <div class="photo-row" style="justify-content:center">
          <label class="btn-secondary file-btn">ছবি বদলান<input id="profPhoto" type="file" accept="image/*" hidden></label>
        </div>
        <label>নাম<input id="pfName" value="${esc(me.name)}" required></label>
        <label>বায়ো (ছোট পরিচিতি)<input id="pfBio" maxlength="160" value="${esc(me.bio || '')}" placeholder="নিজের সম্পর্কে এক লাইন"></label>
        <label>ঠিকানা<input id="pfAddress" value="${esc(me.address)}"></label>
        <label>মোবাইল (বদলানো যাবে না)<input value="${esc(toBn(me.mobile))}" disabled></label>
        <p class="form-error" id="pfError"></p>
        <button class="btn-primary" type="submit">সংরক্ষণ করুন</button>
      </form>
    </div>
    <div class="card id-card-box"><h3>🪪 আমার সদস্য আইডি কার্ড</h3>
      <p class="muted">তোমার ছবি, নাম আর পদবিসহ প্রফেশনাল আইডি কার্ড — এক চাপে ছবি আকারে ডাউনলোড হবে।</p>
      <button class="btn-primary" type="button" id="idCardBtn">⬇️ আইডি কার্ড ডাউনলোড করুন</button>
    </div>
    <div class="card"><h3>পাসওয়ার্ড বদলান</h3>
      <form class="inline-form" id="passwordForm">
        <label>বর্তমান পাসওয়ার্ড<input id="pwCurrent" type="password" required></label>
        <label>নতুন পাসওয়ার্ড<input id="pwNew" type="password" placeholder="অন্তত ৬ অক্ষর" required></label>
        <p class="form-error" id="pwError"></p>
        <button class="btn-primary" type="submit">পাসওয়ার্ড বদলান</button>
      </form>
    </div>`;
  document.getElementById('profPhoto').addEventListener('change', (e) => readPhoto(e.target, (d) => { if (d) profPhotoData = d; toast('ছবি বেছে নেওয়া হয়েছে — সংরক্ষণ করুন'); }, 512, true));
  document.getElementById('idCardBtn').addEventListener('click', () => downloadIdCard());
  document.getElementById('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api('/me', { method: 'PUT', body: { name: document.getElementById('pfName').value.trim(), bio: document.getElementById('pfBio').value.trim(), address: document.getElementById('pfAddress').value.trim(), photoData: profPhotoData } });
      me = r.user;
      toast('প্রোফাইল সংরক্ষিত হয়েছে ✓');
      renderProfile();
    } catch (ex) { document.getElementById('pfError').textContent = ex.message; }
  });
  document.getElementById('passwordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/profile', { method: 'POST', body: { currentPassword: document.getElementById('pwCurrent').value, newPassword: document.getElementById('pwNew').value } });
      toast('পাসওয়ার্ড বদল হয়েছে ✓');
      e.target.reset();
    } catch (ex) { document.getElementById('pwError').textContent = ex.message; }
  });
}

/* --------------------------------------------------------------- activity */
async function renderActivity() {
  const el = document.getElementById('view-activity');
  el.innerHTML = `<h2 class="view-title">আসা-যাওয়া (শুধু অ্যাডমিন)</h2><div id="activityBox"><p class="muted">লোড হচ্ছে…</p></div>`;
  try {
    const r = await api('/admin/activity');
    const typeBn = { register: 'রেজিস্ট্রেশন', login: 'লগইন', logout: 'লগআউট' };
    document.getElementById('activityBox').innerHTML = `
      <div class="card"><h3>সদস্যদের যোগদান ও শেষ লগইন</h3>
        ${r.members.map((m) => `<div class="activity-item"><strong>${esc(m.name)}</strong>${m.isAdmin ? '<span class="admin-badge">অ্যাডমিন</span>' : ''}<br><span class="muted">${esc(toBn(m.mobile))} · যোগদান: ${fmtDate(m.joinedAt)} · শেষ লগইন: ${m.lastLoginAt ? fmtDate(m.lastLoginAt) : '—'}</span></div>`).join('')}
      </div>
      <div class="card"><h3>সাম্প্রতিক আসা-যাওয়া</h3>
        ${r.events.map((e) => `<div class="activity-item"><strong>${esc(e.memberName)}</strong> — ${typeBn[e.type] || e.type}<br><span class="muted">${fmtDate(e.createdAt)}</span></div>`).join('') || '<p class="muted">কোনো রেকর্ড নেই।</p>'}
      </div>`;
  } catch (ex) { document.getElementById('activityBox').innerHTML = `<p class="form-error">${esc(ex.message)}</p>`; }
}

/* ------------------------------------------------------------------- boot */
(async () => {
  if (!token) return;
  try {
    const r = await api('/me');
    me = r.user;
    enterApp();
  } catch (_) {
    token = ''; localStorage.removeItem('pjs_token');
  }
})();
