/* แบบฟอร์มพิมพ์ / บันทึก PDF (ฟอนต์ TH Sarabun New) */
const Print = (() => {
  const U = () => App.util;
  const S = () => App.S;
  const esc = v => U().esc(v);
  const HOSP = 'กลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค โรงพยาบาลพยัคฆภูมิพิสัย';
  const OTG = { gov: 'ข้าราชการ', emp: 'ลูกจ้าง' };

  function bahtText(n) {
    const d = ['ศูนย์','หนึ่ง','สอง','สาม','สี่','ห้า','หก','เจ็ด','แปด','เก้า'], p = ['','สิบ','ร้อย','พัน','หมื่น','แสน'];
    const read = x => {
      if (x >= 1e6) return read(Math.floor(x / 1e6)) + 'ล้าน' + (x % 1e6 ? read(x % 1e6) : '');
      const s = String(x); let out = '';
      for (let i = 0; i < s.length; i++) {
        const v = +s[i], pos = s.length - i - 1;
        if (!v) continue;
        if (pos === 1 && v === 1) out += 'สิบ';
        else if (pos === 1 && v === 2) out += 'ยี่สิบ';
        else if (pos === 0 && v === 1 && s.length > 1) out += 'เอ็ด';
        else out += d[v] + p[pos];
      }
      return out;
    };
    const satang = Math.round(n * 100), baht = Math.floor(satang / 100), st = satang % 100;
    return (baht ? read(baht) : 'ศูนย์') + 'บาท' + (st ? read(st) + 'สตางค์' : 'ถ้วน');
  }

  const loadScript = src => new Promise((ok, no) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('โหลดตัวสร้าง PDF ไม่ได้ (' + src + ')')); }; document.head.appendChild(s);
  });

  /** สร้างไฟล์ PDF เอง จึงไม่มีหัว/ท้ายกระดาษของเบราว์เซอร์ */
  async function savePdf(size, name) {
    const box = document.getElementById('print');
    const [w, h] = size === 'A4 landscape' ? [297, 210] : size === 'A4 portrait' ? [210, 297] : size.split(' ').map(parseFloat);
    const busy = document.getElementById('busy'); busy.hidden = false;
    try {
      await loadScript('lib/html2canvas-pro.min.js'); await loadScript('lib/jspdf.umd.min.js');
      box.classList.add('render'); box.style.width = w + 'mm';
      const pages = [...box.querySelectorAll('.page')];
      const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: [w, h], orientation: w > h ? 'l' : 'p', compress: true });
      for (let i = 0; i < pages.length; i++) {
        const canvas = await window.html2canvas(pages[i], { scale: 2.2, backgroundColor: '#ffffff', logging: false, windowWidth: 1600 });
        const ch = canvas.height * w / canvas.width, fit = Math.min(1, h / ch);
        if (i) pdf.addPage([w, h], w > h ? 'l' : 'p');
        pdf.addImage(canvas.toDataURL('image/jpeg', .92), 'JPEG', (w - w * fit) / 2, 0, w * fit, ch * fit, undefined, 'FAST');
      }
      pdf.save(name + '.pdf');
    } catch (e) { U().toast('สร้าง PDF ไม่สำเร็จ: ' + e.message, true); }
    finally { box.classList.remove('render'); box.style.width = ''; busy.hidden = true; }
  }

  async function run(html, size, name) {
    if (window.liff && liff.isInClient && liff.isInClient()) {
      U().toast('การพิมพ์ต้องเปิดในเบราว์เซอร์ กำลังเปิดให้...');
      return liff.openWindow({ url: location.origin + location.pathname, external: true });
    }
    let st = document.getElementById('pagesize');
    if (!st) { st = document.createElement('style'); st.id = 'pagesize'; document.head.appendChild(st); }
    st.textContent = `@page{size:${size};margin:0}`; // ขอบ 0 = ไม่มีหัวกระดาษของเบราว์เซอร์
    document.getElementById('print').innerHTML = html;
    await Promise.all([document.fonts.load('14pt THSarabun', 'ก1'), document.fonts.load('bold 14pt THSarabun', 'ก1')]);
    await Promise.all([...document.querySelectorAll('#print img')].map(i => i.decode().catch(() => {})));
    document.title = name; // ใช้เป็นชื่อไฟล์ PDF
    window.addEventListener('afterprint', () => { document.title = 'PharmShift'; }, { once: true });
    const m = U().modal(`<h3>${esc(name)}</h3><button class="b p big" id="pdf">ดาวน์โหลด PDF</button><p class="muted">ไฟล์ไม่มีวันเวลา เลขหน้า และลิงก์ ตอนสั่งพิมพ์จากไฟล์ให้เลือกขนาดกระดาษตามแบบฟอร์ม</p><button class="b big" id="prn">พิมพ์จากเบราว์เซอร์</button>`);
    m.querySelector('#pdf').onclick = () => savePdf(size, name);
    m.querySelector('#prn').onclick = () => window.print();
  }

  /* ลายเซ็นอิเล็กทรอนิกส์: ใส่เมื่อชื่อผู้ลงนามตรงกับผู้อนุมัติ */
  function sigOf(s, approverId) {
    const a = approverId && U().user(approverId);
    const key = n => String(n).replace(/^(นางสาว|น\.ส\.|นาง|นาย|ภก\.|ภญ\.)/, '').replace(/[\s์]/g, '');
    const sig = a && S().signatures && S().signatures[approverId];
    return sig && key(a.name) === key(s.name) ? `<img src="${esc(sig)}" alt="">` : '';
  }
  const signs = (list, approverId) => `<div class="signs">${list.map(s => `<div><div class="sigline">${sigOf(s, approverId)}</div>
    (ลงชื่อ)…………………………………<br>(${esc(s.name)})<br>${esc(s.position)}${s.title ? '<br>' + esc(s.title) : ''}</div>`).join('')}</div>`;
  const cols = list => `<colgroup>${list.map(w => `<col style="width:${(w / list.reduce((a, b) => a + b, 0) * 100).toFixed(3)}%">`).join('')}</colgroup>`;

  /* ----- ตารางเวร / ใบสรุปส่งการเงิน (A4 แนวนอน) ----- */
  function roster({ title, sub, days, shifts, people, signers, approver }) {
    const n = days.length;
    // คนมากย่อความสูงแถว ให้แต่ละแผ่นจบในหน้าเดียวพร้อมช่องลงนาม
    const row = Math.min(5.2, 132 / Math.max(people.length, 1)), fs = Math.min(11, row * 2.15).toFixed(1);
    const th = d => `<th class="${U().isOff(d) ? 'off' : ''}">${+d.slice(8)}</th>`;
    return `<div class="page roster"><div class="title">${title}<br>${sub}</div><table class="f" style="font-size:${fs}pt">
      ${cols([6, 48, 32].concat(days.map(() => 171 / n), [16]))}
      <thead><tr><th rowspan="2">ที่</th><th rowspan="2">ชื่อ-สกุล</th><th rowspan="2">ตำแหน่ง</th><th colspan="${n}">วันที่</th><th rowspan="2">หมายเหตุ</th></tr><tr>${days.map(th).join('')}</tr></thead>
      <tbody>${people.map((u, i) => `<tr style="height:${row.toFixed(2)}mm"><td>${i + 1}</td><td class="l">${esc(u.name)}</td><td class="l pos">${esc(u.position)}</td>${days.map(d => `<td class="${U().isOff(d) ? 'off' : ''}">${shifts.filter(s => s.uid === u.id && s.date === d).sort(U().byTime).map(s => esc(s.code)).join('/').replace(/^(.+\/.+)$/, '<span class="two">$1</span>')}</td>`).join('')}<td></td></tr>`).join('')}</tbody></table>
      ${signs(signers, approver)}</div>`;
  }
  const ordered = ids => [...new Set(ids)].map(U().user).sort((a, b) => ['pharm', 'tech', 'staff'].indexOf(a.group) - ['pharm', 'tech', 'staff'].indexOf(b.group) || a.order - b.order);
  /** เรียงตามอายุงาน (สำหรับใบเบิกเงิน OT) */
  const bySeniority = ids => {
    const rank = U().seniorityList().map(u => u.id), at = u => { const i = rank.indexOf(u.id); return i < 0 ? 1e6 : i; };
    return ordered(ids).sort((a, b) => at(a) - at(b));
  };
  const titleOf = (type, ym) => `ตารางเวร${type === 'rider' ? 'ไรเดอร์ (ส่งยาที่บ้าน) ' : ''}ปฏิบัติงานนอกเวลาราชการประจำเดือน ${U().thMonth(ym)}`;

  function scheduleDialog(type, ym) {
    const p = U().period(type, ym);
    const all = S().shifts.filter(s => s.type === type && (s.period === ym || (s.period < ym && s.date.slice(0, 7) === ym)));
    if (!all.length) return U().toast('ยังไม่มีเวรให้พิมพ์', true);
    const end = [p.endDate, U().lastDay(ym)].concat(all.map(s => s.date)).sort().pop();
    const box = U().modal(`<h3>พิมพ์ตารางเวร (3 แผ่น)</h3><label class="f">ข้อมูล<select id="pv"><option value="current">ตารางปัจจุบัน</option>${p.baseline ? '<option value="base">ตารางตั้งต้น</option>' : ''}</select></label>
      <label class="f">พิมพ์ถึงวันที่<br>${U().dmy(`id="pe" min="${U().lastDay(ym)}" max="${end}"`, end)}</label><button class="b p big" id="go">พิมพ์ / บันทึก PDF</button>`);
    box.querySelector('#go').onclick = () => {
      const to = box.querySelector('#pe').value || end;
      let shifts = box.querySelector('#pv').value === 'base' ? U().baselineShifts(type, ym) : all;
      shifts = shifts.filter(s => s.date <= to);
      const days = Scheduler.dates(ym + '-01', to);
      const signers = S().config.signers[type === 'rider' ? 'schedR' : 'sched'];
      const everyone = type === 'rider' ? shifts.map(s => s.uid) : shifts.map(s => s.uid).concat(S().users.filter(u => u.active && u.canShift).map(u => u.id));
      const people = ordered(everyone);
      const html = [['', people], ['gov', people.filter(u => u.otGroup === 'gov')], ['emp', people.filter(u => u.otGroup === 'emp')]].filter(x => x[1].length).map(([, list]) => roster({
        title: titleOf(type, ym), sub: 'ของส่วนราชการ ' + HOSP, days, shifts, people: list, signers, approver: p.approvedBy
      })).join('');
      U().closeModal(); run(html, 'A4 landscape', 'ตารางเวร ' + U().thMonth(ym));
    };
  }

  /** เวรที่ใช้เบิกในเดือนนั้น พร้อมจำนวนเงิน  set 1 = 1 เท่า, set 2 = เฉพาะส่วนเพิ่ม */
  function otShifts(ym, set) {
    const ok = new Set(S().periods.filter(p => p.status === 'approved').map(p => p.key));
    return S().shifts.filter(s => s.date.slice(0, 7) === ym && ok.has(s.type + '|' + s.period))
      .map(s => ({ ...s, factor: set === 2 ? U().mult(s) - 1 : 1 }))
      .filter(s => s.factor > 0).map(s => ({ ...s, amount: U().rate(U().user(s.uid), s) * s.factor })).sort(U().byTime);
  }
  const note = set => set === 2 ? ' (ค่าตอบแทนส่วนที่เพิ่มในวันค่าแรงพิเศษ)' : '';
  const approverOf = (ym, type) => U().period(type, ym).approvedBy;

  function summary(ym, set) {
    const all = otShifts(ym, set); let html = '';
    ['normal', 'rider'].forEach(type => ['gov', 'emp'].forEach(g => {
      const shifts = all.filter(s => s.type === type && U().user(s.uid).otGroup === g);
      if (!shifts.length) return;
      const days = Scheduler.dates(ym + '-01', U().lastDay(ym));
      html += roster({ title: titleOf(type, ym) + note(set), sub: 'ของส่วนราชการ ' + HOSP, days, shifts, people: ordered(shifts.map(s => s.uid)), signers: S().config.signers[type === 'rider' ? 'sumR' : 'sumN'], approver: approverOf(ym, type) });
    }));
    if (!html) return U().toast('ไม่มีเวรที่อนุมัติแล้วในเดือนนี้', true);
    run(html, 'A4 landscape', 'ใบสรุปตารางเวรส่งการเงิน ' + U().thMonth(ym));
  }

  /* ----- ใบเบิกเงิน OT กระดาษ F14 (35.56 x 21.59 ซม.) แนวนอน ----- */
  const baht = n => Number(n).toLocaleString('th-TH', { maximumFractionDigits: 2 });
  const hhmm = t => t.replace(':', '.');
  const PER_PAGE = 11, LAST_PAGE = 8; // จำนวนคนต่อหน้า / หน้าสุดท้ายที่ต้องเหลือที่ให้ยอดรวมและลายเซ็น
  function paginate(list) {
    const pages = []; let i = 0;
    while (list.length - i > LAST_PAGE) {
      const take = Math.min(PER_PAGE, list.length - i - 1);
      pages.push(list.slice(i, i + take)); i += take;
    }
    pages.push(list.slice(i));
    return pages;
  }
  function pay(ym, set) {
    const all = otShifts(ym, set);
    const days = Scheduler.dates(ym + '-01', U().lastDay(ym)), n = days.length;
    const sheets = [];
    ['gov', 'emp'].forEach(g => {
      const shifts = all.filter(s => U().user(s.uid).otGroup === g);
      let ids = shifts.map(s => s.uid);
      if (set === 1) ids = ids.concat(U().baselineShifts('normal', ym).concat(U().baselineShifts('rider', ym)).filter(s => s.date.slice(0, 7) === ym && U().user(s.uid).otGroup === g).map(s => s.uid));
      const people = bySeniority(ids);
      if (!people.length) return;
      let total = 0, no = 0;
      const rows = people.map(u => {
        const mine = shifts.filter(s => s.uid === u.id);
        const sum = mine.reduce((a, s) => a + s.amount, 0); total += sum;
        const off = mine.filter(s => U().isOff(s.date)).length;
        const r = S().config.rates[u.payClass] || {};
        const cell = d => {
          const list = mine.filter(s => s.date === d);
          return list.length ? `<div class="vtbox"><div class="vt" style="${list.length > 2 ? 'font-size:6pt' : ''}">${list.map(s => `<i>${hhmm(U().slot(s).start)}-${hhmm(U().slot(s).end)}</i>`).join('')}</div></div>` : '';
        };
        return `<tr class="p"><td>${++no}</td><td class="l">${esc(u.name)}</td><td>${u.salary ? baht(u.salary) : ''}</td><td>${r.full || ''}</td>
          ${days.map(d => `<td class="t ${U().isOff(d) ? 'off' : ''}">${cell(d)}</td>`).join('')}
          <td>${mine.length - off || ''}</td><td>${off || ''}</td><td>${mine.reduce((a, s) => a + U().slot(s).hours, 0) || ''}</td><td>${sum ? baht(sum) : '-'}</td><td></td><td>${sum ? '' : '-'}</td><td></td></tr>`;
      });
      const head = `<div class="title">หลักฐานการจ่ายเงินตอบแทนนอกเวลาราชการ${note(set)}<br>ชื่อ ส่วนราชการ โรงพยาบาลพยัคฆภูมิพิสัย ประจำเดือน ${U().MONTHS[+ym.slice(5) - 1]} พ.ศ. ${+ym.slice(0, 4) + 543}<br>เบิกตามฎีกาที่..........................................ลงวันที่...........เดือน.....................................พ.ศ................</div>`;
      const thead = `${cols([7, 53, 16, 18].concat(days.map(() => 167 / n), [11, 11, 11, 16, 13, 19, 16]))}
        <thead><tr><th rowspan="2">ที่</th><th rowspan="2">ชื่อ-สกุล</th><th rowspan="2">อัตรา<br>เงินเดือน</th><th rowspan="2">อัตรา<br>ค่า<br>ตอบแทน</th><th colspan="${n}">วันที่และเวลา(น.)ที่ปฏิบัติงานนอกเวลา</th><th colspan="3">รวมเวลาปฏิบัติงาน</th><th rowspan="2">จำนวน<br>เงิน</th><th rowspan="2">ว/ด/ป</th><th rowspan="2">ลายมือชื่อ<br>ผู้รับเงิน</th><th rowspan="2">หมายเหตุ</th></tr>
        <tr>${days.map(d => `<th class="${U().isOff(d) ? 'off' : ''}">${+d.slice(8)}</th>`).join('')}<th class="sm">วัน<br>ปกติ</th><th class="sm">วัน<br>หยุด</th><th class="sm">ชั่ว<br>โมง</th></tr></thead>`;
      const foot = `<tr class="total"><td></td><td class="l" colspan="${n + 3}">รวมจ่ายเงินทั้งสิ้น (ตัวอักษร) (${bahtText(total)})</td><td class="box" colspan="3">รวมเป็นเงิน</td><td class="box">${baht(total)}</td><td class="box" colspan="3">บาท</td></tr>`;
      const sign = s => `<div><div class="sigline">${sigOf(s, approverOf(ym, 'normal'))}</div>ลงชื่อ ............................................${esc(s.title)}<div class="pname">(${esc(s.name)})<br>${esc(s.position)}</div></div>`;
      const pages = paginate(rows);
      pages.forEach((chunk, i) => {
        const last = i === pages.length - 1;
        sheets.push(`<div class="page pay">${head}<table class="f">${thead}<tbody>${chunk.join('')}${last ? foot : ''}</tbody></table>${last ? `<div class="cert">ขอรับรองว่าผู้มีรายชื่อข้างต้นปฏิบัติงานนอกเวลาราชการจริง</div><div class="paysigns">${S().config.signers.pay.map(sign).join('')}</div>` : ''}</div>`);
      });
    });
    if (!sheets.length) return U().toast('ไม่มีข้อมูลเบิกในเดือนนี้', true);
    run(sheets.join(''), '355.6mm 215.9mm', 'ใบเบิกเงิน OT ' + U().thMonth(ym));
  }

  /* ----- ใบสรุปรายบุคคล A4 แนวตั้ง ----- */
  function person(ym, set) {
    const all = otShifts(ym, set), PER = 28;
    const html = ordered(all.map(s => s.uid)).map(u => {
      const mine = all.filter(s => s.uid === u.id), total = mine.reduce((a, s) => a + s.amount, 0);
      const pages = Math.max(1, Math.ceil(mine.length / PER));
      return Array.from({ length: pages }, (_, p) => {
        const last = p === pages - 1;
        return `<div class="page person"><div class="title">รายละเอียดแบบบันทึกการขอเบิกจ่ายเงินค่าปฏิบัติงานนอกเวลาราชการ</div>
        <div class="law">ตามระเบียบกระทรวงสาธารณสุขว่าด้วยการจ่ายเงินค่าปฏิบัตงานนอกเวลาราชการ&nbsp; พ.ศ. 2566</div>
        <div class="owner">ของ ${esc(u.name)} ตำแหน่ง ${esc(u.position)} อัตราเงินเดือน ${u.salary ? U().money(u.salary) : '……………'} บาท</div>
        <table class="f">${cols([11, 36, 56, 35, 47])}
        <thead><tr><th>ที่</th><th>วัน-เดือน-ปี</th><th>เวลา</th><th>เบิกเวรละ</th><th>หมายเหตุ</th></tr></thead>
        <tbody>${mine.slice(p * PER, (p + 1) * PER).map((s, i) => `<tr><td>${p * PER + i + 1}</td><td>${U().thShort(s.date)}</td><td>${hhmm(U().slot(s).start)}-${hhmm(U().slot(s).end)}น.</td><td>${baht(s.amount)}</td><td>${esc(s.code)}</td></tr>`).join('')}</tbody></table>
        ${last ? `<div class="sum"><span>รวม</span><span>${mine.length}</span><span>เวร</span><span>คิดเป็น</span><span>${mine.reduce((a, s) => a + U().slot(s).hours, 0)}</span><span>ชั่วโมง</span>
          <span>รวมเป็นเงิน</span><span>${U().money(total)}&nbsp; บาท</span><span class="money">( ${bahtText(total)} )</span></div>
        <div class="psign">${S().config.signers.person.map(s => `<div class="sigline">${sigOf(s, approverOf(ym, 'normal'))}</div>(${esc(s.name)})<br>${esc(s.position)}${s.title ? '<br>' + esc(s.title) : ''}`).join('')}</div>` : ''}</div>`;
      }).join('');
    }).join('');
    if (!html) return U().toast('ไม่มีเวรที่อนุมัติแล้วในเดือนนี้', true);
    run(html, 'A4 portrait', 'ใบสรุปรายบุคคล ' + U().thMonth(ym));
  }

  return { scheduleDialog, summary, pay, person, bahtText };
})();
