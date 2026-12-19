(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('id-ID');
const rp = n => (n < 0 ? '-' : '') + 'Rp' + nf.format(Math.abs(Math.round(n || 0)));
const fd = d => d && d.length >= 10 ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : (d || '');
const pad = n => String(n).padStart(2, '0');
const num = v => Number(String(v == null ? '' : v).replace(/\D/g, ''));
const now = new Date(), TODAY = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const COLORS = ['#14513f', '#c23b2b', '#d9822b', '#2f7fa8', '#7a5fb0', '#8a9a2f', '#b05f87', '#5a6b64'];
const Y0 = now.getFullYear(), M0 = now.getMonth() + 1;
const S = { ai: false, aiModel: '', kasNames: '', token: localStorage.getItem('rt_token'), me: null, members: [], cats: [], shared: false, charts: [], rows: {}, sort: { k: 'date', d: -1 }, rep: null };
const ST = { f: { m: M0, y: Y0, cat: '', mem: '' }, rf: { m: M0, y: Y0, cat: '', mem: '', q: '', type: '' }, sf: { m: M0, y: Y0, dues: '' }, pf: { m: 0, y: Y0, dues: '' }, inf: { m: M0, y: Y0 }, ly: { y: Y0 }, ex: { y: Y0 } };
const per = st => st.y + '-' + pad(st.m);
const PAGES = {}, ACT = {}, FORMS = {};
let busyN = 0, CONF = null;

/* ---------- util UI ---------- */
function busy(d) { busyN += d; $('#bar').classList.toggle('on', busyN > 0); }
function toast(msg, t = '') { const e = document.createElement('div'); e.className = 'toast ' + t; e.textContent = msg; $('#toasts').append(e); setTimeout(() => e.remove(), t === 'err' ? 6000 : 3500); }
const dlg = () => $('#dlg');
function modal(html) { $('#dlgBody').innerHTML = html; if (!dlg().open) dlg().showModal(); }
function closeModal() { if (dlg().open) dlg().close(); }
function confirmBox(msg, ok = 'Ya, hapus') {
  return new Promise(res => { CONF = res; modal(`<h3>Konfirmasi</h3><p>${esc(msg)}</p><div class="row end"><button class="btn" data-act="closeDlg" data-r="0">Batal</button><button class="btn danger" data-act="closeDlg" data-r="1">${esc(ok)}</button></div>`); });
}
const API = () => /^https:\/\/script\.google\.com\//.test(CONFIG.API_URL) ? CONFIG.API_URL : (localStorage.getItem('rt_api') || '');
async function api(action, p = {}) {
  busy(1);
  try {
    let j;
    try { j = await (await fetch(API(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token: S.token, p }) })).json(); }
    catch (e) { throw new Error('Tidak bisa terhubung ke server. Periksa koneksi internet atau URL API di config.js.'); }
    if (!j.ok) { if (/Sesi berakhir/.test(j.error)) { logout(); } throw new Error(j.error); }
    return j.data;
  } finally { busy(-1); }
}
const guard = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, 'err'); } };

/* ---------- komponen ---------- */
const opts = (list, sel) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`).join('');
const sel = (st, k, label, list) => `<label>${label}<select data-st="${st}" data-k="${k}">${opts(list, ST[st][k])}</select></label>`;
function fbar(st, o = {}) {
  const yrs = []; for (let y = Y0 + 1; y >= Y0 - 4; y--) yrs.push([y, y]);
  let h = '<div class="filters noprint">';
  if (o.m !== false) h += sel(st, 'm', 'Bulan', (o.all ? [[0, 'Semua bulan']] : []).concat(BULAN.map((b, i) => [i + 1, b])));
  h += sel(st, 'y', 'Tahun', (o.all ? [[0, 'Semua tahun']] : []).concat(yrs));
  if (o.cat) h += sel(st, 'cat', 'Kategori', [['', 'Semua kategori']].concat(S.cats.map(c => [c.name, c.name])));
  if (o.mem) h += sel(st, 'mem', 'Anggota', [['', 'Semua anggota']].concat(S.members.filter(m => m.active).map(m => [m.id, m.name])));
  if (o.dues) h += sel(st, 'dues', 'Jenis iuran', [['', 'Semua iuran']].concat(o.dues.map(d => [d.id, d.name])));
  if (o.type) h += sel(st, 'type', 'Jenis', [['', 'Semua'], ['in', 'Pemasukan'], ['out', 'Pengeluaran']]);
  if (o.q) h += `<label>Cari<input data-st="${st}" data-k="q" value="${esc(ST[st].q)}" placeholder="Ketik lalu Enter"></label>`;
  return h + '</div>';
}
const head = (t, right = '') => `<div class="ph"><h1>${esc(t)}</h1><div class="acts noprint">${right}</div></div>`;
const stat = (l, v, c = '', x = '') => `<div class="stat ${c}"><span>${l}</span><b>${v}</b>${x}</div>`;
const empty = m => `<div class="empty">${m}</div>`;
function table(cols, rows, foot = '') {
  if (!rows.length) return empty('Belum ada data untuk ditampilkan.');
  return `<div class="tw"><table><thead><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}" ${c.k ? `data-act="sort" data-k="${c.k}"` : ''}>${c.h}${c.k && S.sort.k === c.k ? (S.sort.d > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c.n ? 'n' : ''}">${c.f(r)}</td>`).join('')}</tr>`).join('')}</tbody>${foot}</table></div>`;
}
const tag = s => `<span class="tag ${s.split(' ')[0] === 'Dibayar' ? 'Sebagian' : s.split(' ')[0]}">${esc(s)}</span>`;
const amt = t => `<span class="${t.kind === 'in' ? 'pos' : 'neg'}">${t.kind === 'in' ? '+' : '-'}${rp(t.amount)}</span>`;
function view(html) { S.charts.forEach(c => c.destroy()); S.charts = []; $('#view').innerHTML = html; }
function chart(id, cfg) { cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false }, cfg.options || {}); S.charts.push(new Chart($(id), cfg)); }
const money = (name, val = '', label = 'Nominal (Rp)', req = true) => `<label>${label}<input name="${name}" data-money inputmode="numeric" autocomplete="off" placeholder="mis. 25.000" value="${val ? nf.format(val) : ''}" ${req ? 'required' : ''}></label>`;
const memberOpts = sel => opts(S.members.filter(m => m.active).map(m => [m.id, m.name]), sel);
const catOpts = sel => opts(S.cats.filter(c => c.active).map(c => [c.name, c.name]), sel);
const SCAN_LABEL = 'Foto nota / struk / invoice / bukti transfer';
const fileField = (label = 'Foto nota / bukti (opsional)', scan = false) => { const on = scan && S.ai; return `<label class="full">${on ? SCAN_LABEL : label}<input type="file" name="file" accept="image/*,application/pdf" ${on ? 'data-scan' : ''}><span class="hint scanmsg" aria-live="polite">${on ? '✨ Unggah fotonya — kolom di bawah terisi otomatis. Periksa dulu sebelum menyimpan.' : 'Foto dikecilkan otomatis. PDF maksimal 2 MB.'}</span></label>`; };
const setv = (f, n, v) => { const el = f.querySelector(`[name="${n}"]`); if (el && v !== undefined && v !== null && v !== '') el.value = el.dataset.money !== undefined ? nf.format(v) : v; };
async function scan(el) {
  const f = el.form, msg = f.querySelector('.scanmsg'), file = el.files[0]; if (!file) return;
  msg.textContent = '⏳ Membaca foto…'; el.disabled = true;
  try {
    const r = await api('receipt_scan', { receipt: await toReceipt(file) });
    setv(f, 'date', r.date); setv(f, 'amount', r.amount); setv(f, 'description', r.description); setv(f, 'source', r.description); setv(f, 'category', r.category); setv(f, 'member_id', r.member_id); setv(f, 'note', r.note);
    const got = [r.amount && 'nominal', r.date && 'tanggal', r.description && 'deskripsi', r.category && 'kategori'].filter(Boolean);
    msg.textContent = got.length ? '✔ Terisi otomatis: ' + got.join(', ') + '. Periksa dulu sebelum menyimpan.' : 'Tidak ada data yang terbaca. Silakan isi manual.';
    if (r.type === 'in' && f.dataset.form === 'expense') msg.textContent += ' ⚠ Bukti ini sepertinya UANG MASUK, gunakan menu Scan Struk / Invoice.';
    if (r.duplicate) msg.textContent += ' ⚠ Nomor referensi ini sudah pernah dicatat.';
  } catch (e) { msg.textContent = '⚠ ' + e.message + ' (isi manual saja)'; }
  finally { el.disabled = false; }
}
const b64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
async function toReceipt(file) {
  if (!file || !file.size) return null;
  if (file.type === 'application/pdf') { if (file.size > 2e6) throw new Error('PDF maksimal 2 MB'); return { mime: file.type, data: await b64(file) }; }
  if (!file.type.startsWith('image/')) throw new Error('Bukti harus berupa foto atau PDF');
  try {
    const im = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas');
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return { mime: 'image/jpeg', data: c.toDataURL('image/jpeg', .85).split(',')[1] };
  } catch (e) { throw new Error('Foto tidak bisa dibaca. Coba foto lain (JPG/PNG).'); }
}

/* ---------- ekspor ---------- */
function dl(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const xlsx = (name, sheets) => { const wb = XLSX.utils.book_new(); Object.entries(sheets).forEach(([n, r]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(r.length ? r : [['(kosong)']]), n.slice(0, 31))); XLSX.writeFile(wb, name + '.xlsx'); };
const csv = (name, rows) => dl(new Blob(['\ufeff' + rows.map(r => r.map(c => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(',')).join('\n')], { type: 'text/csv' }), name + '.csv');
function pdf(title, blocks) {
  const doc = new jspdf.jsPDF(); let y = 16; doc.setFontSize(14); doc.text(title, 14, y); y += 8;
  blocks.forEach(b => { if (y > 255) { doc.addPage(); y = 16; } doc.setFontSize(11); doc.text(b.h, 14, y + 3); doc.autoTable({ startY: y + 6, head: [b.head], body: b.body.length ? b.body : [['(kosong)']], styles: { fontSize: 8 }, headStyles: { fillColor: [20, 81, 63] } }); y = doc.lastAutoTable.finalY + 8; });
  doc.save(title.replace(/\s+/g, '_') + '.pdf');
}
const objRows = list => list.length ? [Object.keys(list[0])].concat(list.map(o => Object.values(o))) : [];
function repBlocks(r, raw) {
  const f = raw ? (x => x) : rp, s = r.s, kb = kasRows(s.kas, f);
  return [
    { h: 'Ringkasan', head: ['Keterangan', 'Nominal'], body: [['Saldo awal', f(s.opening)], ['Total pemasukan', f(s.income)], ['Total pengeluaran', f(s.expense)], ['Iuran terkumpul', f(s.dues.collected)], ['Iuran belum dibayar', f(s.dues.unpaid)], ['Saldo akhir', f(s.closing)]] },
    ...(kb.length ? [{ h: 'Rekonsiliasi kas (Uang Terdata vs Uang yang Ada)', head: ['Keterangan', 'Nilai'], body: kb }] : []),
    { h: 'Pengeluaran per kategori', head: ['Kategori', 'Total', 'Budget'], body: s.by_category.map(c => [c.name, f(c.total), c.budget ? f(c.budget) : '-']) },
    { h: 'Status iuran', head: ['Anggota', 'Iuran', 'Tagihan', 'Dibayar', 'Sisa', 'Status'], body: r.bills.map(b => [b.member_name, b.dues_name, f(b.amount_due), f(b.paid), f(b.remaining), b.status]) },
    { h: 'Daftar transaksi', head: ['Tanggal', 'Jenis', 'Nama', 'Kategori', 'Deskripsi', 'Nominal', 'Keterangan'], body: r.tx.map(t => [fd(t.date), t.kind === 'in' ? 'Pemasukan' : 'Pengeluaran', t.member, t.category, t.description, f(t.amount), t.note || '']) }
  ];
}
function yearBlocks(r, raw) {
  const f = raw ? (x => x) : rp;
  return [{ h: 'Rekap bulanan ' + r.year, head: ['Bulan', 'Pemasukan', 'Pengeluaran', 'Saldo akhir'], body: r.monthly.map((m, i) => [BULAN[i], f(m.income), f(m.expense), f(m.closing)]) },
    { h: 'Pengeluaran per kategori', head: ['Kategori', 'Total'], body: r.by_category.map(c => [c.name, f(c.total)]) },
    { h: 'Total setahun', head: ['Keterangan', 'Nominal'], body: [['Total pemasukan', f(r.total_income)], ['Total pengeluaran', f(r.total_expense)]] }];
}
const exportBar = (a) => `<button class="btn" data-act="print">Cetak</button><button class="btn" data-act="exp" data-a="${a}" data-t="xlsx">Excel</button><button class="btn" data-act="exp" data-a="${a}" data-t="csv">CSV</button><button class="btn" data-act="exp" data-a="${a}" data-t="pdf">PDF</button>`;

/* ---------- shell & routing ---------- */
const NAV = [['Dashboard', [['dashboard', 'Ringkasan Keuangan'], ['grafik', 'Grafik Keuangan']]], ['Keuangan', [['pemasukan', 'Pemasukan'], ['pengeluaran', 'Pengeluaran'], ['scan', 'Scan Struk / Invoice'], ['riwayat', 'Riwayat Transaksi'], ['cekkas', 'Cek Kas']]], ['Iuran', [['iuran-daftar', 'Daftar Iuran'], ['iuran-status', 'Status Pembayaran'], ['iuran-riwayat', 'Riwayat Pembayaran']]], ['Laporan', [['lap-bulanan', 'Laporan Bulanan'], ['lap-tahunan', 'Laporan Tahunan'], ['ekspor', 'Ekspor Data']]], ['Pengaturan', [['anggota', 'Data Anggota'], ['kategori', 'Kategori Pengeluaran'], ['iuran-daftar', 'Pengaturan Iuran'], ['akun', 'Pengaturan Akun'], ['audit', 'Riwayat Perubahan']]]];
const MEMBER_NAV = [['pengeluaran', 'Catat Pengeluaran'], ['scan', 'Scan Struk / Invoice'], ['riwayat', 'Riwayat Pengeluaran'], ['akun', 'Akun']];
const route = () => (location.hash.replace(/^#\/?/, '') || (S.me.role === 'admin' ? 'dashboard' : 'pengeluaran'));
function shell() {
  document.body.classList.remove('noscroll');
  const adm = S.me.role === 'admin', r = route();
  $('#root').innerHTML = adm
    ? `<div class="app" id="app"><div class="scrim" data-act="closeMenu"></div><div class="mbar noprint"><button class="hb" data-act="menu" aria-label="Buka menu" aria-expanded="false" aria-controls="side">☰</button><span class="mtitle">${esc(CONFIG.APP_NAME)}</span></div><aside class="side" id="side" aria-label="Menu utama"><div class="sidehead"><div class="brand">${esc(CONFIG.APP_NAME)}</div><button class="x" data-act="closeMenu" aria-label="Tutup menu">✕</button></div>${NAV.map(([g, items]) => `<div class="grp">${g}</div>${items.map(([k, l]) => `<a href="#/${k}" class="${k === r ? 'on' : ''}">${l}</a>`).join('')}`).join('')}<div class="grp">${esc(S.me.name)}</div><a href="#" data-act="logout">Keluar</a></aside><main class="main"><div id="view"></div></main></div>`
    : `<div class="app m"><nav class="top"><span class="brand">${esc(CONFIG.APP_NAME)}</span>${MEMBER_NAV.filter(([k]) => k !== 'riwayat' || true).map(([k, l]) => `<a href="#/${k}" class="${k === r ? 'on' : ''}">${l}</a>`).join('')}${S.shared ? `<a href="#/bersama" class="${r === 'bersama' ? 'on' : ''}">Pengeluaran Bersama</a>` : ''}<span class="sp"></span><span class="mut">${esc(S.me.name)}</span><a href="#" data-act="logout">Keluar</a></nav><main class="main"><div id="view"></div></main></div>`;
}
const MEMBER_OK = ['pengeluaran', 'scan', 'riwayat', 'akun', 'bersama'];
const render = guard(async () => {
  if (!S.me) return;
  let r = route(); if (S.me.role !== 'admin' && !MEMBER_OK.includes(r)) { location.hash = '#/pengeluaran'; return; }
  shell(); $('#view').innerHTML = empty('Memuat…');
  if (!PAGES[r]) r = 'dashboard';
  await PAGES[r]();
});
window.addEventListener('hashchange', render);

/* ---------- login ---------- */
async function showLogin(msg = '') {
  S.me = null; $('#root').innerHTML = `<div class="login"><form class="card" data-form="login"><h1>${esc(CONFIG.APP_NAME)}</h1><p class="mut" style="margin:0">Masuk untuk mencatat dan melihat keuangan keluarga.</p><label>Nama<select name="name" required><option value="">Memuat…</option></select></label><label>PIN / Password<input type="password" name="secret" autocomplete="current-password" required></label><div class="err" id="lerr">${esc(msg)}</div><button class="btn pri" type="submit">Masuk</button></form></div>`;
  try { const names = await api('login_names'); if (!names.length) $('#lerr').textContent = 'Belum ada akun yang bisa login. Jalankan menu "Keuangan RT → 1. Setup awal" di Google Sheet, lalu isi PIN anggota lewat akun admin.'; $('select[name=name]').innerHTML = '<option value="">Pilih nama Anda</option>' + names.map(n => `<option>${esc(n)}</option>`).join(''); }
  catch (e) { $('#lerr').textContent = e.message; }
}
function logout() { localStorage.removeItem('rt_token'); S.token = null; showLogin(); }
async function boot() {
  const b = await api('bootstrap'); S.me = b.me; S.members = b.members; S.cats = b.categories; S.shared = b.shared; S.ai = !!b.ai; S.kasNames = b.kas_names || ''; S.aiModel = b.ai_model || '';
  if (!location.hash) location.hash = S.me.role === 'admin' ? '#/dashboard' : '#/pengeluaran'; else render();
}
FORMS.apiurl = f => { const u = String(new FormData(f).get('u')).trim(); if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(u)) throw new Error('URL harus diawali https://script.google.com/ dan berakhiran /exec'); localStorage.setItem('rt_api', u); location.reload(); };
FORMS.login = async f => {
  const v = Object.fromEntries(new FormData(f)), j = await api('login', { name: v.name, secret: v.secret });
  S.token = j.token; localStorage.setItem('rt_token', j.token); await boot();
};

/* ---------- Dashboard ---------- */
async function loadSummary(withFilters) { const f = ST.f; return api('summary', { month: per(f), category: withFilters ? f.cat : '', member_id: withFilters ? f.mem : '' }); }
PAGES.dashboard = async () => {
  const s = await loadSummary(true), d = s.dues, f = ST.f;
  view(head('Ringkasan Keuangan', `<span class="mut">${BULAN[f.m - 1]} ${f.y}</span>`) + fbar('f', { cat: true, mem: true }) +
    `<div class="eq">${stat('Saldo awal', rp(s.opening), '', `<small>${s.opening_manual ? 'diisi manual' : 'otomatis dari bulan lalu'} · <button class="link noprint" data-act="setOpening">Ubah</button></small>`)}<i>+</i>${stat('Pemasukan', rp(s.income), 'in')}<i>−</i>${stat('Pengeluaran', rp(s.expense), 'out')}<i>=</i>${stat('Saldo akhir', rp(s.closing), 'total')}</div>
    <div class="eq">${stat('Iuran terkumpul', rp(d.collected), 'in', '<small>sudah masuk sebagai pemasukan</small>')}${stat('Iuran belum dibayar', rp(d.unpaid), 'warn', `<small>dari tagihan ${rp(d.billed)}</small>`)}<div class="stat"><span>Status iuran</span><div class="chips"><span class="tag Lunas">${d.lunas} lunas</span><span class="tag Sebagian">${d.sebagian} sebagian</span><span class="tag Belum">${d.belum} belum</span><span class="tag Terlambat">${d.terlambat} terlambat</span></div></div></div>
    ${kasBlock(s.kas)}<div class="grid2"><div class="card"><h2>Belum membayar iuran</h2>${table([{ h: 'Anggota', f: r => esc(r.member_name) }, { h: 'Iuran', f: r => esc(r.dues_name) }, { h: 'Sisa', n: 1, f: r => rp(r.remaining) }, { h: 'Status', f: r => tag(r.status) }], d.unpaid_list)}</div>
    <div class="card"><h2>Transaksi terbaru</h2>${table([{ h: 'Tanggal', f: r => fd(r.date) }, { h: 'Keterangan', f: r => esc(r.description) + `<div class="mut">${esc(r.member)} · ${esc(r.category)}</div>` }, { h: 'Nominal', n: 1, f: amt }], s.recent)}</div></div>
    <div class="card" style="margin-top:16px"><h2>Pengeluaran per kategori${f.cat || f.mem ? ' (terfilter): ' + rp(s.expense_filtered) : ''}</h2>${table([{ h: 'Kategori', f: r => esc(r.name) }, { h: 'Total', n: 1, f: r => rp(r.total) }, { h: 'Budget bulanan', n: 1, f: r => r.budget ? rp(r.budget) : '-' }, { h: 'Terpakai', f: r => r.budget ? `<div class="bar ${r.total > r.budget ? 'over' : ''}"><i style="width:${Math.min(100, r.total / r.budget * 100)}%"></i></div>` : '' }], s.by_category)}</div>`);
};
PAGES.grafik = async () => {
  const s = await loadSummary(true), f = ST.f, m = s.monthly;
  view(head('Grafik Keuangan', `<span class="mut">Tahun ${f.y}</span>`) + fbar('f', { cat: true, mem: true }) +
    `<div class="card"><h2>Pemasukan dan pengeluaran per bulan</h2><div class="ch"><canvas id="c1"></canvas></div></div><div class="grid2"><div class="card"><h2>Pengeluaran per kategori — ${BULAN[f.m - 1]}</h2><div class="ch"><canvas id="c2"></canvas></div></div><div class="card"><h2>Saldo akhir setiap bulan</h2><div class="ch"><canvas id="c3"></canvas></div></div></div>`);
  const css = getComputedStyle(document.documentElement), tick = { ticks: { callback: v => nf.format(v) } };
  chart('#c1', { type: 'bar', data: { labels: BULAN.map(b => b.slice(0, 3)), datasets: [{ label: 'Pemasukan', data: m.map(x => x.income), backgroundColor: '#1f8a5b' }, { label: 'Pengeluaran', data: m.map(x => x.expense), backgroundColor: '#c23b2b' }] }, options: { scales: { y: tick }, plugins: { tooltip: { callbacks: { label: c => c.dataset.label + ': ' + rp(c.raw) } } } } });
  chart('#c2', { type: 'doughnut', data: { labels: s.by_category.map(c => c.name), datasets: [{ data: s.by_category.map(c => c.total), backgroundColor: COLORS }] }, options: { plugins: { tooltip: { callbacks: { label: c => c.label + ': ' + rp(c.raw) } } } } });
  chart('#c3', { type: 'line', data: { labels: BULAN.map(b => b.slice(0, 3)), datasets: [{ label: 'Saldo akhir', data: m.map(x => x.closing), borderColor: '#14513f', backgroundColor: '#14513f33', fill: true, tension: .25 }] }, options: { scales: { y: tick }, plugins: { tooltip: { callbacks: { label: c => rp(c.raw) } } } } });
};
ACT.setOpening = guard(async () => {
  const s = await loadSummary(false);
  modal(`<h3>Saldo awal ${BULAN[ST.f.m - 1]} ${ST.f.y}</h3><form class="form" data-form="opening"><div class="full mut">Saat ini ${rp(s.opening)} (${s.opening_manual ? 'diisi manual' : 'otomatis = saldo akhir bulan sebelumnya'}). Isi manual untuk bulan pertama pemakaian atau untuk mengoreksi.</div>${money('amount', Math.max(0, s.opening), 'Saldo awal (Rp)')}<div class="full row end"><button type="button" class="btn" data-act="closeDlg">Batal</button>${s.opening_manual ? '<button type="button" class="btn" data-act="clearOpening">Pakai otomatis</button>' : ''}<button class="btn pri" type="submit">Simpan</button></div></form>`);
});
ACT.clearOpening = guard(async () => { await api('opening_set', { month: per(ST.f), amount: 0, clear: true }); closeModal(); toast('Saldo awal kembali otomatis', 'ok'); render(); });
FORMS.opening = async f => { await api('opening_set', { month: per(ST.f), amount: num(new FormData(f).get('amount')) }); closeModal(); toast('Saldo awal disimpan', 'ok'); render(); };

/* ---------- Pengeluaran & pemasukan ---------- */
async function recentList(me) {
  const rows = (await api('tx_list', { month: M0 < 10 ? Y0 + '-0' + M0 : Y0 + '-' + M0, type: 'out' })).filter(t => !me || t.by === S.me.name || t.member_id === S.me.id).slice(0, 10);
  return `<div class="card"><h2>Pengeluaran terakhir bulan ini</h2>${table([{ h: 'Tanggal', f: r => fd(r.date) }, { h: 'Nama', f: r => esc(r.member) }, { h: 'Kategori', f: r => esc(r.category) }, { h: 'Deskripsi', f: r => esc(r.description) }, { h: 'Nominal', n: 1, f: r => rp(r.amount) }], rows)}</div>`;
}
PAGES.pengeluaran = async () => {
  const adm = S.me.role === 'admin';
  view(head('Catat Pengeluaran') + `<div class="card"><form class="form" data-form="expense">${S.ai ? fileField('', true) : ''}<label>Digunakan oleh<select name="member_id" required>${memberOpts(S.me.id)}</select></label><label>Tanggal<input type="date" name="date" value="${TODAY}" required></label><label>Kategori<select name="category" required>${catOpts('')}</select></label>${money('amount')}<label class="full">Nama atau deskripsi barang/jasa<input name="description" maxlength="200" required placeholder="mis. Beras 5 kg"></label><label class="full">Keterangan tambahan (opsional)<textarea name="note" rows="2" maxlength="500"></textarea></label>${S.ai ? '' : fileField()}<div class="full"><button class="btn pri" type="submit">Simpan pengeluaran</button></div></form></div>` + '<div id="rec"></div>');
  $('#rec').innerHTML = await recentList(!adm);
};
FORMS.expense = async f => {
  const v = Object.fromEntries(new FormData(f)), receipt = await toReceipt(f.file.files[0]);
  await api('expense_add', { member_id: v.member_id, date: v.date, category: v.category, description: v.description, amount: num(v.amount), note: v.note, receipt });
  toast('Pengeluaran berhasil dicatat', 'ok'); render();
};
PAGES.pemasukan = async () => {
  const st = ST.inf, rows = await api('tx_list', { month: per(st), type: 'in' });
  view(head('Pemasukan') + `<div class="card"><form class="form" data-form="income">${S.ai ? fileField('', true) : ''}<label>Tanggal<input type="date" name="date" value="${TODAY}" required></label><label>Sumber pemasukan<input name="source" maxlength="150" required placeholder="mis. Setoran bulanan"></label>${money('amount')}<label>Penerima / pencatat<input name="recipient" value="${esc(S.me.name)}" required></label><label class="full">Keterangan<textarea name="note" rows="2"></textarea></label>${S.ai ? '' : fileField('Bukti pembayaran (opsional)')}<div class="full"><button class="btn pri" type="submit">Simpan pemasukan</button><span class="hint"> Pembayaran iuran otomatis tercatat di sini lewat menu Iuran — jangan diinput ulang.</span></div></form></div>` + fbar('inf') + `<div class="card"><h2>Pemasukan ${BULAN[st.m - 1]} ${st.y}</h2>${txTable(rows, true)}</div>`);
  S.rows = Object.fromEntries(rows.map(r => [r.id, r]));
};
FORMS.income = async f => {
  const v = Object.fromEntries(new FormData(f));
  await api('income_save', { date: v.date, source: v.source, amount: num(v.amount), recipient: v.recipient, note: v.note, receipt: await toReceipt(f.file.files[0]) });
  toast('Pemasukan berhasil disimpan', 'ok'); render();
};

/* ---------- Riwayat transaksi ---------- */
function txTable(rows, adm) {
  const s = S.sort, v = { date: r => r.date + r.created_at, amount: r => r.amount };
  rows = rows.slice().sort((a, b) => { const x = v[s.k](a), y = v[s.k](b); return (x > y ? 1 : x < y ? -1 : 0) * s.d; });
  const tin = rows.filter(r => r.kind === 'in').reduce((t, r) => t + r.amount, 0), tout = rows.filter(r => r.kind === 'out').reduce((t, r) => t + r.amount, 0);
  const foot = `<tfoot><tr><td colspan="5">Total (${rows.length} transaksi)</td><td class="n">${tin ? `<span class="pos">+${rp(tin)}</span> ` : ''}${tout ? `<span class="neg">-${rp(tout)}</span>` : ''}</td><td colspan="2"></td></tr></tfoot>`;
  return table([{ h: 'Tanggal', k: 'date', f: r => fd(r.date) }, { h: 'Nama', f: r => esc(r.member) }, { h: 'Jenis', f: r => `<span class="tag ${r.kind}">${r.kind === 'in' ? 'Pemasukan' : 'Pengeluaran'}</span>` }, { h: 'Kategori', f: r => esc(r.category) }, { h: 'Deskripsi', f: r => esc(r.description) }, { h: 'Nominal', k: 'amount', n: 1, f: amt }, { h: 'Keterangan', f: r => esc(r.note) }, { h: '', f: r => `<div class="row noprint">${r.receipt ? `<button class="btn sm" data-act="receipt" data-kind="${r.kind}" data-id="${r.id}">Bukti</button>` : ''}${adm && !r.linked ? `<button class="btn sm" data-act="editTx" data-id="${r.id}">Edit</button><button class="btn sm danger" data-act="delTx" data-id="${r.id}">Hapus</button>` : ''}</div>` }], rows, foot);
}
async function loadTx(st, extra = {}) {
  const f = ST[st], p = Object.assign({}, extra);
  if (f.y && f.m) p.month = per(f); else if (f.y) p.year = f.y;
  ['cat', 'mem', 'q', 'type'].forEach(k => { if (f[k]) p[{ cat: 'category', mem: 'member_id' }[k] || k] = f[k]; });
  const rows = await api('tx_list', p); S.rows = Object.fromEntries(rows.map(r => [r.id, r])); return rows;
}
PAGES.riwayat = async () => {
  const adm = S.me.role === 'admin';
  let rows = await loadTx('rf', adm ? {} : { type: 'out' });
  if (!adm) { rows = rows.filter(t => t.member_id === S.me.id || t.by === S.me.name); S.rows = Object.fromEntries(rows.map(r => [r.id, r])); }
  view(head(adm ? 'Riwayat Transaksi' : 'Riwayat Pengeluaran Saya') + fbar('rf', { all: true, cat: true, mem: adm, q: true, type: adm }) + `<div class="card">${txTable(rows, adm)}</div>`);
};
PAGES.bersama = async () => {
  const rows = await loadTx('rf', { type: 'out' });
  view(head('Pengeluaran Bersama') + fbar('rf', { all: true, cat: true, mem: true, q: true }) + `<div class="card">${txTable(rows, false)}</div>`);
};
ACT.sort = el => { const k = el.dataset.k; S.sort = { k, d: S.sort.k === k ? -S.sort.d : -1 }; render(); };
ACT.receipt = guard(async el => {
  const r = await api('receipt_get', { kind: el.dataset.kind, id: el.dataset.id });
  if (r.mime === 'application/pdf') { const u = URL.createObjectURL(await (await fetch('data:application/pdf;base64,' + r.data)).blob()); modal(`<h3>Bukti</h3><p><a href="${u}" target="_blank" rel="noopener">Buka PDF</a></p><div class="row end"><button class="btn" data-act="closeDlg">Tutup</button></div>`); }
  else modal(`<img class="rcpt" alt="Bukti transaksi" src="data:${r.mime};base64,${r.data}"><div class="row end" style="margin-top:12px"><button class="btn" data-act="closeDlg">Tutup</button></div>`);
});
ACT.editTx = el => {
  const t = S.rows[el.dataset.id]; if (!t) return;
  modal(`<h3>Edit ${t.kind === 'in' ? 'pemasukan' : 'pengeluaran'}</h3><form class="form" data-form="editTx"><input type="hidden" name="id" value="${t.id}"><input type="hidden" name="kind" value="${t.kind}"><label>Tanggal<input type="date" name="date" value="${t.date}" required></label>${t.kind === 'out' ? `<label>Anggota<select name="member_id">${memberOpts(t.member_id)}</select></label><label>Kategori<select name="category">${catOpts(t.category)}</select></label>` : `<label>Penerima<input name="recipient" value="${esc(t.member)}" required></label>`}<label class="full">${t.kind === 'out' ? 'Deskripsi' : 'Sumber'}<input name="description" value="${esc(t.description)}" required></label>${money('amount', t.amount)}<label class="full">Keterangan<textarea name="note" rows="2">${esc(t.note)}</textarea></label>${fileField('Ganti bukti (opsional)')}<div class="full row end"><button type="button" class="btn" data-act="closeDlg">Batal</button><button class="btn pri" type="submit">Simpan perubahan</button></div></form>`);
};
FORMS.editTx = async f => {
  const v = Object.fromEntries(new FormData(f)), receipt = await toReceipt(f.file.files[0]);
  if (v.kind === 'out') await api('expense_update', { id: v.id, date: v.date, member_id: v.member_id, category: v.category, description: v.description, amount: num(v.amount), note: v.note, receipt });
  else await api('income_save', { id: v.id, date: v.date, source: v.description, recipient: v.recipient, amount: num(v.amount), note: v.note, receipt });
  closeModal(); toast('Perubahan disimpan', 'ok'); render();
};
ACT.delTx = guard(async el => {
  const t = S.rows[el.dataset.id]; if (!await confirmBox(`Hapus ${t.kind === 'in' ? 'pemasukan' : 'pengeluaran'} "${t.description}" sebesar ${rp(t.amount)}? Tindakan ini tercatat di riwayat perubahan.`)) return;
  await api(t.kind === 'in' ? 'income_delete' : 'expense_delete', { id: t.id }); toast('Transaksi dihapus', 'ok'); render();
});

/* ---------- Cek kas ---------- */
const kasStatus = d => d === 0 ? { t: 'Kas Sesuai', c: 'Lunas', m: 'Uang fisik sama dengan uang terdata.' } : d > 0 ? { t: 'Uang fisik lebih banyak', c: 'Sebagian', m: 'Uang fisik lebih banyak ' + rp(d) + ' daripada uang terdata.' } : { t: 'Uang fisik lebih sedikit', c: 'Terlambat', m: 'Uang fisik lebih sedikit ' + rp(-d) + ' daripada uang terdata.' };
function updateKasDiff() {
  const el = $('#kasdiff'), inp = $('[data-kasactual]'); if (!el || !S.kasBal) return;
  if (!inp || inp.value === '') { el.innerHTML = '<span class="mut">Masukkan jumlah uang yang ada untuk melihat selisih.</span>'; return; }
  const d = num(inp.value) - S.kasBal.balance, st = kasStatus(d);
  el.innerHTML = `<div class="kasdiff"><span class="tag ${st.c}">${st.t}</span><b class="${d < 0 ? 'neg' : d > 0 ? 'pos' : ''}">Selisih ${d > 0 ? '+' : ''}${rp(d)}</b><span class="mut">${st.m}</span></div>`;
}
const hhmm = t => ((t || '').match(/\d{2}:\d{2}/) || [''])[0];
function kasBlock(k) {
  if (!k) return '';
  const last = k.last, when = l => fd(l.date) + (hhmm(l.time) ? ' ' + hhmm(l.time) : '');
  if (!k.current) return `<div class="card"><h2>Cek Kas bulan ini</h2>${last ? `<p style="margin:0">Pengecekan terakhir (${when(last)}, oleh ${esc(last.by)}): Uang Terdata ${rp(last.recorded)}, Uang yang Ada ${rp(last.actual)}, selisih <b class="${last.diff < 0 ? 'neg' : last.diff > 0 ? 'pos' : ''}">${last.diff > 0 ? '+' : ''}${rp(last.diff)}</b>.</p>` : '<p class="mut" style="margin:0">Belum ada pengecekan kas pada bulan ini.</p>'}<p class="mut noprint" style="margin:8px 0 0;font-size:.88rem">Uang yang Ada hanya bisa diubah untuk bulan berjalan. <a href="#/cekkas">Buka Cek Kas</a></p></div>`;
  const has = k.selisih !== null && k.selisih !== undefined, st = has ? kasStatus(k.selisih) : null, cls = !has ? '' : k.selisih === 0 ? 'in' : k.selisih > 0 ? 'warn' : 'out';
  return `<div class="card kasblock"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Cek Kas: Uang Terdata vs Uang yang Ada</h2><a class="link noprint" href="#/cekkas">Riwayat pengecekan</a></div><div class="eq" style="margin:12px 0 0">${stat('Uang Terdata', rp(k.terdata), '', `<small>dihitung dari transaksi, per ${fd(k.date)}</small>`)}${stat('Uang yang Ada (saldo asli)', has ? rp(k.actual) : '—', '', `<small>${has ? 'dicek ' + when(last) + ' oleh ' + esc(last.by) : 'belum pernah dicek'} · <button class="link noprint" data-act="kasEdit">${has ? 'Ubah' : 'Isi sekarang'}</button></small>`)}${stat('Selisih', has ? (k.selisih > 0 ? '+' : '') + rp(k.selisih) : '—', cls, st ? `<small>${st.t}</small>` : '<small>isi Uang yang Ada</small>')}</div>${k.new_since ? `<ul class="warnlist"><li>Ada ${k.new_since} transaksi baru sejak pengecekan terakhir. Perbarui Uang yang Ada agar selisih akurat.</li></ul>` : ''}</div>`;
}
function kasRows(k, f) {
  if (!k) return [];
  const w = l => fd(l.date) + (hhmm(l.time) ? ' ' + hhmm(l.time) : '') + ' oleh ' + l.by;
  if (!k.current) return k.last ? [['Pengecekan terakhir bulan ini', w(k.last)], ['Uang Terdata saat dicek', f(k.last.recorded)], ['Uang yang Ada (saldo asli)', f(k.last.actual)], ['Selisih', f(k.last.diff)]] : [['Pengecekan kas bulan ini', 'belum ada']];
  return k.last ? [['Uang Terdata (per ' + fd(k.date) + ')', f(k.terdata)], ['Uang yang Ada (saldo asli)', f(k.actual)], ['Selisih', f(k.selisih)], ['Pengecekan terakhir', w(k.last)]] : [['Uang Terdata (per ' + fd(k.date) + ')', f(k.terdata)], ['Uang yang Ada (saldo asli)', 'belum dicek']];
}
ACT.kasEdit = guard(async () => {
  const bal = await api('kas_balance'); S.kasBal = bal;
  modal(`<h3>Perbarui Uang yang Ada</h3><p class="mut" style="margin-top:0">Uang Terdata per ${fd(bal.date)}: <b>${rp(bal.balance)}</b> (dihitung dari transaksi).</p><form class="form" data-form="kasmodal"><label class="full">Uang fisik yang sedang dipegang bendahara (Rp)<input name="actual" data-money data-kasactual inputmode="numeric" autocomplete="off" required placeholder="mis. 2.350.000" value="${bal.last ? nf.format(bal.last.actual) : ''}"></label><label class="full">Catatan (opsional)<input name="note" maxlength="300"></label><div class="full" id="kasdiff" aria-live="polite"></div><div class="full row end"><button type="button" class="btn" data-act="closeDlg">Batal</button><button class="btn pri" type="submit">Simpan Pengecekan</button></div></form>`);
  updateKasDiff();
});
ACT.kasHistEdit = el => {
  const r = S.rows[el.dataset.id]; if (!r) return;
  modal(`<h3>Koreksi pengecekan kas</h3><p class="mut" style="margin-top:0">${fd(r.date)} ${hhmm(r.time)} · Uang Terdata saat dicek ${rp(r.recorded)}. Selisih dihitung ulang dari angka itu.</p><form class="form" data-form="kashist"><input type="hidden" name="id" value="${r.id}"><label class="full">Uang yang Ada (Rp)<input name="actual" data-money inputmode="numeric" required value="${nf.format(r.actual)}"></label><label class="full">Catatan<input name="note" maxlength="300" value="${esc(r.note)}"></label><div class="full row end"><button type="button" class="btn" data-act="closeDlg">Batal</button><button class="btn pri" type="submit">Simpan koreksi</button></div></form>`);
};
FORMS.kashist = async f => { const v = Object.fromEntries(new FormData(f)); await api('kas_update', { id: v.id, actual: num(v.actual), note: v.note }); closeModal(); toast('Pengecekan dikoreksi', 'ok'); render(); };
FORMS.kasmodal = f => FORMS.kas(f);
PAGES.cekkas = async () => {
  const [bal, rows] = await Promise.all([api('kas_balance'), api('kas_list')]); S.kasBal = bal; S.rows = Object.fromEntries(rows.map(r => [r.id, r]));
  view(head('Cek Kas', '<button class="btn" data-act="kasReload">↻ Muat ulang saldo</button>') +
    `<div class="card"><h2>1. Uang Terdata <span class="mut" style="font-weight:500">per ${fd(bal.date)}</span></h2><div class="eq">${stat('Saldo awal ' + BULAN[+bal.month.slice(5) - 1], rp(bal.opening), '', `<small>${bal.opening_manual ? 'diisi manual' : 'otomatis dari bulan lalu'}</small>`)}<i>+</i>${stat('Pemasukan', rp(bal.income), 'in')}<i>−</i>${stat('Pengeluaran', rp(bal.expense), 'out')}<i>=</i>${stat('Uang Terdata', rp(bal.balance), 'total')}</div><p class="mut" style="margin:0">Dihitung langsung dari transaksi di Google Sheets (pemasukan, pengeluaran, dan pembayaran iuran). Transaksi yang dihapus tidak ikut dihitung.</p>${bal.last ? `<p style="margin:10px 0 0">Uang yang Ada terakhir: <b>${rp(bal.last.actual)}</b> (dicek ${fd(bal.last.date)} ${hhmm(bal.last.time)} oleh ${esc(bal.last.by)}). Selisih saat ini: <b class="${bal.selisih < 0 ? 'neg' : bal.selisih > 0 ? 'pos' : ''}">${bal.selisih > 0 ? '+' : ''}${rp(bal.selisih)}</b> (${kasStatus(bal.selisih).t}).${bal.new_since ? ' ⚠ ' + bal.new_since + ' transaksi baru sejak pengecekan itu.' : ''}</p>` : ''}</div>` +
    `<div class="card"><h2>2. Uang yang Ada</h2><form class="form" data-form="kas"><label>Uang fisik yang sedang dipegang bendahara (Rp)<input name="actual" data-money data-kasactual inputmode="numeric" autocomplete="off" placeholder="mis. 2.350.000" required></label><label>Catatan (opsional)<input name="note" maxlength="300"></label><div class="full" id="kasdiff" aria-live="polite"></div><div class="full"><button class="btn pri" type="submit">Simpan Pengecekan</button></div></form></div>` +
    `<div class="card"><h2>Riwayat pengecekan</h2>${table([{ h: 'Tanggal & waktu', f: r => fd(r.date) + ((r.time || '').match(/\d{2}:\d{2}/) ? ' ' + r.time.match(/\d{2}:\d{2}/)[0] : '') }, { h: 'Uang terdata', n: 1, f: r => rp(r.recorded) }, { h: 'Uang yang ada', n: 1, f: r => rp(r.actual) }, { h: 'Selisih', n: 1, f: r => `<span class="${r.diff < 0 ? 'neg' : r.diff > 0 ? 'pos' : ''}">${r.diff > 0 ? '+' : ''}${rp(r.diff)}</span>` }, { h: 'Status', f: r => { const k = kasStatus(r.diff); return `<span class="tag ${k.c}">${k.t}</span>`; } }, { h: 'Dicek oleh', f: r => esc(r.by) }, { h: 'Catatan', f: r => esc(r.note) }, { h: '', f: r => `<div class="row noprint"><button class="btn sm" data-act="kasHistEdit" data-id="${r.id}">Edit</button><button class="btn sm danger" data-act="kasDel" data-id="${r.id}">Hapus</button></div>` }], rows)}</div>`);
  updateKasDiff();
};
FORMS.kas = async f => {
  const v = Object.fromEntries(new FormData(f)), actual = num(v.actual), b = S.kasBal, d = actual - b.balance, st = kasStatus(d);
  if (!await confirmBox(`Simpan pengecekan kas ini?\n\nUang Terdata: ${rp(b.balance)}\nUang yang Ada: ${rp(actual)}\nSelisih: ${d > 0 ? '+' : ''}${rp(d)} (${st.t})`, 'Ya, simpan')) return;
  try { const r = await api('kas_add', { actual, note: v.note, expected: b.balance }); toast('Pengecekan tersimpan: ' + kasStatus(r.diff).t, r.diff === 0 ? 'ok' : ''); render(); }
  catch (e) { if (/berubah/.test(e.message)) render(); throw e; }
};
ACT.kasReload = () => render();
ACT.kasDel = guard(async el => { if (await confirmBox('Hapus catatan cek kas ini?')) { await api('kas_delete', { id: el.dataset.id }); render(); } });

/* ---------- Iuran ---------- */
PAGES['iuran-daftar'] = async () => {
  const ds = await api('dues_list'); S.rows = Object.fromEntries(ds.map(d => [d.id, d]));
  view(head('Daftar & Pengaturan Iuran', '<button class="btn pri" data-act="duesForm">Tambah iuran</button>') + `<div class="card">${table([{ h: 'Nama iuran', f: r => esc(r.name) }, { h: 'Jenis', f: r => esc(r.type) }, { h: 'Periode', f: r => r.period_type === 'bulanan' ? 'Bulanan' : 'Sekali (manual)' }, { h: 'Jatuh tempo', f: r => 'tgl ' + r.due_day }, { h: 'Mulai', f: r => r.start_period }, { h: 'Anggota', f: r => { const a = Object.keys(r.assignments); return `${a.length} orang · ${rp(a.reduce((t, k) => t + r.assignments[k], 0))}/periode`; } }, { h: 'Status', f: r => r.active ? tag('Lunas').replace('Lunas', 'Aktif') : '<span class="mut">Nonaktif</span>' }, { h: '', f: r => `<button class="btn sm" data-act="duesForm" data-id="${r.id}">Edit</button>` }], ds)}</div>`);
};
ACT.duesForm = el => {
  const d = S.rows[el.dataset.id] || { name: '', type: '', period_type: 'bulanan', due_day: 10, start_period: per(ST.f), active: true, assignments: {} };
  const [sy, sm] = d.start_period.split('-').map(Number), yrs = []; for (let y = Y0 + 1; y >= Y0 - 4; y--) yrs.push([y, y]);
  modal(`<h3>${d.id ? 'Edit' : 'Tambah'} iuran</h3><form class="form" data-form="dues"><input type="hidden" name="id" value="${d.id || ''}"><label class="full">Nama iuran<input name="name" value="${esc(d.name)}" required></label><label>Jenis iuran<input name="type" value="${esc(d.type)}" placeholder="mis. Wajib"></label><label>Periode<select name="period_type">${opts([['bulanan', 'Bulanan (tagihan otomatis)'], ['sekali', 'Sekali / manual']], d.period_type)}</select></label><label>Jatuh tempo (tanggal)<input type="number" name="due_day" min="1" max="31" value="${d.due_day}" required></label><label>Mulai periode<span class="row"><select name="sm">${opts(BULAN.map((b, i) => [i + 1, b]), sm)}</select><select name="sy">${opts(yrs, sy)}</select></span></label><div class="full"><b>Anggota yang wajib membayar & nominalnya</b><div class="row" style="margin:8px 0"><input id="fillv" data-money inputmode="numeric" placeholder="Nominal sama untuk semua" style="max-width:240px"><button type="button" class="btn sm" data-act="fillAll">Isi semua yang dicentang</button></div><div style="display:grid;gap:6px;max-height:260px;overflow:auto">${S.members.filter(m => m.active).map(m => `<div class="row"><label class="row" style="flex:1;font-weight:500"><input type="checkbox" style="width:auto;min-height:0" data-asg="${m.id}" ${d.assignments[m.id] ? 'checked' : ''}> ${esc(m.name)}</label><input data-money data-amt="${m.id}" inputmode="numeric" style="max-width:150px" placeholder="Rp" value="${d.assignments[m.id] ? nf.format(d.assignments[m.id]) : ''}"></div>`).join('')}</div></div><label class="row full" style="font-weight:500"><input type="checkbox" name="active" style="width:auto;min-height:0" ${d.active ? 'checked' : ''}> Iuran aktif</label><div class="full row end"><button type="button" class="btn" data-act="closeDlg">Batal</button><button class="btn pri" type="submit">Simpan</button></div></form>`);
};
ACT.fillAll = () => { const v = $('#fillv').value; document.querySelectorAll('[data-asg]:checked').forEach(c => { document.querySelector(`[data-amt="${c.dataset.asg}"]`).value = v; }); };
FORMS.dues = async f => {
  const v = Object.fromEntries(new FormData(f)), asg = {};
  f.querySelectorAll('[data-asg]:checked').forEach(c => { asg[c.dataset.asg] = num(f.querySelector(`[data-amt="${c.dataset.asg}"]`).value); });
  await api('dues_save', { id: v.id || undefined, name: v.name, type: v.type, period_type: v.period_type, due_day: Number(v.due_day), start_period: v.sy + '-' + pad(v.sm), active: !!v.active, assignments: asg });
  closeModal(); toast('Iuran disimpan', 'ok'); render();
};
PAGES['iuran-status'] = async () => {
  const st = ST.sf, ds = await api('dues_list'), bills = await api('bills_list', { period: per(st), dues_id: st.dues });
  S.rows = Object.fromEntries(bills.map(b => [b.id, b]));
  const tot = bills.reduce((t, b) => t + b.amount_due, 0), got = bills.reduce((t, b) => t + b.paid, 0), c = s => bills.filter(b => b.status === s).length;
  const sekali = ds.filter(d => d.active && d.period_type === 'sekali' && !bills.some(b => b.dues_id === d.id));
  view(head('Status Pembayaran Iuran', `<span class="mut">${BULAN[st.m - 1]} ${st.y}</span>`) + fbar('sf', { dues: ds }) +
    `<div class="eq">${stat('Total tagihan', rp(tot))}${stat('Terkumpul', rp(got), 'in')}${stat('Tunggakan', rp(tot - got), 'warn')}<div class="stat"><span>Jumlah anggota</span><div class="chips"><span class="tag Lunas">${c('Lunas')} lunas</span><span class="tag Sebagian">${c('Dibayar Sebagian')} sebagian</span><span class="tag Belum">${c('Belum Bayar')} belum bayar</span><span class="tag Terlambat">${c('Terlambat')} terlambat</span></div></div></div>` +
    (sekali.length ? `<div class="card noprint">Iuran sekali yang belum ditagihkan di periode ini: ${sekali.map(d => `<button class="btn sm" data-act="genBills" data-id="${d.id}">Buat tagihan ${esc(d.name)}</button>`).join(' ')}</div>` : '') +
    `<div class="card">${table([{ h: 'Nama anggota', f: r => esc(r.member_name) }, { h: 'Iuran', f: r => esc(r.dues_name) }, { h: 'Tagihan', n: 1, f: r => rp(r.amount_due) }, { h: 'Dibayar', n: 1, f: r => rp(r.paid) }, { h: 'Sisa', n: 1, f: r => rp(r.remaining) }, { h: 'Jatuh tempo', f: r => fd(r.due_date) }, { h: 'Status', f: r => tag(r.status) }, { h: '', f: r => `<div class="row noprint">${r.remaining ? `<button class="btn sm" data-act="payForm" data-id="${r.id}">Bayar</button><button class="btn sm pri" data-act="settle" data-id="${r.id}">Lunaskan</button>` : ''}<button class="btn sm" data-act="billEdit" data-id="${r.id}">Ubah tagihan</button></div>` }], bills)}</div>`);
};
ACT.genBills = guard(async el => { await api('bills_generate', { period: per(ST.sf), dues_id: el.dataset.id }); toast('Tagihan dibuat', 'ok'); render(); });
ACT.payForm = el => {
  const b = S.rows[el.dataset.id];
  modal(`<h3>Catat pembayaran</h3><p class="mut" style="margin-top:0">${esc(b.member_name)} · ${esc(b.dues_name)} · sisa ${rp(b.remaining)}</p><form class="form" data-form="pay"><input type="hidden" name="bill_id" value="${b.id}">${money('amount', b.remaining, 'Nominal dibayar (Rp)')}<label>Tanggal bayar<input type="date" name="date" value="${TODAY}" required></label><label class="full">Catatan<input name="note" maxlength="300"></label><div class="full row end"><button type="button" class="btn" data-act="closeDlg">Batal</button><button class="btn pri" type="submit">Konfirmasi pembayaran</button></div></form>`);
};
FORMS.pay = async f => { const v = Object.fromEntries(new FormData(f)); await api('payment_add', { bill_id: v.bill_id, amount: num(v.amount), date: v.date, note: v.note }); closeModal(); toast('Pembayaran dicatat & masuk ke pemasukan', 'ok'); render(); };
ACT.settle = guard(async el => {
  const b = S.rows[el.dataset.id]; if (!await confirmBox(`Tandai ${b.member_name} lunas dengan membayar sisa ${rp(b.remaining)} hari ini?`, 'Ya, lunaskan')) return;
  await api('payment_add', { bill_id: b.id, amount: b.remaining, date: TODAY }); toast('Iuran lunas', 'ok'); render();
});
ACT.billEdit = el => { const b = S.rows[el.dataset.id]; modal(`<h3>Ubah tagihan</h3><p class="mut" style="margin-top:0">${esc(b.member_name)} · ${esc(b.dues_name)} · ${b.period}</p><form class="form" data-form="bill"><input type="hidden" name="id" value="${b.id}">${money('amount_due', b.amount_due, 'Nominal tagihan (Rp)')}<div class="full row end"><button type="button" class="btn" data-act="closeDlg">Batal</button><button class="btn pri" type="submit">Simpan</button></div></form>`); };
FORMS.bill = async f => { const v = Object.fromEntries(new FormData(f)); await api('bill_update', { id: v.id, amount_due: num(v.amount_due) }); closeModal(); toast('Tagihan diubah', 'ok'); render(); };
PAGES['iuran-riwayat'] = async () => {
  const st = ST.pf, ds = await api('dues_list'), p = { dues_id: st.dues }; if (st.y && st.m) p.month = per(st); else if (st.y) p.year = st.y;
  const rows = await api('payments_list', p); S.rows = Object.fromEntries(rows.map(r => [r.id, r]));
  view(head('Riwayat Pembayaran Iuran') + fbar('pf', { all: true, dues: ds }) + `<div class="card">${table([{ h: 'Tanggal bayar', f: r => fd(r.date) }, { h: 'Anggota', f: r => esc(r.member_name) }, { h: 'Iuran', f: r => esc(r.dues_name) }, { h: 'Periode', f: r => r.period }, { h: 'Dibayar', n: 1, f: r => rp(r.amount) }, { h: 'Catatan', f: r => esc(r.note) }, { h: '', f: r => `<button class="btn sm danger noprint" data-act="payDel" data-id="${r.id}">Hapus</button>` }], rows, `<tfoot><tr><td colspan="4">Total</td><td class="n">${rp(rows.reduce((t, r) => t + r.amount, 0))}</td><td colspan="2"></td></tr></tfoot>`)}</div>`);
};
ACT.payDel = guard(async el => { const r = S.rows[el.dataset.id]; if (!await confirmBox(`Hapus pembayaran ${rp(r.amount)} dari ${r.member_name}? Pemasukan terkait ikut terhapus.`)) return; await api('payment_delete', { id: r.id }); toast('Pembayaran dihapus', 'ok'); render(); });

/* ---------- Laporan & ekspor ---------- */
PAGES['lap-bulanan'] = async () => {
  const f = ST.f, [s, tx, bills] = await Promise.all([api('summary', { month: per(f) }), api('tx_list', { month: per(f) }), api('bills_list', { period: per(f) })]);
  tx.sort((a, b) => a.date < b.date ? -1 : 1); S.rep = { kind: 'm', s, tx, bills, name: `Laporan_${per(f)}`, title: `Laporan Keuangan ${BULAN[f.m - 1]} ${f.y}` };
  view(head(S.rep.title, exportBar('rep')) + fbar('f') + `<div class="eq">${stat('Saldo awal', rp(s.opening), '', `<small>${s.opening_manual ? 'diisi manual' : 'otomatis'} · <button class="link noprint" data-act="setOpening">Ubah</button></small>`)}<i>+</i>${stat('Pemasukan', rp(s.income), 'in')}<i>−</i>${stat('Pengeluaran', rp(s.expense), 'out')}<i>=</i>${stat('Saldo akhir', rp(s.closing), 'total')}</div><div class="eq">${stat('Iuran terkumpul', rp(s.dues.collected), 'in')}${stat('Iuran belum dibayar', rp(s.dues.unpaid), 'warn')}</div>${kasBlock(s.kas)}
  <div class="grid2"><div class="card"><h2>Rincian pengeluaran per kategori</h2>${table([{ h: 'Kategori', f: r => esc(r.name) }, { h: 'Total', n: 1, f: r => rp(r.total) }, { h: 'Budget', n: 1, f: r => r.budget ? rp(r.budget) : '-' }], s.by_category)}</div><div class="card"><h2>Status iuran</h2>${table([{ h: 'Anggota', f: r => esc(r.member_name) }, { h: 'Dibayar', n: 1, f: r => rp(r.paid) + ' / ' + rp(r.amount_due) }, { h: 'Status', f: r => tag(r.status) }], bills)}</div></div>
  <div class="card" style="margin-top:16px"><h2>Daftar transaksi lengkap</h2>${table([{ h: 'Tanggal', f: r => fd(r.date) }, { h: 'Nama', f: r => esc(r.member) }, { h: 'Jenis', f: r => r.kind === 'in' ? 'Pemasukan' : 'Pengeluaran' }, { h: 'Kategori', f: r => esc(r.category) }, { h: 'Deskripsi', f: r => esc(r.description) }, { h: 'Nominal', n: 1, f: amt }, { h: 'Keterangan', f: r => esc(r.note) }], tx)}</div>`);
};
PAGES['lap-tahunan'] = async () => {
  const st = ST.ly, r = await api('report_year', { year: st.y }); S.rep = { kind: 'y', r, name: `Laporan_Tahunan_${st.y}`, title: `Laporan Keuangan Tahun ${st.y}` };
  view(head(S.rep.title, exportBar('rep')) + fbar('ly', { m: false }) + `<div class="eq">${stat('Total pemasukan', rp(r.total_income), 'in')}${stat('Total pengeluaran', rp(r.total_expense), 'out')}${stat('Kategori terbesar', r.by_category[0] ? esc(r.by_category[0].name) : '-', '', r.by_category[0] ? `<small>${rp(r.by_category[0].total)}</small>` : '')}</div><div class="card"><h2>Rekap Januari–Desember</h2>${table([{ h: 'Bulan', f: x => BULAN[+x.month.slice(5) - 1] }, { h: 'Pemasukan', n: 1, f: x => rp(x.income) }, { h: 'Pengeluaran', n: 1, f: x => rp(x.expense) }, { h: 'Saldo akhir', n: 1, f: x => rp(x.closing) }], r.monthly)}</div><div class="grid2"><div class="card"><h2>Pengeluaran per bulan</h2><div class="ch"><canvas id="c1"></canvas></div></div><div class="card"><h2>Pemasukan per bulan</h2><div class="ch"><canvas id="c2"></canvas></div></div></div><div class="card" style="margin-top:16px"><h2>Perbandingan saldo bulanan</h2><div class="ch"><canvas id="c3"></canvas></div></div>`);
  const L = BULAN.map(b => b.slice(0, 3)), tick = { y: { ticks: { callback: v => nf.format(v) } } };
  chart('#c1', { type: 'bar', data: { labels: L, datasets: [{ data: r.monthly.map(m => m.expense), backgroundColor: '#c23b2b' }] }, options: { scales: tick, plugins: { legend: { display: false } } } });
  chart('#c2', { type: 'bar', data: { labels: L, datasets: [{ data: r.monthly.map(m => m.income), backgroundColor: '#1f8a5b' }] }, options: { scales: tick, plugins: { legend: { display: false } } } });
  chart('#c3', { type: 'line', data: { labels: L, datasets: [{ label: 'Saldo akhir', data: r.monthly.map(m => m.closing), borderColor: '#14513f', tension: .25 }] }, options: { scales: tick } });
};
ACT.print = () => window.print();
ACT.exp = guard(el => {
  const r = S.rep, t = el.dataset.t; if (!r) return;
  const blocks = raw => r.kind === 'm' ? repBlocks(r, raw) : yearBlocks(r.r, raw);
  if (t === 'pdf') return pdf(r.title, blocks(false));
  if (t === 'xlsx') { const o = {}; blocks(true).forEach(b => o[b.h] = [b.head].concat(b.body)); return xlsx(r.name, o); }
  csv(r.name, blocks(true).flatMap(b => [[b.h], b.head].concat(b.body, [[]])));
});
PAGES.ekspor = async () => {
  view(head('Ekspor Data') + fbar('ex', { m: false, all: true }) + `<div class="card"><p class="mut" style="margin-top:0">Unduh seluruh data mentah (pengeluaran, pemasukan, tagihan & pembayaran iuran) untuk arsip.</p><div class="row"><button class="btn pri" data-act="exportAll" data-t="xlsx">Excel (semua tabel)</button><button class="btn" data-act="exportAll" data-t="csv">CSV (4 file)</button></div></div><div class="card"><h2>Cadangan</h2><p class="mut" style="margin:0">Cadangan otomatis harian disalin ke folder Google Drive "Backup Keuangan RT ACH" (aktifkan lewat <code>pasangBackupOtomatis</code>, lihat README). Unduh Excel di sini secara berkala sebagai arsip tambahan.</p></div>`);
};
ACT.exportAll = guard(async el => {
  const d = await api('export_all', { year: ST.ex.y || '' }), n = 'Data_Keuangan_' + (ST.ex.y || 'semua');
  if (el.dataset.t === 'xlsx') xlsx(n, Object.fromEntries(Object.entries(d).map(([k, v]) => [k, objRows(v)])));
  else Object.entries(d).forEach(([k, v]) => csv(n + '_' + k, objRows(v)));
});

/* ---------- Scan Struk / Invoice ---------- */
const SC = { file: null, receipt: null, url: '', pdf: false, busy: false, items: [], dup: false, queue: [] };
const okType = f => /^(image\/(jpeg|png)|application\/pdf)$/.test(f.type) || /\.(jpe?g|png|pdf)$/i.test(f.name || '');
const fsize = n => n > 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
function resetScan(keep) { const q = keep ? SC.queue : []; if (SC.url) URL.revokeObjectURL(SC.url); Object.assign(SC, { file: null, receipt: null, url: '', pdf: false, busy: false, items: [], dup: false, queue: q }); }
PAGES.scan = async () => {
  resetScan(); const adm = S.me.role === 'admin';
  view(head('Scan Struk / Invoice') +
    (S.ai ? '' : `<div class="card notice"><b>Pembacaan otomatis belum diaktifkan.</b> ${adm ? 'Lihat cara mengaktifkannya di <a href="#/akun">Pengaturan Akun → Pembacaan Struk Otomatis</a>.' : 'Minta admin mengaktifkannya di Pengaturan Akun.'} Sementara itu Anda bisa <a href="#/pengeluaran">mengisi pengeluaran secara manual</a>.</div>`) +
    `<div class="card"><h2>1. Upload struk / invoice</h2><div class="row"><label class="btn pri">⬆️ Upload Struk / Invoice<input type="file" accept="image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf" multiple data-scanpage hidden></label><label class="btn">📷 Ambil foto dengan kamera<input type="file" accept="image/*" capture="environment" data-scanpage hidden></label></div><p class="mut" style="margin:10px 0 0;font-size:.88rem">Format: JPG, JPEG, PNG, atau PDF (PDF maks. 2 MB). Bisa memilih beberapa foto sekaligus; dibaca satu per satu setelah Anda menyimpan yang sebelumnya. Bukti transfer juga bisa dibaca.</p><div id="scanprev"></div></div><div id="scanout"></div>`);
};
async function startFile(file, auto) {
  resetScan(true); SC.file = file; SC.pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  SC.url = URL.createObjectURL(file); $('#scanout').innerHTML = '';
  $('#scanprev').innerHTML = '<p class="mut">⏳ Menyiapkan dokumen…</p>';
  try { SC.receipt = await toReceipt(file); }
  catch (e) { toast((file.name ? file.name + ': ' : '') + e.message, 'err'); SC.file = null; $('#scanprev').innerHTML = ''; if (SC.queue.length) return nextScan(); return; }
  $('#scanprev').innerHTML = `<div class="scanprev">${SC.pdf ? `<object data="${SC.url}" type="application/pdf" class="pdfprev"><a href="${SC.url}" target="_blank" rel="noopener">📄 Buka PDF untuk melihat isinya</a></object>` : `<img src="${SC.url}" alt="Pratinjau dokumen">`}<div class="mut" style="margin:6px 0">${esc(file.name || 'foto')} · ${fsize(file.size)}</div>${SC.queue.length ? `<p class="mut" id="scanq" style="margin:0 0 8px">Antrean: ${SC.queue.length} file lagi menunggu. <button class="link" data-act="scanSkip">Lewati file ini</button></p>` : ''}<div class="row"><button class="btn pri" data-act="scanRead" id="scanbtn" ${S.ai ? '' : 'disabled'}>🔍 Baca Struk Otomatis</button>${S.ai ? '' : '<button class="btn" data-act="scanManual">Isi manual (dokumen dilampirkan)</button>'}<button class="btn" data-act="scanReset">Ganti file</button></div><p class="mut" id="scanst" aria-live="polite" style="margin:8px 0 0"></p></div>`;
  if (auto && S.ai) ACT.scanRead();
}
const nextScan = () => startFile(SC.queue.shift(), true);
const fileChosen = guard(async el => {
  const all = [...el.files]; el.value = ''; if (!all.length) return;
  const ok = all.filter(okType), skipped = all.length - ok.length;
  if (!ok.length) throw new Error('Format file tidak didukung. Gunakan JPG, JPEG, PNG, atau PDF.');
  if (skipped) toast(skipped + ' file dilewati (format tidak didukung)', 'err');
  SC.queue = ok.slice(1); await startFile(ok[0], false);
});
ACT.scanSkip = guard(() => SC.queue.length ? nextScan() : render());
ACT.scanRead = async () => {
  if (SC.busy || !SC.receipt) return; SC.busy = true;
  const btn = $('#scanbtn'), st = $('#scanst'); btn.disabled = true; $('#scanout').innerHTML = '';
  st.innerHTML = '<span class="spin"></span> Mengirim ke server dan membaca tulisan di dokumen… (sekitar 5–20 detik)';
  try { const r = await api('receipt_scan', { receipt: SC.receipt }); st.textContent = '✔ Selesai dibaca. Periksa hasilnya di bawah.'; showResult(r); }
  catch (e) { st.textContent = '⚠ ' + e.message; toast(e.message, 'err'); btn.disabled = false; }
  finally { SC.busy = false; }
};
ACT.scanManual = () => showResult({ type: 'unknown', warnings: [], items: [] });
ACT.scanReset = () => render();
const lab = (t, ok) => `${t} ${ok ? '<span class="auto">✓ otomatis</span>' : '<span class="chk">⚠ periksa</span>'}`;
function showResult(r) {
  const adm = S.me.role === 'admin', type = r.type === 'in' && adm ? 'in' : 'out', warn = (r.warnings || []).slice();
  SC.items = r.items || []; SC.dup = !!r.duplicate;
  if (r.type === 'in' && !adm) warn.push('Bukti ini sepertinya uang MASUK. Hanya admin yang dapat mencatat pemasukan.');
  const conf = r.confidence ? `<span class="tag ${{ tinggi: 'Lunas', sedang: 'Sebagian', rendah: 'Terlambat' }[r.confidence]}">Keyakinan ${esc(r.confidence)}</span>` : '';
  const items = SC.items.length ? `<div class="full"><b>Rincian barang terbaca (${SC.items.length})</b>${table([{ h: 'Barang', f: x => esc(x.name) }, { h: 'Jml', n: 1, f: x => x.qty }, { h: 'Harga', n: 1, f: x => x.price ? rp(x.price) : '-' }], SC.items)}<label class="row" style="font-weight:500;margin-top:8px"><input type="checkbox" name="with_items" style="width:auto;min-height:0"> Tambahkan rincian barang ke Keterangan</label></div>` : '';
  const f = (name, ok) => ok ? '' : ' needs';
  $('#scanout').innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">2. Periksa hasil bacaan</h2>${conf}</div>${r.merchant ? `<p class="mut" style="margin:6px 0 0">Toko / pihak terbaca: <b>${esc(r.merchant)}</b></p>` : ''}${warn.length ? `<ul class="warnlist">${warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}<form class="form" data-form="scansave" style="margin-top:14px">${adm ? `<label class="full${f('t', r.type !== 'unknown')}">${lab('Jenis transaksi', r.type !== 'unknown')}<select name="type" data-scantype>${opts([['out', 'Pengeluaran'], ['in', 'Pemasukan']], type)}</select></label>` : '<input type="hidden" name="type" value="out">'}<label class="${f('d', !!r.date)}">${lab('Tanggal', !!r.date)}<input type="date" name="date" value="${esc(r.date || '')}" required></label><label class="${f('a', !!r.amount)}">${lab('Nominal (Rp)', !!r.amount)}<input name="amount" data-money inputmode="numeric" autocomplete="off" required value="${r.amount ? nf.format(r.amount) : ''}"></label><label class="out-only${f('m', !!r.member_id)}">${lab('Digunakan oleh', !!r.member_id)}<select name="member_id">${memberOpts(r.member_id || S.me.id)}</select></label><label class="out-only${f('c', !!r.category)}">${lab('Kategori', !!r.category)}<select name="category" required><option value="">Pilih kategori…</option>${catOpts(r.category)}</select></label><label class="full${f('s', !!r.description)}">${lab('Deskripsi', !!r.description)}<input name="description" maxlength="200" required value="${esc(r.description || '')}"></label><label class="full">Keterangan<textarea name="note" rows="2" maxlength="500">${esc([r.note, r.method && 'Metode: ' + r.method, r.time && 'Jam ' + r.time].filter(Boolean).join(' · '))}</textarea></label>${items}<div class="full row end"><button type="button" class="btn" data-act="scanReset">Batal</button><button class="btn pri" type="submit">Simpan transaksi</button></div></form></div>`;
  toggleScanType(); const sc = $('#scanout'); if (sc && sc.scrollIntoView) sc.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function toggleScanType() {
  const f = $('[data-form="scansave"]'); if (!f || !f.elements) return;
  const inc = f.elements.type.value === 'in';
  f.querySelectorAll('.out-only').forEach(l => { l.style.display = inc ? 'none' : ''; }); f.elements.category.required = !inc;
}
FORMS.scansave = async f => {
  const v = Object.fromEntries(new FormData(f)), amount = num(v.amount);
  if (SC.dup && !await confirmBox('Nomor referensi bukti ini sudah pernah dicatat. Tetap simpan sebagai transaksi baru?', 'Ya, tetap simpan')) return;
  let note = String(v.note || '').trim();
  if (v.with_items && SC.items.length) note = (note ? note + '\n' : '') + 'Rincian: ' + SC.items.map(x => x.name + (x.qty > 1 ? ' x' + x.qty : '') + (x.price ? ' ' + nf.format(x.price) : '')).join('; ');
  note = note.slice(0, 500);
  if (v.type === 'in') await api('income_save', { date: v.date, source: v.description, amount, recipient: S.me.name, note, receipt: SC.receipt });
  else await api('expense_add', { member_id: v.member_id, date: v.date, category: v.category, description: v.description, amount, note, receipt: SC.receipt });
  toast(v.type === 'in' ? 'Pemasukan berhasil dicatat' : 'Pengeluaran berhasil dicatat', 'ok'); if (SC.queue.length) return nextScan(); render();
};

/* ---------- Pengaturan ---------- */
PAGES.anggota = async () => {
  const b = await api('bootstrap'); S.members = b.members;
  view(head('Data Anggota', '<button class="btn pri" data-act="memForm">Tambah anggota</button>') + `<div class="card"><p class="mut" style="margin-top:0">Anggota baru bisa masuk setelah admin mengisi PIN-nya (4–8 angka). Admin memakai password minimal 8 karakter.</p>${table([{ h: 'Nama', f: r => esc(r.name) }, { h: 'Peran', f: r => r.role === 'admin' ? 'Admin' : 'Anggota' }, { h: 'Status', f: r => r.active ? 'Aktif' : '<span class="mut">Nonaktif</span>' }, { h: 'PIN', f: r => r.has_pin ? 'Sudah diisi' : '<span class="neg">Belum</span>' }, { h: '', f: r => `<button class="btn sm" data-act="memForm" data-id="${r.id}">Edit / atur PIN</button>` }], S.members)}</div>`);
};
ACT.memForm = el => {
  const m = S.members.find(x => x.id === el.dataset.id) || { name: '', role: 'member', active: true };
  modal(`<h3>${m.id ? 'Edit' : 'Tambah'} anggota</h3><form class="form" data-form="member"><input type="hidden" name="id" value="${m.id || ''}"><label>Nama<input name="name" value="${esc(m.name)}" required maxlength="60"></label><label>Peran<select name="role">${opts([['member', 'Anggota'], ['admin', 'Admin']], m.role)}</select></label><label class="full">${m.id ? 'PIN / password baru (kosongkan jika tidak diganti)' : 'PIN / password'}<input name="secret" type="password" autocomplete="new-password"></label><label class="row full" style="font-weight:500"><input type="checkbox" name="active" style="width:auto;min-height:0" ${m.active ? 'checked' : ''}> Aktif</label><div class="full row end"><button type="button" class="btn" data-act="closeDlg">Batal</button><button class="btn pri" type="submit">Simpan</button></div></form>`);
};
FORMS.member = async f => { const v = Object.fromEntries(new FormData(f)); await api('member_save', { id: v.id || undefined, name: v.name, role: v.role, active: !!v.active, secret: v.secret }); closeModal(); toast('Anggota disimpan', 'ok'); render(); };
PAGES.kategori = async () => {
  const b = await api('bootstrap'); S.cats = b.categories;
  view(head('Kategori Pengeluaran', '<button class="btn pri" data-act="catForm">Tambah kategori</button>') + `<div class="card">${table([{ h: 'Kategori', f: r => esc(r.name) }, { h: 'Budget bulanan', n: 1, f: r => r.budget ? rp(r.budget) : '-' }, { h: 'Status', f: r => r.active ? 'Aktif' : '<span class="mut">Nonaktif</span>' }, { h: '', f: r => `<button class="btn sm" data-act="catForm" data-id="${r.id}">Edit</button>` }], S.cats)}</div>`);
};
ACT.catForm = el => {
  const c = S.cats.find(x => x.id === el.dataset.id) || { name: '', budget: 0, active: true };
  modal(`<h3>${c.id ? 'Edit' : 'Tambah'} kategori</h3><form class="form" data-form="cat"><input type="hidden" name="id" value="${c.id || ''}"><label class="full">Nama kategori<input name="name" value="${esc(c.name)}" required maxlength="60"></label>${money('budget', c.budget, 'Budget bulanan (opsional)', false)}<label class="row" style="font-weight:500"><input type="checkbox" name="active" style="width:auto;min-height:0" ${c.active ? 'checked' : ''}> Aktif</label><div class="full row end"><button type="button" class="btn" data-act="closeDlg">Batal</button><button class="btn pri" type="submit">Simpan</button></div></form>`);
};
FORMS.cat = async f => { const v = Object.fromEntries(new FormData(f)); await api('category_save', { id: v.id || undefined, name: v.name, budget: num(v.budget), active: !!v.active }); closeModal(); toast('Kategori disimpan', 'ok'); render(); };
PAGES.akun = async () => {
  const adm = S.me.role === 'admin';
  view(head('Pengaturan Akun') + `<div class="card"><h2>Ganti ${adm ? 'password' : 'PIN'} — ${esc(S.me.name)}</h2><form class="form" data-form="account"><label>${adm ? 'Password' : 'PIN'} lama<input type="password" name="old" required></label><span></span><label>${adm ? 'Password' : 'PIN'} baru<input type="password" name="new1" required></label><label>Ulangi baru<input type="password" name="new2" required></label><div class="full"><button class="btn pri" type="submit">Simpan</button></div></form></div>` +
    (adm ? `<div class="card"><h2>Pengaturan umum</h2><label class="row" style="font-weight:500"><input type="checkbox" id="sharedChk" style="width:auto;min-height:0" ${S.shared ? 'checked' : ''} data-act="toggleShared"> Izinkan anggota melihat pengeluaran bersama (semua pengeluaran, hanya baca)</label><p class="mut" style="margin:12px 0 0">Baca nota otomatis (OCR gratis): <b>${S.ai ? 'aktif' : 'belum aktif'}</b>${S.ai ? '' : ' — lihat kartu "Pembacaan Struk Otomatis" di bawah.'}</p><form class="form" data-form="kasnames" style="margin-top:14px"><label class="full">Nama rekening kas keluarga (pisahkan dengan koma)<input name="kas" value="${esc(S.kasNames)}" maxlength="200" placeholder="mis. Sena Adi Pamungkas"><span class="hint">Dipakai pembaca bukti untuk membedakan uang masuk dan uang keluar pada bukti transfer.</span></label><div class="full"><button class="btn pri" type="submit">Simpan</button></div></form></div><div class="card"><h2>Pembacaan Struk Otomatis (OCR gratis)</h2><p style="margin-top:0">Status: <b>${S.ai ? 'aktif' : 'belum aktif'}</b>. Memakai OCR bawaan Google Drive, tanpa API berbayar dan tanpa API key. ${S.ai ? '' : 'Aktifkan layanan <b>Drive API</b> di editor Apps Script (Services → + → Drive API → Add), jalankan fungsi <code>izinkanAkses</code>, lalu Deploy → New version.'}</p><p class="mut" style="margin:0">Hasil bacaan berupa tebakan dari teks di foto, jadi selalu periksa nominal, tanggal, dan kategori sebelum menyimpan. Foto yang terang, lurus, dan tidak buram memberi hasil terbaik.</p></div><div class="card"><h2>Link untuk anggota</h2><p class="mut" style="margin-top:0">Bagikan link ini. Tanpa nama & PIN, orang lain tidak bisa melihat atau mengubah data.</p><input readonly value="${esc(location.origin + location.pathname)}" onfocus="this.select()"></div>` : ''));
};
FORMS.kasnames = async f => { const v = String(new FormData(f).get('kas') || '').trim(); await api('setting_save', { kas_names: v }); S.kasNames = v; toast('Nama rekening kas tersimpan', 'ok'); };
FORMS.account = async f => {
  const v = Object.fromEntries(new FormData(f)); if (v.new1 !== v.new2) throw new Error('Ulangi PIN/password baru dengan sama persis');
  const r = await api('account_change', { old: v.old, new: v.new1 }); S.token = r.token; localStorage.setItem('rt_token', r.token); f.reset(); toast('Berhasil diganti', 'ok');
};
ACT.toggleShared = guard(async el => { await api('setting_save', { shared: el.checked }); S.shared = el.checked; toast('Pengaturan disimpan', 'ok'); });
PAGES.audit = async () => {
  const rows = await api('audit_list');
  view(head('Riwayat Perubahan') + `<div class="card">${table([{ h: 'Waktu', f: r => fd(r.time.slice(0, 10)) + ' ' + r.time.slice(11, 16) }, { h: 'Pengguna', f: r => esc(r.user) }, { h: 'Aksi', f: r => esc(r.action + ' ' + r.entity) }, { h: 'Detail', f: r => `<span class="mut">${esc(String(r.detail).slice(0, 220))}</span>` }], rows)}</div>`);
};

/* ---------- Sidebar mobile: buka/tutup ---------- */
function setMenu(open) {
  const a = $('#app'); if (!a) return;
  a.classList.toggle('menu-open', open); document.body.classList.toggle('noscroll', open);
  const b = $('.hb'); if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) { const x = $('.side .x'); if (x && x.focus) x.focus(); }
}
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.side a')) setMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
window.addEventListener('resize', () => { if (window.innerWidth > 860) setMenu(false); });
let swipeX = null;
document.addEventListener('touchstart', e => { swipeX = e.touches[0].clientX; }, { passive: true });
document.addEventListener('touchend', e => { const a = $('#app'); if (swipeX !== null && a && a.classList.contains('menu-open') && e.changedTouches[0].clientX - swipeX < -70) setMenu(false); swipeX = null; }, { passive: true });

/* ---------- event global ---------- */
ACT.logout = () => logout(); ACT.menu = () => { const a = $('#app'); if (a) setMenu(!a.classList.contains('menu-open')); }; ACT.closeMenu = () => setMenu(false); ACT.closeDlg = el => { closeModal(); if (CONF) { const c = CONF; CONF = null; c(el.dataset.r === '1'); } };
dlg().addEventListener('close', () => { if (CONF) { const c = CONF; CONF = null; c(false); } });
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el || !ACT[el.dataset.act]) return; if (el.tagName === 'A') e.preventDefault(); if (el.type !== 'checkbox') ACT[el.dataset.act](el); });
document.addEventListener('change', e => { const el = e.target; if (el.dataset.scan !== undefined) return scan(el); if (el.dataset.scanpage !== undefined) return fileChosen(el); if (el.dataset.scantype !== undefined) return toggleScanType(); if (el.dataset.act === 'toggleShared') return ACT.toggleShared(el); if (el.dataset.st) { ST[el.dataset.st][el.dataset.k] = ['m', 'y'].includes(el.dataset.k) ? Number(el.value) : el.value; render(); } });
document.addEventListener('input', e => { const el = e.target; if (el.dataset.money !== undefined) { const d = num(el.value); el.value = d ? nf.format(d) : ''; } if (el.dataset.kasactual !== undefined) updateKasDiff(); });
document.addEventListener('submit', async e => {
  const f = e.target, fn = FORMS[f.dataset.form]; if (!fn) return; e.preventDefault();
  const b = f.querySelector('[type=submit]'); b.disabled = true;
  try { await fn(f); } catch (err) { if (f.dataset.form === 'login') $('#lerr').textContent = err.message; else toast(err.message, 'err'); } finally { b.disabled = false; }
});
window.addEventListener('DOMContentLoaded', () => {
  if (!API()) { $('#root').innerHTML = '<div class="login"><form class="card" data-form="apiurl"><h1>Hubungkan ke Google Sheet</h1><p class="mut" style="margin:0">Tempel URL Web App dari Apps Script (berakhiran <b>/exec</b>).</p><input name="u" placeholder="https://script.google.com/macros/s/.../exec" required><div class="err" id="lerr"></div><button class="btn pri" type="submit">Simpan & lanjut</button><p class="mut" style="margin:0;font-size:.85rem">Agar anggota lain tidak perlu mengisi ini, tempel juga URL yang sama ke file config.js di GitHub.</p></form></div>'; return; }
  S.token ? boot().catch(() => showLogin()) : showLogin();
});
})();
