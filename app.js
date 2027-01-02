/* PharmShift — หน้าเว็บ */
const App = (() => {
  const $ = (q, el = document) => el.querySelector(q);
  const $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const DOW = ['อา','จ','อ','พ','พฤ','ศ','ส'];
  const ROLES = { admin: 'แอดมิน', head: 'หัวหน้างาน', scheduler: 'ผู้จัดเวร', user: 'ผู้ใช้งานทั่วไป', ot: 'ผู้เบิกโอที' };
  const GROUPS = { pharm: 'เภสัชกร', tech: 'เจ้าพนักงาน', staff: 'ลูกจ้าง' };
  const SHORT = { pharm: '(ภ)', tech: '(จ)', staff: '(ล)' };
  const CLASSES = { pharm: 'เภสัชกร', tech: 'เจ้าพนักงาน', clerk: 'พนักงานธุรการ', staff: 'ลูกจ้าง' };
  const OTG = { gov: 'ข้าราชการ', emp: 'ลูกจ้าง' };
  const KIND = { sell: 'ขายเวร', buy: 'ซื้อเวร', swap: 'แลกเวร' };
  const ST = { pending: 'รอตอบรับ', accepted: 'สำเร็จ', rejected: 'ปฏิเสธ', cancelled: 'ยกเลิก' };
  const PST = { draft: 'ฉบับร่าง', pending: 'รออนุมัติ', approved: 'อนุมัติแล้ว' };

  let S = null, page = 'home', ui = { month: '', type: 'normal', view: 'current', mode: 'full', history: 'mine', tab: 'users', draft: null, dirty: false };
  // มือถือ: จำการล็อกอินไว้  คอมพิวเตอร์: ออกจากระบบเมื่อปิดแท็บ
  const MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const box = () => MOBILE ? localStorage : sessionStorage;
  const store = {
    get: k => { try { return box().getItem('ps_' + k); } catch (e) { return null; } },
    set: (k, v) => { try { v == null ? box().removeItem('ps_' + k) : box().setItem('ps_' + k, v); } catch (e) {} }
  };
  try { if (!MOBILE) localStorage.removeItem('ps_token'); } catch (e) {}
  let token = store.get('token'), idToken = null, params = new URLSearchParams(location.search);

  /* ---------- พื้นฐาน ---------- */
  const thMonth = ym => MONTHS[+ym.slice(5, 7) - 1] + ' ' + (+ym.slice(0, 4) + 543);
  const thDate = d => +d.slice(8, 10) + ' ' + MONTHS[+d.slice(5, 7) - 1] + ' ' + (+d.slice(0, 4) + 543);
  const thShort = d => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + (+d.slice(0, 4) + 543);
  const dow = d => new Date(d + 'T00:00:00Z').getUTCDay();
  const addMonth = (ym, n) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
  const lastDay = ym => Scheduler.addDays(addMonth(ym, 1) + '-01', -1);
  const user = id => S.users.find(u => u.id === id) || { name: '(ไม่พบ)', position: '', order: 999 };
  const boss = () => ['admin', 'head'].includes(S.me.role);
  const arranger = () => boss() || S.me.role === 'scheduler';
  const canOT = () => boss() || S.me.role === 'ot' || (S.me.role === 'scheduler' && S.config.general.schedulerOT);
  const slot = s => Scheduler.slotOf(S.config.slots, s);
  const period = (type, ym) => S.periods.find(p => p.key === type + '|' + ym) || { status: 'draft', unlocked: '', endDate: '', baseline: '' };
  const isOff = d => Scheduler.dayType(d, S.config.holidays) !== 'wd';
  const chipClass = c => 'chip ' + ({ 'ด': 'c-d', 'ช': 'c-ch', 'น': 'c-n', 'ร': 'c-r' }[c] || (c.startsWith('บ') ? 'c-b' : ''));
  const chip = (s, extra = '') => `<span class="${chipClass(s.code)} ${s.ackAt ? 'ack' : ''} ${extra}" data-shift="${esc(s.id)}" title="${esc(user(s.uid).name)}">${esc(s.code)}</span>`;
  const published = s => period(s.type, s.period).status === 'approved';
  const rate = (u, s) => { const r = S.config.rates[u.payClass] || { full: 0, rider: 0 }; return s.type === 'rider' ? +r.rider : +r.full * slot(s).hours / 8; };
  const mult = s => {
    const m = S.config.multipliers.filter(x => x.date === s.date && (x.code === '*' || x.code === s.code));
    return m.length ? Math.max(...m.map(x => +x.mult)) : 1;
  };
  const money = n => Number(n).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const byTime = (a, b) => (a.date + slot(a).start + a.code).localeCompare(b.date + slot(b).start + b.code);

  function toast(msg, err) {
    const t = $('#toast'); t.textContent = msg; t.className = err ? 'err' : ''; t.hidden = false;
    clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, err ? 5000 : 2500);
  }
  function modal(html) {
    const m = $('#modal'); m.innerHTML = `<div>${html}<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="b" data-close>ปิด</button></div></div>`; m.hidden = false;
    m.onclick = e => { if (e.target === m || e.target.closest('[data-close]')) closeModal(); };
    return m.firstElementChild;
  }
  const closeModal = () => { $('#modal').hidden = true; };
  const formData = el => Object.fromEntries($$('[name]', el).map(i => [i.name, i.type === 'checkbox' ? i.checked : i.value]));

  async function api(action, args = {}, quiet) {
    if (!quiet) $('#busy').hidden = false;
    try {
      const res = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify({ action, token, args }) });
      const j = await res.json();
      if (!j.ok) {
        if (j.error === 'AUTH') { token = null; store.set('token', null); await signIn(); throw new Error('กรุณาลองอีกครั้ง'); }
        throw new Error(j.error);
      }
      return j.data;
    } finally { $('#busy').hidden = true; }
  }
  /** ทำงาน แล้วโหลดข้อมูลใหม่ */
  async function act(action, args, okMsg) {
    try { await api(action, args); closeModal(); await load(); if (okMsg) toast(okMsg); return true; }
    catch (e) { toast(e.message, true); return false; }
  }

  /* ---------- เข้าสู่ระบบ ---------- */
  async function initLiff() {
    if (!CONFIG.LIFF_ID) return;
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://static.line-scdn.net/liff/edge/2/sdk.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    await liff.init({ liffId: CONFIG.LIFF_ID });
    params = new URLSearchParams(location.search);
    if (liff.isLoggedIn()) {
      const d = liff.getDecodedIDToken();
      if (d && d.exp * 1000 < Date.now() + 60000) { liff.logout(); if (liff.isInClient()) location.reload(); else idToken = null; }
      else idToken = liff.getIDToken();
    }
    // บนคอมพิวเตอร์ ไม่เข้าระบบด้วย LINE อัตโนมัติในแท็บใหม่
    if (!MOBILE && !liff.isInClient() && !store.get('linelogin')) idToken = null;
  }
  const lineLogin = () => { store.set('linelogin', '1'); liff.login({ redirectUri: location.href }); };
  async function signIn() {
    if (idToken) {
      try { const r = await api('lineLogin', { idToken }); if (r.token) { token = r.token; store.set('token', token); return load(); } }
      catch (e) { toast(e.message, true); }
    }
    loginPage();
  }
  function loginPage() {
    S = null; $('#nav').innerHTML = ''; $('#who').textContent = '';
    $('#main').innerHTML = `<div class="card login">
      <img src="img/lemon01.png" width="150" alt="น้องเลม่อน"><h2>สวัสดีคร้าบ น้องเลม่อนเอง</h2>
      ${idToken ? '<p class="muted">เข้าสู่ระบบครั้งเดียวเพื่อผูกกับ LINE ครั้งต่อไปไม่ต้องใส่รหัส</p>' : ''}
      <form id="lf"><label class="f">ชื่อผู้ใช้<input name="username" autocomplete="username" required></label>
      <label class="f">รหัสผ่าน<input name="password" type="password" autocomplete="current-password" required></label>
      <button class="b p big">เข้าสู่ระบบ</button></form>
      ${CONFIG.LIFF_ID && !idToken ? '<p><button class="b big" id="linebtn" style="background:#06c755;color:#fff;border:0">เข้าสู่ระบบด้วย LINE</button></p>' : ''}
    </div>`;
    $('#lf').onsubmit = async e => {
      e.preventDefault();
      try { const r = await api('login', { ...formData(e.target), idToken }); token = r.token; store.set('token', token); await load(); }
      catch (err) { toast(err.message, true); }
    };
    if ($('#linebtn')) $('#linebtn').onclick = lineLogin;
  }

  async function load() {
    S = await api('load', { month: ui.month });
    render();
  }

  async function start() {
    document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g && S) { e.preventDefault(); go(g.dataset.go); } });
    if (!CONFIG.API_URL) { $('#main').innerHTML = '<div class="card center">ยังไม่ได้ใส่ API_URL ในไฟล์ config.js (ดูคู่มือขั้นที่ 2)</div>'; return; }
    try { await initLiff(); } catch (e) { toast('เชื่อมต่อ LINE ไม่สำเร็จ ใช้ชื่อผู้ใช้แทนได้', true); }
    const p = params.get('p');
    if (['home', 'schedule', 'mine', 'trade', 'checkin', 'arrange', 'ack'].includes(p)) page = p;
    const bkk = new Date(Date.now() + 7 * 3600000).toISOString();
    ui.month = bkk.slice(0, 7);
    try { if (token) await load(); else await signIn(); } catch (e) { toast(e.message, true); }
  }

  function go(p) {
    if (ui.dirty && !confirm('ตารางที่แก้ไขยังไม่ได้บันทึก ออกจากหน้านี้หรือไม่')) return;
    ui.dirty = false; ui.draft = null; page = p; render(); window.scrollTo(0, 0);
  }

  function render() {
    const inbox = S.trades.filter(t => t.status === 'pending' && t.toUid === S.me.id).length;
    const waiting = boss() ? S.periods.filter(p => p.status === 'pending').length : 0;
    const items = [['home', 'หน้าหลัก'], ['schedule', 'ตารางเวร'], ['mine', 'เวรของฉัน'], ['trade', 'ซื้อ ขาย แลก' + (inbox ? ` (${inbox})` : '')], ['checkin', 'เช็กอิน']];
    if (arranger()) items.push(['arrange', 'จัดตารางเวร' + (waiting ? ` (${waiting})` : '')]);
    if (canOT()) items.push(['ot', 'เบิก OT']);
    if (boss()) items.push(['settings', 'ตั้งค่า']);
    items.push(['account', 'บัญชีของฉัน']);
    if (page !== 'ack' && !items.some(i => i[0] === page)) page = 'home';
    $('#nav').innerHTML = items.map(([k, v]) => `<button data-go="${k}" class="${k === page ? 'on' : ''}">${esc(v)}</button>`).join('');
    $('#who').innerHTML = esc(S.me.name) + (S.me.role === 'user' ? '' : '<br>' + ROLES[S.me.role]);
    ({ home, schedule, mine, trade, checkin, arrange, ot, settings, account, ack })[page]($('#main'));
  }

  const monthPicker = () => `<span class="row"><button class="b" data-m="-1">‹</button><b style="min-width:130px;text-align:center">${thMonth(ui.month)}</b><button class="b" data-m="1">›</button></span>`;
  function bindMonth(el) {
    $$('[data-m]', el).forEach(b => b.onclick = async () => {
      if (ui.dirty && !confirm('ยังไม่ได้บันทึก เปลี่ยนเดือนหรือไม่')) return;
      ui.dirty = false; ui.draft = null; ui.month = addMonth(ui.month, +b.dataset.m); await load();
    });
  }
  const seg = (name, opts) => `<span class="seg">${opts.map(([k, v]) => `<button data-seg="${name}" data-v="${k}" class="${ui[name] === k ? 'on' : ''}">${v}</button>`).join('')}</span>`;
  const pick = (name, opts) => `<select class="pick-view" data-sel="${name}">${opts.map(([k, v]) => `<option value="${k}" ${ui[name] === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
  function bindSeg(el) {
    $$('[data-sel]', el).forEach(b => b.onchange = () => {
      if (ui.dirty && !confirm('ยังไม่ได้บันทึก เปลี่ยนหรือไม่')) return render();
      ui.dirty = false; ui.draft = null; ui[b.dataset.sel] = b.value; render();
    });
    $$('[data-seg]', el).forEach(b => b.onclick = () => {
      if (ui.dirty && !confirm('ยังไม่ได้บันทึก เปลี่ยนหรือไม่')) return;
      ui.dirty = false; ui.draft = null; ui[b.dataset.seg] = b.dataset.v; render();
    });
  }

  /* ---------- ช่องวันที่แบบ วว/ดด/ปปปป (พ.ศ.) ---------- */
  const dmy = (attrs, value) => `<span class="date"><span>${value ? thShort(value) : 'วว/ดด/ปปปป'}</span><input type="date" ${attrs} value="${esc(value || '')}"></span>`;
  document.addEventListener('click', e => { const i = e.target.closest('.date') && e.target.closest('.date').querySelector('input'); if (i && !i.disabled) { try { i.showPicker(); } catch (x) {} } });
  document.addEventListener('input', e => { const w = e.target.closest && e.target.closest('.date'); if (w) w.firstElementChild.textContent = e.target.value ? thShort(e.target.value) : 'วว/ดด/ปปปป'; }, true);

  /* ---------- ตารางรวม ---------- */
  function monthDays(type, ym, list) {
    const p = period(type, ym);
    let end = lastDay(ym);
    if (p.endDate > end) end = p.endDate;
    list.filter(s => s.type === type && s.period === ym && s.date > end).forEach(s => end = s.date);
    return Scheduler.dates(ym + '-01', end);
  }
  function baselineShifts(type, ym) {
    const p = period(type, ym);
    return p.baseline ? JSON.parse(p.baseline).map(a => ({ date: a[0], code: a[1], group: a[2], uid: a[3], id: a[4], type, period: ym })) : [];
  }
  function rowsFor(shifts, type, edit) {
    return S.users.filter(u => (u.active && u.canShift && (type === 'normal' || edit)) || shifts.some(s => s.uid === u.id))
      .sort((a, b) => ['pharm', 'tech', 'staff'].indexOf(a.group) - ['pharm', 'tech', 'staff'].indexOf(b.group) || a.order - b.order);
  }
  /** shifts = เวรของรอบนี้ (รวมวันที่เกินเดือน), ghost = เวรสีเทาที่แก้ไม่ได้ */
  function grid({ days, shifts, ghost, type, edit, hl = [] }) {
    const prev = Scheduler.addDays(days[0], -1);
    const cols = [prev, ...days];
    const rows = rowsFor(shifts, type, edit);
    const map = {};
    shifts.concat(ghost).forEach(s => (map[s.uid + s.date] = map[s.uid + s.date] || []).push(s));
    const isGhost = new Set(ghost);
    let group = '';
    const head = cols.map(d => `<th class="${d === prev ? 'prev' : isOff(d) ? 'off' : ''}">${+d.slice(8)}<br><small>${DOW[dow(d)]}</small></th>`).join('');
    const body = rows.map((u, i) => {
      const g = u.group !== group ? `<tr class="grp"><td colspan="${cols.length + 2}">${GROUPS[group = u.group]}</td></tr>` : '';
      const cells = cols.map(d => {
        const list = (map[u.id + d] || []).slice().sort(byTime);
        const grey = d === prev || (list.length && list.every(s => isGhost.has(s)));
        return `<td class="day ${grey ? 'prev' : isOff(d) ? 'off' : ''} ${d === S.today ? 'now' : ''}" ${!grey ? `data-cell="${u.id}|${d}"` : ''}>${list.map(s => chip(s, hl.includes(s.id) ? 'hl' : '')).join('')}</td>`;
      }).join('');
      const count = shifts.concat(ghost.filter(s => s.date >= days[0])).filter(s => s.uid === u.id && s.date.slice(0, 7) === ui.month).length;
      return g + `<tr><td class="nm">${esc(u.name)}</td>${cells}<td><b>${count}</b></td></tr>`;
    }).join('');
    let foot = '';
    if (edit && type === 'normal') {
      foot = `<tr><td class="nm">ยังขาด / เกิน</td><td class="prev"></td>${days.map(d => {
        const t = Scheduler.dayType(d, S.config.holidays), out = [];
        if (!ghost.some(s => s.date === d)) S.config.slots.filter(x => x.group !== 'any').forEach(x => {
          const n = shifts.filter(s => s.date === d && s.code === x.code && s.group === x.group).length - (+x[t] || 0);
          if (n) out.push((n < 0 ? 'ขาด ' : 'เกิน ') + x.code + (x.code === 'ช' || x.code === 'น' ? SHORT[x.group] : '') + (Math.abs(n) > 1 ? '×' + Math.abs(n) : ''));
        });
        return `<td class="miss">${out.join('<br>')}</td>`;
      }).join('')}<td></td></tr>`;
    }
    return `<div class="scroll ${edit ? 'edit' : ''}"><table class="t"><thead><tr><th class="nm">ชื่อ-สกุล</th>${head}<th>รวม</th></tr></thead><tbody>${body}${foot}</tbody></table></div>`;
  }
  /** เวรของรอบอื่นที่ตกในช่วงวันที่นี้ (เช่น ธ.ค. จัดเลยไปต้น ม.ค.) และวันสุดท้ายของเดือนก่อน */
  function ghostFor(type, ym, days) {
    const prev = Scheduler.addDays(days[0], -1);
    const other = S.shifts.filter(s => s.type === type && s.period !== ym && s.date >= days[0] && s.date <= days[days.length - 1] && s.period < ym);
    const pp = S.shifts.filter(s => s.type === type && s.date === prev && s.period < ym);
    const base = baselineShifts(type, addMonth(ym, -1)).filter(s => s.date === prev);
    return other.concat(base.length ? base : pp);
  }

  function schedule(el) {
    const p = period(ui.type, ui.month);
    let shifts = ui.view === 'original' ? baselineShifts(ui.type, ui.month) : S.shifts.filter(s => s.type === ui.type && s.period === ui.month);
    const show = p.status === 'approved' || (arranger() && shifts.length);
    const days = monthDays(ui.type, ui.month, shifts);
    const ghost = ghostFor(ui.type, ui.month, days);
    el.innerHTML = `<div class="row between"><h2>ตารางเวร</h2>${monthPicker()}</div>
      <div class="row" style="margin-bottom:10px">${pick('mode', [['full', 'แบบเต็ม'], ['compact', 'แบบย่อ']])}${pick('type', [['normal', 'เวรปกติ'], ['rider', 'ไรเดอร์']])}${pick('view', [['current', 'ปัจจุบัน'], ['original', 'ตั้งต้น']])}
      <span class="badge ${p.status}">${PST[p.status]}</span></div>
      <div id="sbody"></div>`;
    bindMonth(el); bindSeg(el);
    const body = $('#sbody', el), all = shifts.concat(ghost), readonly = ui.view === 'original';
    const inMonth = all.filter((s, i) => s.date.slice(0, 7) === ui.month && all.findIndex(x => x.id === s.id) === i);
    if (!(show || ghost.some(s => s.date >= days[0]))) { body.innerHTML = '<div class="card center"><img src="img/lemon17.png" width="130" alt=""><p>ยังไม่มีตารางเวรที่อนุมัติของเดือนนี้</p></div>'; return; }
    if (ui.mode === 'full') {
      body.innerHTML = grid({ days, shifts, ghost, type: ui.type }) + '<p class="muted">แตะที่เวรเพื่อดูประวัติ ซื้อ ขาย หรือแลก • ✓ = เจ้าตัวรับทราบแล้ว • ช่องสีเทาเข้มแก้ไม่ได้</p>';
      return bindChips(body, all, readonly);
    }
    const codes = [...new Set(inMonth.slice().sort((a, b) => slot(a).start.localeCompare(slot(b).start) || a.code.localeCompare(b.code)).map(s => s.code))];
    const dotClass = c => chipClass(c).replace('chip ', '');
    const dot = s => `<i class="dot ${dotClass(s.code)}${s.uid === S.me.id ? ' me' : ''}"></i>`;
    body.innerHTML = `<div class="card"><div class="cal">${DOW.map(d => `<b>${d}</b>`).join('')}${'<div></div>'.repeat(dow(ui.month + '-01'))}${Scheduler.dates(ui.month + '-01', lastDay(ui.month)).map(d =>
      `<button data-day="${d}" class="${isOff(d) ? 'off' : ''} ${d === S.today ? 'now' : ''}"><small>${+d.slice(8)}</small><span>${inMonth.filter(s => s.date === d).sort(byTime).map(dot).join('')}</span></button>`).join('')}</div>
      <div class="row legend">${[...new Set(codes.map(dotClass))].map(k => `<span><i class="dot ${k}"></i> <b class="sc">${esc(codes.filter(c => dotClass(c) === k).join(', '))}</b></span>`).join('')}<span><i class="dot me"></i> วงแดง = เวรของฉัน</span></div></div>
      <p class="muted">แตะวันที่เพื่อดูว่ามีเวรอะไร ใครบ้าง</p>`;
    $$('[data-day]', body).forEach(b => b.onclick = () => {
      const list = inMonth.filter(s => s.date === b.dataset.day).sort(byTime);
      const m = modal(`<h3>${DOW[dow(b.dataset.day)]} ${thDate(b.dataset.day)}</h3><div class="list">${list.map(s => `<button class="item pick" data-pick="${esc(s.id)}"><span>${chip(s)} ${esc(user(s.uid).name)}</span><span class="muted">${slot(s).start}-${slot(s).end}</span></button>`).join('') || '<span class="muted">ไม่มีเวรในวันนี้</span>'}</div>`);
      $$('[data-pick]', m).forEach(x => x.onclick = () => shiftDetail(list.find(s => s.id === x.dataset.pick), readonly));
    });
  }
  function bindChips(el, list, readonly) {
    $$('[data-shift]', el).forEach(c => c.onclick = () => { const s = list.find(x => x.id === c.dataset.shift); if (s) shiftDetail(s, readonly); });
  }
  async function shiftDetail(s, readonly) {
    const u = user(s.uid), mineShift = s.uid === S.me.id, open = published(s) && !readonly;
    const box = modal(`<h3>${chip(s)} ${thDate(s.date)}</h3><p><b>${esc(u.name)}</b><br>${slot(s).start}-${slot(s).end} น. ${u.phone ? `• <a href="tel:${esc(u.phone)}">${esc(u.phone)}</a>` : ''}<br>
      ${s.ackAt ? '✓ รับทราบแล้ว' : 'ยังไม่กดรับทราบ'} • ${s.inAt ? 'เช็กอิน ' + s.inAt.slice(11, 16) + ' น.' : 'ไม่ได้เช็กอิน'}</p>
      ${open ? `<div class="row">${mineShift ? '<button class="b p" data-k="sell">ขายเวรนี้</button><button class="b p" data-k="swap">แลกเวรนี้</button>' + ackButton(s, 'data-ack') : '<button class="b p" data-k="buy">ขอซื้อเวรนี้</button><button class="b" data-k="swapWith">ขอแลกกับเวรของฉัน</button>'}</div>` : ''}
      <h3 style="margin-top:14px">ประวัติของเวรนี้</h3><div id="log" class="muted">กำลังโหลด...</div>`);
    $$('[data-k]', box).forEach(b => b.onclick = () => tradeForm(b.dataset.k === 'swapWith' ? { kind: 'swap', toUid: s.uid, shiftId2: s.id } : b.dataset.k === 'buy' ? { kind: 'buy', toUid: s.uid, shiftId: s.id } : { kind: b.dataset.k, shiftId: s.id }));
    if ($('[data-ack]', box)) $('[data-ack]', box).onclick = () => act('ack', { ids: [s.id] }, 'รับทราบแล้วคร้าบ');
    try {
      const logs = await api('logs', { shiftId: s.id }, true);
      $('#log', box).innerHTML = logs.length ? logs.map(l => `<div>• ${thShort(l.ts.slice(0, 10))} ${l.ts.slice(11, 16)} — <b>${KIND[l.action] || (l.action === 'add' ? 'จัดเวรเพิ่ม' : 'แก้ไขโดยผู้จัดเวร')}</b> : ${l.fromUid ? esc(user(l.fromUid).name) + ' → ' : ''}${esc(user(l.toUid).name)} ${esc(l.note)}</div>`).join('') : 'เป็นเวรตามตารางตั้งต้น ยังไม่มีการเปลี่ยนแปลง';
    } catch (e) { $('#log', box).textContent = e.message; }
  }

  /* ---------- หน้าหลัก ---------- */
  const ackButton = (s, attr) => s.ackAt ? '<button class="b g">รับทราบแล้ว</button>' : s.ackOpen ? `<button class="b d" ${attr}>รับทราบ</button>` : '<span class="muted">รับทราบได้หลังไลน์แจ้งเตือน</span>';
  const shiftItem = (s, right = '') => `<div class="item"><span>${chip(s)} <b>${DOW[dow(s.date)]} ${thShort(s.date)}</b> <span class="muted">${slot(s).start}-${slot(s).end}</span></span>${right}</div>`;
  function home(el) {
    const live = S.shifts.filter(published);
    const next = live.filter(s => s.uid === S.me.id && s.date >= S.today).sort(byTime).slice(0, 6);
    const today = live.filter(s => s.date === S.today).sort(byTime);
    const inbox = S.trades.filter(t => t.status === 'pending' && t.toUid === S.me.id).length;
    const waiting = boss() ? S.periods.filter(p => p.status === 'pending') : [];
    el.innerHTML = `<div class="card hero"><img src="img/lemon12.png" alt=""><div><h2 class="hello">สวัสดีคร้าบ<br><span>${esc(S.me.name)}</span></h2><div class="muted">${thDate(S.today)}</div></div></div>
      ${inbox ? `<div class="card item"><b>มีคำขอซื้อ/ขาย/แลกเวรรอคุณ ${inbox} รายการ</b><button class="b p" data-go="trade">ดูคำขอ</button></div>` : ''}
      ${waiting.map(p => `<div class="card item"><b>ตาราง${p.key.startsWith('rider') ? 'เวรไรเดอร์' : 'เวร'} ${thMonth(p.key.split('|')[1])} รออนุมัติ</b><button class="b p" data-review="${p.key}">ตรวจและอนุมัติ</button></div>`).join('')}
      <div class="grid2"><div class="card"><h3>เวรถัดไปของฉัน</h3><div class="list">${next.map(s => shiftItem(s, ackButton(s, `data-ack="${s.id}"`))).join('') || '<span class="muted">ไม่มีเวรเร็ว ๆ นี้ พักผ่อนได้คร้าบ</span>'}</div></div>
      <div class="card"><h3>ผู้ขึ้นเวรวันนี้</h3><div class="list">${today.map(s => `<div class="item"><span>${chip(s)} ${esc(user(s.uid).name)}</span><span>${user(s.uid).phone ? `<a class="b" href="tel:${esc(user(s.uid).phone)}">📞 ${esc(user(s.uid).phone)}</a>` : ''} <span class="badge ${s.inAt ? 'approved' : ''}">${s.inAt ? 'เข้าแล้ว ' + s.inAt.slice(11, 16) : 'ไม่ได้เช็กอิน'}</span></span></div>`).join('') || '<span class="muted">ยังไม่มีเวรวันนี้</span>'}</div></div></div>`;
    $$('[data-ack]', el).forEach(b => b.onclick = () => act('ack', { ids: [b.dataset.ack] }, 'รับทราบแล้วคร้าบ'));
    $$('[data-review]', el).forEach(b => b.onclick = async () => { const [t, m] = b.dataset.review.split('|'); ui.type = t; ui.month = m; page = 'arrange'; await load(); });
    bindChips(el, live);
  }
  function ack(el) {
    const ids = (params.get('ids') || '').split(',');
    const list = S.shifts.filter(s => ids.includes(s.id) && s.uid === S.me.id).sort(byTime);
    const done = list.length && list.every(s => s.ackAt);
    const ready = list.filter(s => !s.ackAt && s.ackOpen);
    el.innerHTML = `<div class="card login"><img src="img/lemon${done ? '09' : '11'}.png" width="150" alt=""><h2>${done ? 'รับทราบเรียบร้อยคร้าบ' : 'อย่าลืมเวรนะคร้าบ...'}</h2>
      <div class="list">${list.map(s => shiftItem(s)).join('') || 'ไม่พบเวรนี้ (อาจมีการเปลี่ยนผู้ขึ้นเวรแล้ว)'}</div><p>
      ${done ? '<button class="b g big">รับทราบแล้ว</button>' : ready.length ? '<button class="b p big" id="ok">✓ รับทราบ</button>' : list.length ? '<span class="muted">กดรับทราบได้หลังไลน์แจ้งเตือนแล้ว</span>' : ''}</p><button class="b" data-go="home">ไปหน้าหลัก</button></div>`;
    if ($('#ok')) $('#ok').onclick = () => act('ack', { ids: ready.map(s => s.id) }, 'ขอบคุณคร้าบ');
  }

  /* ---------- เวรของฉัน ---------- */
  function mine(el) {
    const list = S.shifts.filter(s => s.uid === S.me.id && published(s) && s.date.slice(0, 7) === ui.month).sort(byTime);
    const total = list.reduce((a, s) => a + rate(S.me, s) * mult(s), 0);
    const hours = list.reduce((a, s) => a + slot(s).hours, 0);
    const moved = { in: {}, out: {} };
    S.trades.filter(t => t.status === 'accepted' && t.kind !== 'swap').forEach(t => {
      const give = t.kind === 'buy' ? t.toUid : t.fromUid, take = t.kind === 'buy' ? t.fromUid : t.toUid;
      [[t.shiftId, give, take], [t.shiftId2, take, give]].forEach(([id, from, to]) => {
        const s = id && S.shifts.find(x => x.id === id);
        if (!s || s.date.slice(0, 7) !== ui.month) return;
        if (to === S.me.id) moved.in[from] = (moved.in[from] || 0) + 1;
        if (from === S.me.id) moved.out[to] = (moved.out[to] || 0) + 1;
      });
    });
    const summary = m => Object.entries(m).map(([u, n]) => `<div>${esc(user(u).name)} <b>${n}</b> เวร</div>`).join('') || '<span class="muted">ไม่มี</span>';
    const first = dow(ui.month + '-01');
    const cal = Array(first).fill('<div></div>').concat(Scheduler.dates(ui.month + '-01', lastDay(ui.month)).map(d =>
      `<div style="border:1px solid var(--line);border-radius:10px;min-height:56px;padding:3px;background:${isOff(d) ? '#eef0ea' : '#fff'}" class="${d === S.today ? 'now' : ''}"><small>${+d.slice(8)}</small><br>${list.filter(s => s.date === d).map(s => chip(s)).join('')}</div>`)).join('');
    el.innerHTML = `<div class="row between"><h2>เวรของฉัน</h2>${monthPicker()}</div>
      <div class="row" style="margin-bottom:12px"><div class="stat">เวรทั้งหมด<b>${list.length}</b></div><div class="stat">ชั่วโมง<b>${hours}</b></div><div class="stat">ค่า OT (บาท)<b>${money(total)}</b></div></div>
      <div class="card"><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center">${DOW.map(d => `<b>${d}</b>`).join('')}${cal}</div></div>
      <div class="grid2"><div class="card"><h3>รับซื้อเวรจาก</h3>${summary(moved.in)}</div><div class="card"><h3>ขายเวรให้</h3>${summary(moved.out)}</div></div>`;
    bindMonth(el); bindChips(el, list);
  }

  /* ---------- ซื้อ ขาย แลก ---------- */
  function miniGrid(shifts, hl) {
    if (!shifts.length) return '';
    const ds = shifts.filter(s => hl.includes(s.id)).map(s => s.date).sort();
    if (!ds.length) return '';
    const days = Scheduler.dates(ds[0], ds[ds.length - 1]).length > 10 ? [...new Set(ds.flatMap(d => [Scheduler.addDays(d, -1), d, Scheduler.addDays(d, 1)]))] : Scheduler.dates(Scheduler.addDays(ds[0], -2), Scheduler.addDays(ds[ds.length - 1], 2));
    const ids = [...new Set(shifts.filter(s => hl.includes(s.id)).map(s => s.uid))];
    return `<div class="scroll"><table class="t"><thead><tr><th class="nm">ชื่อ</th>${days.map(d => `<th>${+d.slice(8)}/${+d.slice(5, 7)}</th>`).join('')}</tr></thead><tbody>${ids.map(u => `<tr><td class="nm">${esc(user(u).name)}</td>${days.map(d => `<td class="day ${isOff(d) ? 'off' : ''}">${shifts.filter(s => s.uid === u && s.date === d).map(s => chip(s, hl.includes(s.id) ? 'hl' : '')).join('')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function tradeCard(t) {
    const incoming = t.toUid === S.me.id, s1 = S.shifts.find(s => s.id === t.shiftId), s2 = S.shifts.find(s => s.id === t.shiftId2);
    const desc = s => s ? `<b class="sc">${s.code}</b> ${DOW[dow(s.date)]} ${thShort(s.date)}` : '(เวรถูกลบแล้ว)';
    const what = t.kind === 'swap' ? `เวร ${desc(s1)} ของ ${esc(user(t.fromUid).name)} ⇄ เวร ${desc(s2)} ของ ${esc(user(t.toUid).name)}`
      : `เวร ${desc(s1)} : ${esc(user(t.kind === 'buy' ? t.toUid : t.fromUid).name)} → ${esc(user(t.kind === 'buy' ? t.fromUid : t.toUid).name)}`;
    return `<div class="card"><div class="row between"><b>${KIND[t.kind]} • จาก ${esc(user(t.fromUid).name)}</b><span class="badge ${t.status === 'accepted' ? 'approved' : t.status === 'pending' ? 'pending' : ''}">${ST[t.status]}</span></div>
      <div>${what}</div>${t.note ? `<div class="muted">${esc(t.note)}</div>` : ''}
      ${t.status === 'pending' ? miniGrid(S.shifts, [t.shiftId, t.shiftId2]) + `<div class="row" style="margin-top:8px">${incoming ? `<button class="b p" data-t="${t.id}" data-a="accept">ยินยอม</button><button class="b r" data-t="${t.id}" data-a="reject">ปฏิเสธ</button>` : `<button class="b r" data-t="${t.id}" data-a="cancel">ยกเลิกคำขอ</button>`}</div>` : ''}</div>`;
  }
  function trade(el) {
    const sorted = S.trades.slice().sort((a, b) => b.ts.localeCompare(a.ts));
    const inbox = sorted.filter(t => t.status === 'pending' && t.toUid === S.me.id);
    const own = t => t.fromUid === S.me.id || t.toUid === S.me.id;
    const rest = sorted.filter(t => !inbox.includes(t) && (ui.history === 'all' && boss() ? true : own(t))).slice(0, 30);
    el.innerHTML = `<div class="row between"><h2>ซื้อ ขาย แลกเวร</h2><div class="row"><button class="b p" data-new="sell">ขายเวร</button><button class="b p" data-new="buy">ซื้อเวร</button><button class="b p" data-new="swap">แลกเวร</button></div></div>
      <h3>รอคุณตอบ</h3>${inbox.map(tradeCard).join('') || '<div class="card center"><img src="img/lemon08.png" width="110" alt=""><p class="muted">ไม่มีคำขอใหม่</p></div>'}
      <div class="row between"><h3>${ui.history === 'all' && boss() ? 'ประวัติของทุกคน' : 'รายการของฉันและประวัติ'}</h3>${boss() ? seg('history', [['mine', 'ของฉัน'], ['all', 'ทุกคน']]) : ''}</div>${rest.map(tradeCard).join('') || '<p class="muted">ยังไม่มีรายการ</p>'}`;
    bindSeg(el);
    $$('[data-new]', el).forEach(b => b.onclick = () => tradeForm({ kind: b.dataset.new }));
    $$('[data-t]', el).forEach(b => b.onclick = () => { if (b.dataset.a !== 'accept' || confirm('ยืนยันยินยอมตามคำขอนี้')) act('respondTrade', { id: b.dataset.t, action: b.dataset.a }, 'บันทึกแล้ว'); });
  }
  function tradeForm(init) {
    const f = { kind: 'sell', shiftId: '', shiftId2: '', toUid: '', note: '', ...init };
    const usable = S.shifts.filter(s => published(s) && (s.date.slice(0, 7) >= S.today.slice(0, 7) || period(s.type, s.period).unlocked)).sort(byTime);
    const label = s => `${DOW[dow(s.date)]} ${thShort(s.date)} เวร ${s.code}`;
    const opts = (list, sel, text) => `<option value="">— เลือก —</option>` + list.map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(text(x))}</option>`).join('');
    const box = modal(`<h3>${KIND[f.kind]}</h3><div id="tf"></div>`);
    const draw = () => {
      const myShifts = usable.filter(s => s.uid === S.me.id);
      const peers = S.users.filter(u => u.active && u.id !== S.me.id).sort((a, b) => a.order - b.order);
      // เภสัชกรแลกกับเภสัชกร / เจ้าพนักงานและลูกจ้างแลกกันได้
      const same = () => peers.filter(u => (u.group === 'pharm') === (S.me.group === 'pharm'));
      const theirs = usable.filter(s => s.uid === f.toUid);
      const sel = (name, title, html) => `<label class="f">${title}<select name="${name}">${html}</select></label>`;
      let h = '';
      if (f.kind === 'sell') h = sel('shiftId', 'เวรของฉันที่จะขาย', opts(myShifts, f.shiftId, label)) + sel('toUid', 'ขายให้', opts(same(), f.toUid, u => u.name));
      if (f.kind === 'buy') h = sel('toUid', 'ซื้อจาก', opts(same(), f.toUid, u => u.name)) + sel('shiftId', 'เวรที่จะขอซื้อ', opts(theirs, f.shiftId, label));
      if (f.kind === 'swap') h = sel('shiftId', 'เวรของฉัน', opts(myShifts, f.shiftId, label)) + sel('toUid', 'แลกกับ', opts(same(), f.toUid, u => u.name)) + sel('shiftId2', 'เวรของเขา', opts(theirs, f.shiftId2, label));
      $('#tf', box).innerHTML = h + miniGrid(usable, [f.shiftId, f.shiftId2].filter(Boolean)) + `<label class="f">หมายเหตุ<input name="note" value="${esc(f.note)}"></label><button class="b p big" id="send">ส่งคำขอ</button><p class="muted">เวรจะเปลี่ยนเมื่ออีกฝ่ายกดยินยอม</p>`;
      $$('[name]', box).forEach(i => i.onchange = () => { f[i.name] = i.value; if (i.name === 'toUid') { if (f.kind === 'buy') f.shiftId = ''; else f.shiftId2 = ''; } if (i.name !== 'note') draw(); });
      $('#send', box).onclick = () => {
        if (!f.shiftId || !f.toUid || (f.kind === 'swap' && !f.shiftId2)) return toast('กรุณาเลือกให้ครบ', true);
        act('requestTrade', f, 'ส่งคำขอแล้ว รออีกฝ่ายยินยอม');
      };
    };
    draw();
  }

  /* ---------- เช็กอิน ---------- */
  function position() {
    return new Promise((ok, no) => {
      if (!navigator.geolocation) return no(new Error('อุปกรณ์นี้ไม่รองรับตำแหน่ง'));
      navigator.geolocation.getCurrentPosition(p => ok(p.coords), e => no(new Error(e.code === 1 ? 'กรุณาอนุญาตให้เข้าถึงตำแหน่ง' : 'หาตำแหน่งไม่สำเร็จ ลองใหม่อีกครั้ง')), { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    });
  }
  function checkin(el) {
    const c = S.config.checkin, now = Date.parse(S.now + '+07:00');
    const live = S.shifts.filter(published);
    const open = live.filter(s => {
      if (s.uid !== S.me.id) return false;
      const t0 = Date.parse(s.date + 'T' + slot(s).start + ':00+07:00');
      const t1 = slot(s).end === '24:00' ? Date.parse(s.date + 'T00:00:00+07:00') + 864e5 : Date.parse(s.date + 'T' + slot(s).end + ':00+07:00');
      return now >= t0 - c.beforeMin * 60000 && now <= t1;
    }).sort(byTime);
    ui.day = ui.day || S.today;
    const day = live.filter(s => s.date === ui.day).sort(byTime);
    el.innerHTML = `<h2>เช็กอินเข้าเวร</h2>
      <div class="card center">${open.length ? open.map(s => `<p>${chip(s)} ${thDate(s.date)} ${slot(s).start}-${slot(s).end} น.</p>${s.inAt ? `<button class="b g big">เช็กอินแล้ว ${s.inAt.slice(11, 16)} น.</button>` : `<button class="b p big" data-in="${s.id}">📍 เช็กอินเข้าเวร ${esc(s.code)}</button>`}`).join('')
        : `<img src="img/lemon17.png" width="120" alt=""><p>ตอนนี้ยังไม่มีเวรที่เช็กอินได้<br><span class="muted">เปิดให้เช็กอิน ${c.beforeMin} นาทีก่อนเข้าเวร</span></p>`}
        <p class="muted">เวรปกติเช็กอินที่ห้องยา (ไม่เกิน ${c.radius} ม.) • เวรไรเดอร์เช็กอินที่จุดของไรเดอร์ (ไม่เกิน ${c.riderRadius || c.radius} ม.)</p></div>
      <div class="card"><div class="row between"><h3>การเช็กอินของทุกคน</h3>${dmy('id="day"', ui.day)}</div>
      <div class="list">${day.map(s => `<div class="item"><span>${chip(s)} ${esc(user(s.uid).name)}</span><span class="badge ${s.inAt ? 'approved' : ''}">${s.inAt ? `เช็กอิน ${s.inAt.slice(11, 16)} น. (${s.inDist} ม.)` : 'ไม่ได้เช็กอิน'}</span></div>`).join('') || '<span class="muted">ไม่มีเวรในวันนี้</span>'}</div></div>`;
    $('#day').onchange = async e => { ui.day = e.target.value; if (ui.day.slice(0, 7) !== ui.month) { ui.month = ui.day.slice(0, 7); await load(); } else render(); };
    $$('[data-in]', el).forEach(b => b.onclick = async () => {
      $('#busy').hidden = false;
      try { const p = await position(); await act('checkin', { shiftId: b.dataset.in, lat: p.latitude, lng: p.longitude, accuracy: p.accuracy }, 'เช็กอินสำเร็จ สู้ ๆ นะคร้าบ'); }
      catch (e) { toast(e.message, true); }
      $('#busy').hidden = true;
    });
  }

  /* ---------- จัดตารางเวร ---------- */
  function arrange(el) {
    const type = ui.type, p = period(type, ui.month);
    const locked = p.status === 'approved' && !p.unlocked;
    if (!ui.draft) ui.draft = S.shifts.filter(s => s.type === type && s.period === ui.month).map(s => ({ ...s }));
    if (!ui.dirty) ui.end = p.endDate > lastDay(ui.month) ? p.endDate : lastDay(ui.month);
    const days = Scheduler.dates(ui.month + '-01', ui.end);
    const ghost = ghostFor(type, ui.month, days);
    const hol = S.config.holidays.filter(h => h.date >= days[0] && h.date <= ui.end);
    el.innerHTML = `<div class="row between"><h2>จัดตารางเวร</h2>${monthPicker()}</div>
      <div class="row" style="margin-bottom:8px">${seg('type', [['normal', 'เวรปกติ'], ['rider', 'ไรเดอร์']])}<span class="badge ${p.status}">${PST[p.status]}${p.status === 'approved' ? (locked ? ' 🔒' : ' (ปลดล็อกอยู่)') : ''}</span>
        ${type === 'normal' ? `<label>จัดถึงวันที่ ${dmy(`id="end" min="${lastDay(ui.month)}" max="${addMonth(ui.month, 1)}-15" ${locked ? 'disabled' : ''}`, ui.end)}</label>` : ''}</div>
      <div class="row" style="margin-bottom:8px">
        ${locked ? '' : `${type === 'normal' ? '<button class="b d" id="auto">⚡ จัดอัตโนมัติ</button>' : ''}<button class="b r" id="clear">ล้างตาราง</button>`}
        <button class="b" id="hol">วันหยุดพิเศษ (${hol.length})</button><button class="b" id="people">ลำดับและเงื่อนไขผู้ขึ้นเวร</button><button class="b" id="btnprint">🖨 พิมพ์ / PDF</button>
        ${locked ? '' : p.status === 'approved' ? '<button class="b p" id="save">บันทึกการแก้ไข</button>' : '<button class="b" id="save">บันทึกร่าง</button><button class="b p" id="submit">บันทึกและส่งอนุมัติ</button>'}
        ${boss() && p.status === 'pending' ? '<button class="b p" id="approve">✓ อนุมัติ</button><button class="b r" id="reject">ตีกลับ</button>' : ''}
        ${boss() && p.status === 'approved' ? `<button class="b" id="lock">${locked ? '🔓 ปลดล็อก' : '🔒 ล็อกตาราง'}</button>` : ''}
      </div>
      ${type === 'rider' && !locked ? '<p class="muted">แตะช่องว่างเพื่อใส่เวร ร • ช่องที่ชนกับเวรบ่ายในตารางปกติจะใส่ไม่ได้</p>' : locked ? '' : '<p class="muted">กดค้างที่เวรแล้วลากไปวางช่องอื่นได้ • แตะช่องว่างเพื่อเพิ่ม • แตะเวรเพื่อลบ/เปลี่ยน</p>'}
      ${grid({ days, shifts: ui.draft, ghost, type, edit: !locked })}`;
    bindMonth(el); bindSeg(el);
    const dirty = () => { ui.dirty = true; const sc = $('.scroll', el), x = sc.scrollLeft, y = sc.scrollTop; render(); const n = $('.scroll'); n.scrollLeft = x; n.scrollTop = y; };
    const normalDay = d => S.shifts.filter(s => s.type === 'normal' && s.date === d);
    const why = (uid, s) => {
      const pool = type === 'rider' ? ui.draft.concat(normalDay(s.date)) : ui.draft.concat(ghost.filter(g => g.type === 'normal'));
      return Scheduler.conflict(pool, S.config.slots, uid, s);
    };
    const place = (s, uid, date) => {
      const u = user(uid), probe = { ...s, uid, date };
      if (s.group !== 'any' && type === 'normal' && u.group !== s.group && !confirm(`${u.name} อยู่กลุ่ม ${GROUPS[u.group]} แต่เวรนี้เป็นของกลุ่ม ${GROUPS[s.group]} ยืนยันหรือไม่`)) return false;
      const others = ui.draft.filter(x => x !== s && x.id !== s.id);
      const pool = type === 'rider' ? others.concat(normalDay(date)) : others;
      const c = Scheduler.conflict(pool, S.config.slots, uid, probe);
      if (c) { if (type === 'rider' || c.startsWith('เวลา')) { toast(c, true); return false; } if (!confirm(c + ' ยืนยันจัดต่อหรือไม่')) return false; }
      Object.assign(s, { uid, date }); return true;
    };
    if ($('#end')) $('#end').onchange = e => { ui.end = e.target.value || ui.end; ui.draft = ui.draft.filter(s => s.date <= ui.end); dirty(); };
    if ($('#auto')) $('#auto').onclick = () => {
      if (ui.draft.length && !confirm('จัดใหม่จะแทนที่เวรในตารางทั้งหมด ต้องการทำต่อหรือไม่')) return;
      const covered = ghost.filter(s => s.date >= days[0]).map(s => s.date).sort().pop();
      const start = covered ? Scheduler.addDays(covered, 1) : days[0];
      const history = S.shifts.filter(s => s.type === 'normal' && s.date < start);
      const r = Scheduler.auto({ users: S.users, slots: S.config.slots, holidays: S.config.holidays, history, start, end: ui.end, month: ui.month });
      ui.draft = r.shifts.map((s, i) => ({ ...s, id: 'new' + Date.now() + i, type: 'normal', period: ui.month }));
      dirty();
      if (r.warnings.length) modal(`<h3>จัดได้ไม่ครบ</h3>${r.warnings.map(esc).join('<br>')}`); else toast('จัดเวรเรียบร้อย ตรวจแล้วกดบันทึกนะคร้าบ');
    };
    if ($('#clear')) $('#clear').onclick = () => { if (confirm('ลบเวรทั้งหมดในตารางนี้ (ยังไม่มีผลจนกว่าจะกดบันทึก)')) { ui.draft = []; dirty(); } };
    const save = submit => act('saveSchedule', { type, period: ui.month, endDate: ui.end, submit, shifts: ui.draft.map(s => ({ id: s.id, date: s.date, code: s.code, group: s.group, uid: s.uid })) }, submit ? 'ส่งให้หัวหน้าอนุมัติแล้ว' : 'บันทึกแล้ว').then(ok => { if (ok) { ui.dirty = false; ui.draft = null; render(); } });
    if ($('#save')) $('#save').onclick = () => save(false);
    if ($('#submit')) $('#submit').onclick = () => { if (confirm('ส่งตารางนี้ให้หัวหน้าอนุมัติ')) save(true); };
    const decide = approve => {
      if (ui.dirty) return toast('กรุณาบันทึกการแก้ไขก่อน', true);
      if (confirm(approve ? 'อนุมัติตารางนี้เป็นตารางตั้งต้น' : 'ตีกลับให้ผู้จัดเวรแก้ไข')) act('approve', { type, period: ui.month, approve }, 'เรียบร้อย').then(() => { ui.draft = null; render(); });
    };
    if ($('#approve')) $('#approve').onclick = () => decide(true);
    if ($('#reject')) $('#reject').onclick = () => decide(false);
    if ($('#lock')) $('#lock').onclick = () => { if (ui.dirty) return toast('กรุณาบันทึกการแก้ไขก่อน', true); act('setLock', { type, period: ui.month, unlocked: locked }, 'เรียบร้อย').then(() => { ui.draft = null; render(); }); };
    $('#hol').onclick = () => holidayModal();
    $('#people').onclick = () => peopleModal();
    $('#btnprint').onclick = () => { if (ui.dirty) return toast('กรุณาบันทึกก่อนพิมพ์', true); Print.scheduleDialog(type, ui.month); };
    if (locked) return bindChips(el, ui.draft.concat(ghost), true);

    const find = id => ui.draft.find(s => s.id === id);
    $$('[data-cell]', el).forEach(td => td.onclick = e => {
      const [uid, date] = td.dataset.cell.split('|'), u = user(uid);
      const chipEl = e.target.closest('[data-shift]');
      if (chipEl) {
        const s = find(chipEl.dataset.shift); if (!s) return;
        const others = S.users.filter(x => x.active && x.canShift && (s.group === 'any' || x.group === s.group)).sort((a, b) => a.order - b.order);
        const box = modal(`<h3>${chip(s)} ${thDate(date)}</h3><label class="f">ผู้ขึ้นเวร<select id="who2">${others.map(x => `<option value="${x.id}" ${x.id === s.uid ? 'selected' : ''}>${esc(x.name)}${why(x.id, s) && x.id !== s.uid ? ' (ชน)' : ''}</option>`).join('')}</select></label><button class="b r" id="del">ลบเวรนี้</button>`);
        $('#who2', box).onchange = ev => { if (place(s, ev.target.value, s.date)) { closeModal(); dirty(); } };
        $('#del', box).onclick = () => { ui.draft = ui.draft.filter(x => x !== s); closeModal(); dirty(); };
        return;
      }
      const choices = type === 'rider' ? [{ code: 'ร', group: 'any' }] : S.config.slots.filter(x => x.group === u.group);
      const add = c => {
        const s = { id: 'new' + Date.now(), type, period: ui.month, code: c.code, group: c.group, uid, date };
        if (place(s, uid, date)) { ui.draft.push(s); closeModal(); dirty(); }
      };
      if (type === 'rider') return add(choices[0]);
      const box = modal(`<h3>เพิ่มเวร ${thDate(date)}</h3><p>${esc(u.name)}</p><div class="row">${choices.map((c, i) => `<button class="b p" data-i="${i}"><b class="sc">${esc(c.code)}</b></button>`).join('')}</div>`);
      $$('[data-i]', box).forEach(b => b.onclick = () => add(choices[+b.dataset.i]));
    });
    dragDrop(el, (id, uid, date) => { const s = find(id); if (s && (s.uid !== uid || s.date !== date) && place(s, uid, date)) dirty(); });
  }

  /** ลากวางได้ทั้งเมาส์และนิ้ว (นิ้วต้องกดค้าง) */
  function dragDrop(root, onDrop) {
    $$('.edit [data-cell] [data-shift]', root).forEach(c => {
      c.addEventListener('contextmenu', e => e.preventDefault());
      c.addEventListener('pointerdown', down => {
        if (down.button > 0) return;
        const touch = down.pointerType !== 'mouse'; let ghost = null, over = null, timer = null, moved = false;
        const begin = (x, y) => { ghost = c.cloneNode(true); ghost.classList.add('ghost'); document.body.appendChild(ghost); at(x, y); c.classList.add('gone'); if (navigator.vibrate) navigator.vibrate(20); };
        const at = (x, y) => { ghost.style.left = x + 'px'; ghost.style.top = y + 'px'; if (over) over.classList.remove('drop'); over = document.elementFromPoint(x, y)?.closest('[data-cell]'); if (over) over.classList.add('drop'); };
        const scrollStop = e => { if (ghost) e.preventDefault(); };
        const move = e => {
          const far = Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 8;
          if (ghost) return at(e.clientX, e.clientY);
          if (far) { moved = true; if (touch) clearTimeout(timer); else begin(e.clientX, e.clientY); }
        };
        const end = e => {
          clearTimeout(timer);
          window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); document.removeEventListener('touchmove', scrollStop);
          if (!ghost) return;
          ghost.remove(); c.classList.remove('gone');
          if (over) over.classList.remove('drop');
          const swallow = ev => { ev.stopPropagation(); ev.preventDefault(); };
          window.addEventListener('click', swallow, true); setTimeout(() => window.removeEventListener('click', swallow, true), 80);
          if (e.type === 'pointerup' && over) { const [uid, date] = over.dataset.cell.split('|'); onDrop(c.dataset.shift, uid, date); }
        };
        if (touch) timer = setTimeout(() => { if (!moved) begin(down.clientX, down.clientY); }, 350);
        c.releasePointerCapture?.(down.pointerId);
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
        document.addEventListener('touchmove', scrollStop, { passive: false });
      });
    });
  }

  function holidayModal() {
    const list = S.config.holidays.slice().sort((a, b) => a.date.localeCompare(b.date));
    const box = modal(`<h3>วันหยุดพิเศษ / นักขัตฤกษ์</h3><div class="list">${list.filter(h => h.date >= ui.month + '-01').slice(0, 30).map(h => `<div class="item">${thDate(h.date)} — ${esc(h.name)}<button class="b r" data-del="${h.date}">ลบ</button></div>`).join('') || '<span class="muted">ยังไม่มี</span>'}</div>
      <div class="row" style="margin-top:10px">${dmy('id="hd"', ui.month + '-01')}<input id="hn" placeholder="ชื่อวันหยุด"><button class="b p" id="ha">เพิ่ม</button></div>`);
    const save = value => act('saveConfig', { key: 'holidays', value }, 'บันทึกวันหยุดแล้ว').then(holidayModal);
    $('#ha', box).onclick = () => { const date = $('#hd', box).value; if (date) save(S.config.holidays.filter(h => h.date !== date).concat({ date, name: $('#hn', box).value || 'วันหยุดพิเศษ' })); };
    $$('[data-del]', box).forEach(b => b.onclick = () => save(S.config.holidays.filter(h => h.date !== b.dataset.del)));
  }
  function peopleModal() {
    const codes = [...new Set(S.config.slots.filter(x => x.group !== 'any').map(x => x.code))].concat('ร');
    const list = S.users.filter(u => u.active).sort((a, b) => ['pharm', 'tech', 'staff'].indexOf(a.group) - ['pharm', 'tech', 'staff'].indexOf(b.group) || a.order - b.order);
    const box = modal(`<h3>ลำดับและเงื่อนไขผู้ขึ้นเวร</h3><p class="muted">ติ๊ก "ขึ้นเวร" และเลือกเวรที่รับได้ (ไม่เลือกเลย = ได้ทุกเวรของกลุ่ม)<br>สัดส่วน "อัตโนมัติ": คนที่รับได้ไม่ครบทุกเวรจะได้ตามคิวของเวรที่รับได้ ไม่เกลี่ยให้เท่าคนอื่น</p><div class="list">${list.map(u => `<div class="item" data-u="${u.id}"><span><button class="b" data-mv="-1">▲</button> <button class="b" data-mv="1">▼</button> ${esc(u.name)} <small class="muted">${GROUPS[u.group]}</small></span>
      <span class="row"><label><input type="checkbox" data-can ${u.canShift ? 'checked' : ''}> ขึ้นเวร</label>${codes.filter(c => c === 'ร' || S.config.slots.some(x => x.code === c && x.group === u.group)).map(c => `<label><input type="checkbox" data-code="${c}" ${u.allow && u.allow.split(',').includes(c) ? 'checked' : ''}><b class="sc">${c}</b></label>`).join('')}<label>สัดส่วน <select data-quota>${[['', 'อัตโนมัติ'], ['100', '100%'], ['75', '75%'], ['50', '50%'], ['25', '25%']].map(([v, t]) => `<option value="${v}" ${String(u.quota || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></span></div>`).join('')}</div>`);
    $$('[data-u]', box).forEach(row => {
      const u = user(row.dataset.u);
      $$('input,select', row).forEach(i => i.onchange = async () => {
        u.canShift = $('[data-can]', row).checked; u.allow = $$('[data-code]:checked', row).map(x => x.dataset.code).join(',');
        u.quota = $('[data-quota]', row).value;
        try { await api('saveShiftRules', { uid: u.id, canShift: u.canShift, allow: u.allow, quota: u.quota }, true); toast('บันทึกแล้ว'); } catch (e) { toast(e.message, true); }
      });
      $$('[data-mv]', row).forEach(b => b.onclick = async () => {
        const same = list.filter(x => x.group === u.group), i = same.indexOf(u), j = i + +b.dataset.mv;
        if (j < 0 || j >= same.length) return;
        [same[i], same[j]] = [same[j], same[i]];
        const all = ['pharm', 'tech', 'staff'].flatMap(g => g === u.group ? same : list.filter(x => x.group === g));
        try { await api('saveOrder', { ids: all.map(x => x.id) }); await load(); peopleModal(); } catch (e) { toast(e.message, true); }
      });
    });
  }

  /* ---------- เบิก OT ---------- */
  function ot(el) {
    const list = S.shifts.filter(s => published(s) && s.date.slice(0, 7) === ui.month);
    const special = list.filter(s => mult(s) > 1);
    const unlocked = S.periods.some(p => p.key.endsWith(ui.month) && p.unlocked);
    const block = (set, title) => `<div class="card"><h3>${title}</h3><div class="row"><button class="b p" data-p="summary" data-s="${set}">1. ใบสรุปตารางเวรส่งการเงิน (4 ชุด)</button><button class="b p" data-p="pay" data-s="${set}">2. ใบเบิกเงิน OT (F14)</button><button class="b p" data-p="person" data-s="${set}">3. ใบสรุปรายบุคคล</button></div></div>`;
    el.innerHTML = `<div class="row between"><h2>เอกสารเบิกเงิน OT</h2>${monthPicker()}</div>
      <div class="card"><button class="b" id="senior">ตั้งลำดับตามอายุงาน (ใช้ในใบเบิกเงิน OT)</button></div>
      <div class="card">${S.today > lastDay(ui.month) ? (unlocked ? '⚠️ มีตารางที่ยังปลดล็อกอยู่' : '🔒 เดือนนี้ปิดแล้ว ใช้ตารางปัจจุบัน ณ สิ้นเดือน') : '⚠️ เดือนนี้ยังไม่สิ้นสุด ตัวเลขอาจเปลี่ยนได้'}
      <br>เวรที่อนุมัติแล้ว ${list.length} เวร • เวรค่าแรงพิเศษ ${special.length} เวร</div>
      ${block(1, special.length ? 'ชุดที่ 1 — ค่าแรงปกติ (1 เท่า)' : 'เอกสารประจำเดือน')}${special.length ? block(2, 'ชุดที่ 2 — ส่วนค่าแรงที่เพิ่ม') : ''}
      <p class="muted">กดแล้วเลือกปลายทางเป็น "บันทึกเป็น PDF" ขนาดกระดาษตามที่ระบุ และสเกล 100%</p>
      <div class="card"><h3>วันค่าแรงพิเศษ (ปีใหม่ สงกรานต์)</h3><p class="muted">รหัสเวร * = ทุกเวรในวันนั้น</p><div id="m"></div></div>`;
    bindMonth(el); multiplierEditor($('#m', el));
    $$('[data-p]', el).forEach(b => b.onclick = () => Print[b.dataset.p](ui.month, +b.dataset.s));
    $('#senior', el).onclick = seniorityDialog;
  }

  /** กดค้างที่รายการแล้วลากสลับลำดับ (ภายในกลุ่มเดียวกัน) ปัดผ่านเฉย ๆ ยังเลื่อนหน้าได้ */
  let dragging = false;
  document.addEventListener('touchmove', e => { if (dragging) e.preventDefault(); }, { passive: false });
  function sortable(root, scroller, onDrop) {
    $$('.drag', root).forEach(row => {
      row.oncontextmenu = e => e.preventDefault();
      row.onpointerdown = e => {
        if (e.button || e.target.closest('button') || dragging) return;
        const list = row.parentElement, x0 = e.clientX, y0 = e.clientY, before = $$('.drag', list).map(x => x.dataset.id).join();
        const start = () => { dragging = true; row.classList.add('moving'); if (navigator.vibrate) navigator.vibrate(30); };
        const timer = setTimeout(start, e.pointerType === 'mouse' ? 150 : 350);
        const mid = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
        const move = ev => {
          if (!dragging) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { if (e.pointerType === 'mouse') { clearTimeout(timer); start(); } else end(); } return; }
          const box = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
          const step = ev.clientY < box.top + 60 ? -12 : ev.clientY > box.bottom - 60 ? 12 : 0;
          if (step) scroller ? scroller.scrollTop += step : window.scrollBy(0, step);
          while (row.previousElementSibling && ev.clientY < mid(row.previousElementSibling)) list.insertBefore(row.previousElementSibling, row.nextElementSibling);
          while (row.nextElementSibling && ev.clientY > mid(row.nextElementSibling)) list.insertBefore(row.nextElementSibling, row);
          $$('.no', list).forEach((n, i) => n.textContent = i + 1 + '.');
        };
        const end = () => {
          clearTimeout(timer);
          window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
          if (!dragging) return;
          dragging = false; row.classList.remove('moving');
          const ids = $$('.drag', list).map(x => x.dataset.id);
          if (ids.join() !== before) onDrop(list.dataset.g, ids);
        };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
      };
    });
  }

  /** ลำดับอายุงาน ใช้เรียงชื่อในใบเบิกเงิน OT (F14) แยกกลุ่มข้าราชการ/ลูกจ้าง */
  function seniorityList() {
    const saved = S.config.seniority || [], pos = u => { const i = saved.indexOf(u.id); return i < 0 ? 1e6 + (Number(u.order) || 0) : i; };
    return S.users.filter(u => u.active && u.canShift).sort((a, b) => pos(a) - pos(b));
  }
  function seniorityDialog() {
    const groups = { gov: [], emp: [] };
    seniorityList().forEach(u => (groups[u.otGroup] || groups.emp).push(u));
    const m = modal('<h3>ลำดับตามอายุงาน</h3><p class="muted">กดค้างที่ชื่อแล้วลากสลับลำดับ บนสุด = อายุงานมากที่สุด (ใช้ในใบเบิกเงิน OT เท่านั้น)</p><div id="sl"></div><button class="b p big" id="ss">บันทึกลำดับ</button>');
    const draw = () => {
      $('#sl', m).innerHTML = [['gov', 'ข้าราชการ'], ['emp', 'ลูกจ้าง']].map(([g, t]) => `<h4>${t}</h4><div class="list" data-g="${g}">${groups[g].map((u, i) => `<div class="item drag" data-id="${esc(u.id)}"><span><b class="no">${i + 1}.</b> ${esc(u.name)}</span><span class="grip">≡</span></div>`).join('')}</div>`).join('');
      sortable($('#sl', m), m, (g, ids) => groups[g].sort((a, b) => ids.indexOf(String(a.id)) - ids.indexOf(String(b.id))));
    };
    draw();
    $('#ss', m).onclick = () => act('saveConfig', { key: 'seniority', value: groups.gov.concat(groups.emp).map(u => u.id) }, 'บันทึกลำดับแล้ว');
  }

  /* ---------- บัญชีของฉัน ---------- */
  function account(el) {
    const me = S.me;
    el.innerHTML = `<h2>บัญชีของฉัน</h2><div class="grid2"><div class="card" id="pf"><h3>${esc(me.name)}</h3><p class="muted">${esc(me.position)} • ${esc(me.username)}</p>
      <label class="f">เบอร์โทร<input name="phone" inputmode="tel" value="${esc(me.phone)}"></label><label class="f">เงินเดือนปัจจุบัน (บาท)<input name="salary" type="number" value="${esc(me.salary)}"></label>
      ${boss() ? `<label class="f">ลายเซ็นอิเล็กทรอนิกส์ (รูปพื้นขาวหรือโปร่งใส)<input type="file" accept="image/*" id="sig"></label>${me.signature ? `<img src="${esc(me.signature)}" style="max-height:60px;border:1px dashed #ccc" alt="ลายเซ็น">` : ''}` : ''}
      <p><button class="b p" id="sp">บันทึก</button></p></div>
      <div class="card" id="pw"><h3>เปลี่ยนรหัสผ่าน</h3><label class="f">รหัสผ่านเดิม<input type="password" name="oldPassword"></label><label class="f">รหัสผ่านใหม่ (6 ตัวขึ้นไป)<input type="password" name="password"></label><label class="f">ยืนยันรหัสผ่านใหม่<input type="password" name="confirm"></label><button class="b p" id="cp">เปลี่ยนรหัส</button></div>
      <div class="card"><h3>LINE</h3><p>${me.line ? '✅ ผูกบัญชี LINE แล้ว' : '❌ ยังไม่ได้ผูก'}</p><div class="row">${CONFIG.LIFF_ID ? `<button class="b" id="bind" style="background:#06c755;color:#fff">${me.line ? 'ผูกใหม่กับ LINE นี้' : 'ผูกบัญชี LINE'}</button>` : ''}${me.line ? '<button class="b r" id="unbind">ยกเลิกการผูก</button>' : ''}<button class="b r" id="out">ออกจากระบบ</button></div></div></div>`;
    let signature = null;
    if ($('#sig')) $('#sig').onchange = e => {
      const img = new Image();
      img.onload = () => { const k = Math.min(1, 360 / img.width, 140 / img.height), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); signature = c.toDataURL('image/png'); toast('เลือกรูปแล้ว กดบันทึก'); };
      img.src = URL.createObjectURL(e.target.files[0]);
    };
    $('#sp').onclick = () => { const d = formData($('#pf')); delete d.undefined; act('saveAccount', { phone: d.phone, salary: d.salary, signature }, 'บันทึกแล้ว'); };
    $('#cp').onclick = () => { const d = formData($('#pw')); if (d.password !== d.confirm) return toast('รหัสใหม่ไม่ตรงกัน', true); act('changePassword', d, 'เปลี่ยนรหัสผ่านแล้ว'); };
    if ($('#bind')) $('#bind').onclick = () => idToken ? act('bindLine', { idToken }, 'ผูกบัญชีแล้ว') : lineLogin();
    if ($('#unbind')) $('#unbind').onclick = () => { if (confirm('ยกเลิกการผูก LINE')) act('unbindLine', {}, 'ยกเลิกแล้ว'); };
    $('#out').onclick = async () => { try { await api('logout'); } catch (e) {} token = null; store.set('token', null); store.set('linelogin', null); idToken = null; Object.assign(ui, { mode: 'full', history: 'mine', day: '', draft: null, dirty: false }); page = 'home'; loginPage(); };
  }

  /* ---------- ตั้งค่า ---------- */
  const select = (name, map, v) => `<select name="${name}">${Object.entries(map).map(([k, t]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  /* ตารางแก้ไขได้ เพิ่ม/ลบแถว */
  function editor(host, cols, rows, blank, onSave) {
    const draw = () => {
      host.innerHTML = `<div class="scroll"><table class="t"><thead><tr>${cols.map(c => `<th>${c[1]}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map((r, i) => `<tr data-i="${i}">${cols.map(c => `<td>${c[2](r[c[0]], c[0])}</td>`).join('')}<td><button class="b r" data-x="${i}">ลบ</button></td></tr>`).join('')}</tbody></table></div><div class="row" style="margin-top:8px"><button class="b" data-add>+ เพิ่ม</button><button class="b p" data-save>บันทึก</button></div>`;
      const read = () => $$('tr[data-i]', host).forEach(tr => Object.assign(rows[+tr.dataset.i], formData(tr)));
      $('[data-add]', host).onclick = () => { read(); rows.push({ ...blank }); draw(); };
      $$('[data-x]', host).forEach(b => b.onclick = () => { read(); rows.splice(+b.dataset.x, 1); draw(); });
      $('[data-save]', host).onclick = () => { read(); onSave(rows); };
    };
    draw();
  }
  function multiplierEditor(host) {
    const codes = { '*': 'ทุกเวร', ...Object.fromEntries(S.config.slots.map(x => [x.code, x.code])) };
    editor(host, [['date', 'วันที่', (v, n) => dmy(`name="${n}"`, v)], ['code', 'เวร', v => select('code', codes, v)], ['mult', 'กี่เท่า', v => select('mult', { '1.5': '1.5', '2': '2', '2.5': '2.5', '3': '3' }, v)]],
      S.config.multipliers.map(x => ({ ...x })), { date: '', code: '*', mult: '2' }, rows => act('saveConfig', { key: 'multipliers', value: rows.filter(r => r.date) }, 'บันทึกแล้ว'));
  }

  function settings(el) {
    const tabs = [['users', 'ผู้ใช้งาน'], ['slots', 'เวรและจำนวนคน'], ['rates', 'ค่าเวร / ค่าแรงพิเศษ'], ['signers', 'ผู้ลงนาม'], ['notify', 'แจ้งเตือน'], ['checkin', 'เช็กอิน'], ['line', 'เชื่อมต่อ LINE']];
    el.innerHTML = `<h2>ตั้งค่า</h2><div class="row" style="margin-bottom:10px">${seg('tab', tabs)}</div><div id="tabbody"></div>`;
    bindSeg(el);
    const body = $('#tabbody'), cfg = JSON.parse(JSON.stringify(S.config));
    const save = (key, value) => act('saveConfig', { key, value }, 'บันทึกแล้ว');
    const sel = select;
    const inp = (name, v, type = 'text', w = '') => `<input name="${name}" type="${type}" value="${esc(v)}" ${w ? `style="width:${w}"` : ''}>`;
    const chk = (name, v, label) => `<label><input type="checkbox" name="${name}" ${v ? 'checked' : ''}> ${label}</label>`;
    ({
      users() {
        const list = S.users.slice().sort((a, b) => a.order - b.order);
        const row = (u, i) => `<div class="item drag" data-id="${esc(u.id)}"><span class="info"><b><span class="no">${i + 1}.</span> ${esc(u.name)}</b><br><small class="muted">${esc(u.username)} • ${ROLES[u.role]} • ${OTG[u.otGroup]}${u.active ? '' : ' • ปิดใช้งาน'}${u.hasPassword ? '' : ' • ยังไม่ตั้งรหัส'}${u.line ? ' • LINE ✓' : ''}</small></span><button class="b" data-e="${u.id}">แก้ไข</button></div>`;
        body.innerHTML = `<div class="row" style="margin-bottom:8px"><button class="b p" id="new">+ เพิ่มผู้ใช้</button></div><p class="muted">กดค้างที่ชื่อแล้วลากเพื่อสลับลำดับในตารางเวร ระบบบันทึกให้ทันที</p><div id="ul-sort">${Object.keys(GROUPS).map(g => `<h4>${GROUPS[g]}</h4><div class="list" data-g="${g}">${list.filter(u => u.group === g).map(row).join('')}</div>`).join('')}</div>`;
        sortable($('#ul-sort', body), null, async () => {
          const ids = $$('#ul-sort .drag', body).map(x => x.dataset.id);
          try {
            await api('saveOrder', { ids });
            ids.forEach((id, i) => { const u = S.users.find(x => String(x.id) === id); if (u) u.order = i + 1; });
            toast('บันทึกลำดับแล้ว');
          } catch (e) { toast(e.message, true); await load(); }
        });
        const edit = u => {
          const f = (label, html) => `<label class="f">${label}${html}</label>`;
          const box = modal(`<h3>${u.id ? 'แก้ไข' : 'เพิ่ม'}ผู้ใช้</h3>${f('ชื่อผู้ใช้', inp('username', u.username))}${f('ชื่อ-สกุล', inp('name', u.name))}${f('ตำแหน่ง', inp('position', u.position))}
            ${f('สิทธิ์ใช้งาน', sel('role', ROLES, u.role))}${f('ตำแหน่งขึ้นเวร', sel('group', GROUPS, u.group))}${f('อัตราค่าเวรตามตำแหน่ง', sel('payClass', CLASSES, u.payClass))}${f('กลุ่มเบิก OT', sel('otGroup', OTG, u.otGroup))}
            ${f('เงินเดือน', inp('salary', u.salary, 'number'))}${f('เบอร์โทร', inp('phone', u.phone))}${f('ลำดับ', inp('order', u.order, 'number'))}${f(u.hasPassword ? 'ตั้งรหัสผ่านใหม่ (เว้นว่าง = ไม่เปลี่ยน)' : 'รหัสผ่านตั้งต้น', inp('password', ''))}
            <div class="row">${chk('canShift', u.canShift, 'ขึ้นเวร')}${chk('active', u.active, 'เปิดใช้งาน')}${u.line ? '<button class="b r" id="ul">ยกเลิกผูก LINE</button>' : ''}<button class="b p" id="su">บันทึก</button></div>`);
          $('#su', box).onclick = () => act('saveUser', { id: u.id, ...formData(box) }, 'บันทึกแล้ว');
          if ($('#ul', box)) $('#ul', box).onclick = () => act('unbindLine', { uid: u.id }, 'ยกเลิกแล้ว');
        };
        $$('[data-e]', body).forEach(b => b.onclick = () => edit(user(b.dataset.e)));
        $('#new').onclick = () => edit({ role: 'user', group: 'pharm', payClass: 'pharm', otGroup: 'gov', canShift: true, active: true, order: list.length + 1 });
      },
      slots() {
        body.innerHTML = '<div class="card"><p class="muted">จำนวนคนต่อวันของแต่ละเวร เพิ่มเวรใหม่ได้ เช่น สบ 16:00-20:00</p><div id="e"></div></div><div class="card" id="g"></div>';
        const i = w => (v, n) => inp(n, v, 'text', w), num = (v, n) => inp(n, v, 'number', '60px');
        editor($('#e'), [['code', 'รหัสเวร', i('60px')], ['group', 'ตำแหน่ง', v => sel('group', { ...GROUPS, any: 'ทุกตำแหน่ง' }, v)], ['wd', 'จ-ศ', num], ['we', 'ส-อา', num], ['hol', 'นักขัตฤกษ์', num], ['start', 'เริ่ม', i('65px')], ['end', 'สิ้นสุด', i('65px')], ['hours', 'ชม.', num]],
          cfg.slots, { code: '', group: 'pharm', wd: 0, we: 0, hol: 0, start: '16:00', end: '20:00', hours: 4 },
          rows => {
            const ok = rows.every(r => r.code.trim() && /^\d\d:\d\d$/.test(r.start) && /^\d\d:\d\d$/.test(r.end));
            if (!ok) return toast('กรอกรหัสเวรและเวลาแบบ 16:00 ให้ครบ', true);
            save('slots', rows.map(r => ({ ...r, code: r.code.trim(), wd: +r.wd, we: +r.we, hol: +r.hol, hours: +r.hours })));
          });
        $('#g').innerHTML = `${chk('schedulerOT', cfg.general.schedulerOT, 'ให้ผู้จัดเวรพิมพ์เอกสารเบิก OT ได้ (จะเห็นเงินเดือนทุกคน)')}<p><button class="b p" id="sg">บันทึก</button></p>`;
        $('#sg').onclick = () => save('general', formData($('#g')));
      },
      rates() {
        body.innerHTML = `<div class="card" id="r"><h3>ค่าเวรต่อเวร (บาท)</h3><table class="t"><thead><tr><th>ตำแหน่ง</th><th>เวรปกติ 8 ชม.</th><th>ไรเดอร์ 4 ชม.</th></tr></thead><tbody>${Object.entries(CLASSES).map(([k, t]) => `<tr><td>${t}</td><td>${inp(k + '_full', cfg.rates[k].full, 'number', '100px')}</td><td>${inp(k + '_rider', cfg.rates[k].rider, 'number', '100px')}</td></tr>`).join('')}</tbody></table><p><button class="b p" id="sr">บันทึก</button></p></div>
          <div class="card"><h3>วันค่าแรงพิเศษ (ปีใหม่ สงกรานต์)</h3><p class="muted">รหัสเวร * = ทุกเวรในวันนั้น</p><div id="m"></div></div>`;
        $('#sr').onclick = () => { const d = formData($('#r')); save('rates', Object.fromEntries(Object.keys(CLASSES).map(k => [k, { full: +d[k + '_full'], rider: +d[k + '_rider'] }]))); };
        multiplierEditor($('#m'));
      },
      signers() {
        const forms = { sched: 'ตารางเวรปกติ', schedR: 'ตารางเวรไรเดอร์', sumN: 'ใบสรุปส่งการเงิน (ปกติ)', sumR: 'ใบสรุปส่งการเงิน (ไรเดอร์)', pay: 'ใบเบิกเงิน OT', person: 'ใบสรุปรายบุคคล' };
        body.innerHTML = Object.entries(forms).map(([k, t]) => `<div class="card"><h3>${t}</h3><div id="f_${k}"></div></div>`).join('');
        Object.keys(forms).forEach(k => editor($('#f_' + k), [['name', 'ชื่อ-สกุล', (v, n) => inp(n, v)], ['position', 'ตำแหน่ง', (v, n) => inp(n, v)], ['title', 'บทบาทในฟอร์ม', (v, n) => inp(n, v)]],
          cfg.signers[k], { name: '', position: '', title: '' }, rows => save('signers', { ...S.config.signers, [k]: rows })));
      },
      notify() {
        const n = cfg.notify;
        body.innerHTML = `<div class="card" id="n"><h3>การ์ดสรุปเวรประจำวัน (กลุ่มไลน์ MOPH Notify)</h3>${chk('dailyOn', n.dailyOn, 'เปิดใช้')} เวลา ${inp('dailyTime', n.dailyTime, 'time')}
          <h3 style="margin-top:14px">การ์ดเตือนเวรส่วนตัว (LINE OA)</h3>${chk('remindOn', n.remindOn, 'เปิดใช้')}<div class="row" style="margin-top:6px">${sel('remindMode', { days: 'เตือนล่วงหน้าเป็นวัน', hours: 'เตือนล่วงหน้าเป็นชั่วโมง', sameday: 'เตือนในวันเข้าเวร' }, n.remindMode)} จำนวนวัน ${inp('remindDays', n.remindDays, 'number', '70px')} จำนวนชั่วโมง ${inp('remindHours', n.remindHours, 'number', '70px')} เวลาส่ง ${inp('remindTime', n.remindTime, 'time')}</div>
          <h3 style="margin-top:14px">ตามคนที่ไม่กดรับทราบ (กลุ่มไลน์)</h3>${chk('escalateOn', n.escalateOn, 'เปิดใช้')} เวลา ${inp('escalateTime', n.escalateTime, 'time')}
          <p>${chk('tradeOn', n.tradeOn, 'แจ้งคำขอซื้อ/ขาย/แลกเวรทาง LINE ส่วนตัว (ใช้โควตาข้อความ)')}</p><button class="b p" id="sn">บันทึก</button></div>
          <div class="card"><h3>คำอวยพรท้ายการ์ด (บรรทัดละ 1 ข้อความ)</h3><textarea id="w" rows="8" style="width:100%">${esc(cfg.wishes.join('\n'))}</textarea><button class="b p" id="sw">บันทึกคำอวยพร</button></div>`;
        $('#sn').onclick = () => { const d = formData($('#n')); d.remindDays = +d.remindDays; d.remindHours = +d.remindHours; save('notify', d); };
        $('#sw').onclick = () => save('wishes', $('#w').value.split('\n').map(x => x.trim()).filter(Boolean));
      },
      checkin() {
        const c = cfg.checkin;
        body.innerHTML = `<div class="card" id="c"><h3>จุดเช็กอินเวรปกติ (ห้องยา)</h3><label class="f">ละติจูด${inp('lat', c.lat)}</label><label class="f">ลองจิจูด${inp('lng', c.lng)}</label><label class="f">รัศมี (เมตร)${inp('radius', c.radius, 'number')}</label><label class="f">เปิดให้เช็กอินก่อนเวลา (นาที)${inp('beforeMin', c.beforeMin, 'number')}</label>
          <div class="row"><button class="b" data-here="">📍 ใช้ตำแหน่งที่ยืนอยู่ (ห้องยา)</button></div>
          <h3 style="margin-top:14px">จุดเช็กอินเวรไรเดอร์ (คนละห้อง)</h3><label class="f">ละติจูด${inp('riderLat', c.riderLat || '')}</label><label class="f">ลองจิจูด${inp('riderLng', c.riderLng || '')}</label><label class="f">รัศมี (เมตร)${inp('riderRadius', c.riderRadius || 50, 'number')}</label>
          <div class="row"><button class="b" data-here="rider">📍 ใช้ตำแหน่งที่ยืนอยู่ (จุดไรเดอร์)</button><button class="b p" id="sc">บันทึก</button>${c.lat ? `<a class="b" target="_blank" href="https://maps.google.com/?q=${encodeURIComponent(c.lat + ',' + c.lng)}">ดูบนแผนที่</a>` : ''}</div></div>`;
        $$('[data-here]', body).forEach(b => b.onclick = async () => { try { const p = await position(); $(`[name=${b.dataset.here ? 'riderLat' : 'lat'}]`).value = p.latitude.toFixed(6); $(`[name=${b.dataset.here ? 'riderLng' : 'lng'}]`).value = p.longitude.toFixed(6); toast('ความแม่นยำ ±' + Math.round(p.accuracy) + ' ม. แล้วกดบันทึก'); } catch (e) { toast(e.message, true); } });
        $('#sc').onclick = () => { const d = formData($('#c')); save('checkin', { lat: d.lat.trim(), lng: d.lng.trim(), radius: +d.radius, beforeMin: +d.beforeMin, riderLat: d.riderLat.trim(), riderLng: d.riderLng.trim(), riderRadius: +d.riderRadius }); };
      },
      line() {
        if (S.me.role !== 'admin') { body.innerHTML = '<div class="card">เฉพาะแอดมิน</div>'; return; }
        const s = S.secrets || {}, base = s.LIFF_ID ? 'https://liff.line.me/' + s.LIFF_ID : s.WEB_URL;
        body.innerHTML = `<div class="card" id="k"><label class="f">ลิงก์หน้าเว็บ (GitHub Pages) ลงท้ายด้วย index.html${inp('WEB_URL', s.WEB_URL || location.origin + location.pathname)}</label><label class="f">LIFF ID${inp('LIFF_ID', s.LIFF_ID || CONFIG.LIFF_ID)}</label><label class="f">LINE Login Channel ID${inp('LINE_LOGIN_CHANNEL_ID', s.LINE_LOGIN_CHANNEL_ID)}</label>
          <label class="f">Messaging API Channel access token ${s.hasLineToken ? '(บันทึกแล้ว เว้นว่าง = ไม่เปลี่ยน)' : ''}${inp('LINE_TOKEN', '')}</label><label class="f">MOPH Notify client-key ${s.hasMoph ? '(บันทึกแล้ว)' : ''}${inp('MOPH_CLIENT', '')}</label><label class="f">MOPH Notify secret-key${inp('MOPH_SECRET', '')}</label>
          <div class="row"><button class="b p" id="sk">บันทึก</button><button class="b" data-test="line">ทดสอบส่งหาฉัน</button><button class="b" data-test="moph">ทดสอบส่งเข้ากลุ่ม</button></div></div>
          ${base ? `<div class="card"><h3>ลิงก์สำหรับริชเมนู</h3>${[['ดูตารางเวร', 'schedule'], ['ซื้อ ขาย แลกเวร', 'trade'], ['เช็กอินเข้าเวร', 'checkin']].map(([t, p]) => `<p><b>${t}</b><br><code style="word-break:break-all">${esc(base)}?p=${p}</code></p>`).join('')}</div>` : ''}`;
        $('#sk').onclick = () => act('saveSecrets', formData($('#k')), 'บันทึกแล้ว');
        $$('[data-test]').forEach(b => b.onclick = async () => {
          try {
            const r = await api('testNotify', { what: b.dataset.test });
            modal(`<h3>ผลการทดสอบส่ง LINE</h3><p style="white-space:pre-wrap;word-break:break-all;user-select:text">${esc(typeof r === 'string' ? r : 'ส่งแล้ว ตรวจใน LINE')}</p>`);
          } catch (e) { modal(`<h3>ส่งไม่สำเร็จ</h3><p style="white-space:pre-wrap;word-break:break-all;user-select:text">${esc(e.message)}</p>`); }
        });
      }
    })[ui.tab in { users: 1, slots: 1, rates: 1, signers: 1, notify: 1, checkin: 1, line: 1 } ? ui.tab : 'users']();
  }

  return { start, get S() { return S; }, ui, util: { seniorityList, dmy, esc, thMonth, thDate, thShort, slot, mult, rate, money, user, period, isOff, addMonth, lastDay, byTime, baselineShifts, modal, closeModal, toast, DOW, MONTHS } };
})();
