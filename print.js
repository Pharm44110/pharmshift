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

  async function run(html, size, margin) {
    if (window.liff && liff.isInClient && liff.isInClient()) {
      U().toast('การพิมพ์ต้องเปิดในเบราว์เซอร์ กำลังเปิดให้...');
      return liff.openWindow({ url: location.origin + location.pathname, external: true });
    }
    let st = document.getElementById('pagesize');
    if (!st) { st = document.createElement('style'); st.id = 'pagesize'; document.head.appendChild(st); }
    st.textContent = `@page{size:${size};margin:${margin}}`;
    document.getElementById('print').innerHTML = html;
    await Promise.all([document.fonts.load('16pt THSarabun'), document.fonts.load('bold 16pt THSarabun')]);
    await Promise.all([...document.querySelectorAll('#print img')].map(i => i.decode().catch(() => {})));
    window.print();
  }

  /** บล็อกลงชื่อ: ใส่ลายเซ็นอิเล็กทรอนิกส์เมื่อชื่อผู้ลงนามตรงกับผู้อนุมัติ */
  function signs(list, approverId) {
    const a = approverId && U().user(approverId);
    const key = n => String(n).replace(/^(นางสาว|น\.ส\.|นาง|นาย|ภก\.|ภญ\.)/, '').replace(/[\s์]/g, '');
    const sig = a && S().signatures && S().signatures[approverId];
    return `<div class="signs">${list.map(s => `<div><div class="sigline">${sig && key(a.name) === key(s.name) ? `<img src="${esc(sig)}" alt="">` : ''}</div>
      (ลงชื่อ)…………………………………<br>(${esc(s.name)})<br>${esc(s.position)}${s.title ? '<br>' + esc(s.title) : ''}</div>`).join('')}</div>`;
  }

  /* ----- ตารางเวร / ใบสรุปส่งการเงิน (A4 แนวนอน) ----- */
  function roster({ title, sub, days, shifts, people, signers, approver, legend }) {
    const name = 47, pos = 33, no = 7, note = 15;
    // ย่อตัวอักษรตามจำนวนคน ให้แต่ละแผ่นจบในหน้าเดียวพร้อมช่องลงนาม
    const fs = Math.max(10.5, Math.min(14, (138 / Math.max(people.length, 1) - 0.2) / 0.43)).toFixed(1);
    const n = days.length, cell = ((281 - name - pos - no - note) / n).toFixed(2);
    const th = d => `<th class="${U().isOff(d) ? 'off' : ''}">${+d.slice(8)}</th>`;
    return `<div class="page compact"><table class="f" style="font-size:${fs}pt">
      <colgroup><col style="width:${no}mm"><col style="width:${name}mm"><col style="width:${pos}mm">${days.map(() => `<col style="width:${cell}mm">`).join('')}<col style="width:${note}mm"></colgroup>
      <thead><tr><th class="title" colspan="${n + 4}" style="font-size:15pt">${title}<br>${sub}</th></tr>
      <tr><th rowspan="2">ที่</th><th rowspan="2">ชื่อ-สกุล</th><th rowspan="2">ตำแหน่ง</th><th colspan="${n}">วันที่</th><th rowspan="2">หมายเหตุ</th></tr><tr>${days.map(th).join('')}</tr></thead>
      <tbody>${people.map((u, i) => `<tr><td>${i + 1}</td><td class="l">${esc(u.name)}</td><td class="l" style="font-size:.78em">${esc(u.position)}</td>${days.map(d => `<td class="${U().isOff(d) ? 'off' : ''}">${shifts.filter(s => s.uid === u.id && s.date === d).sort(U().byTime).map(s => esc(s.code)).join('/').replace(/^(.+\/.+)$/, '<span class="two">$1</span>')}</td>`).join('')}<td></td></tr>`).join('')}</tbody></table>
      ${legend ? '<div style="font-size:11pt"><b>หมายเหตุ</b> เวรดึก(ด) 24.00-08.00 น. • เวรเช้าห้องยาใน(ช) และห้องยานอก(น) 08.00-16.00 น. • เวรบ่าย(บ บ1 บ2) 16.00-24.00 น.</div>' : ''}
      ${signs(signers, approver)}</div>`;
  }
  const ordered = ids => [...new Set(ids)].map(U().user).sort((a, b) => ['pharm', 'tech', 'staff'].indexOf(a.group) - ['pharm', 'tech', 'staff'].indexOf(b.group) || a.order - b.order);
  const titleOf = (type, ym) => `ตารางเวร${type === 'rider' ? 'ไรเดอร์ (ส่งยาที่บ้าน) ' : ''}ปฏิบัติงานนอกเวลาราชการประจำเดือน ${U().thMonth(ym)}`;

  function scheduleDialog(type, ym) {
    const p = U().period(type, ym);
    const all = S().shifts.filter(s => s.type === type && (s.period === ym || (s.period < ym && s.date.slice(0, 7) === ym)));
    if (!all.length) return U().toast('ยังไม่มีเวรให้พิมพ์', true);
    const end = [p.endDate, U().lastDay(ym)].concat(all.map(s => s.date)).sort().pop();
    const box = U().modal(`<h3>พิมพ์ตารางเวร (3 แผ่น)</h3><label class="f">ข้อมูล<select id="pv"><option value="current">ตารางปัจจุบัน</option>${p.baseline ? '<option value="base">ตารางตั้งต้น</option>' : ''}</select></label>
      <label class="f">พิมพ์ถึงวันที่<input type="date" id="pe" value="${end}" min="${U().lastDay(ym)}" max="${end}"></label><button class="b p big" id="go">พิมพ์ / บันทึก PDF</button>`);
    box.querySelector('#go').onclick = () => {
      const to = box.querySelector('#pe').value || end;
      let shifts = box.querySelector('#pv').value === 'base' ? U().baselineShifts(type, ym) : all;
      shifts = shifts.filter(s => s.date <= to);
      const days = Scheduler.dates(ym + '-01', to);
      const signers = S().config.signers[type === 'rider' ? 'schedR' : 'sched'];
      const everyone = type === 'rider' ? shifts.map(s => s.uid) : shifts.map(s => s.uid).concat(S().users.filter(u => u.active && u.canShift).map(u => u.id));
      const people = ordered(everyone);
      const html = [['', people], ['gov', people.filter(u => u.otGroup === 'gov')], ['emp', people.filter(u => u.otGroup === 'emp')]].map(([g, list]) => roster({
        title: titleOf(type, ym), sub: 'ของส่วนราชการ ' + HOSP + (g ? ` (กลุ่มเบิก OT ${OTG[g]})` : ''), days, shifts, people: list, signers, approver: p.approvedBy, legend: type === 'normal'
      })).join('');
      U().closeModal(); run(html, 'A4 landscape', '6mm 8mm');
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
      const ds = shifts.map(s => s.date).sort();
      const days = set === 2 ? Scheduler.dates(ds[0], ds[ds.length - 1]) : Scheduler.dates(ym + '-01', U().lastDay(ym));
      html += roster({ title: titleOf(type, ym) + note(set), sub: `ของส่วนราชการ ${HOSP} (กลุ่มเบิก OT ${OTG[g]})`, days, shifts, people: ordered(shifts.map(s => s.uid)), signers: S().config.signers[type === 'rider' ? 'sumR' : 'sumN'], approver: approverOf(ym, type) });
    }));
    if (!html) return U().toast('ไม่มีเวรที่อนุมัติแล้วในเดือนนี้', true);
    run(html, 'A4 landscape', '6mm 8mm');
  }

  /* ----- ใบเบิกเงิน OT กระดาษ F14 (35.56 x 21.59 ซม.) แนวนอน ----- */
  function pay(ym, set) {
    const all = otShifts(ym, set);
    const days = Scheduler.dates(ym + '-01', U().lastDay(ym));
    let html = '';
    ['gov', 'emp'].forEach(g => {
      const shifts = all.filter(s => U().user(s.uid).otGroup === g);
      let ids = shifts.map(s => s.uid);
      if (set === 1) ids = ids.concat(U().baselineShifts('normal', ym).concat(U().baselineShifts('rider', ym)).filter(s => s.date.slice(0, 7) === ym && U().user(s.uid).otGroup === g).map(s => s.uid));
      const people = ordered(ids);
      if (!people.length) return;
      let total = 0;
      const rows = people.map((u, i) => {
        const mine = shifts.filter(s => s.uid === u.id);
        const sum = mine.reduce((a, s) => a + s.amount, 0); total += sum;
        const off = mine.filter(s => U().isOff(s.date)).length;
        const r = S().config.rates[u.payClass] || {};
        return `<tr style="height:6.1mm"><td>${i + 1}</td><td class="l">${esc(u.name)}</td><td>${u.salary ? Number(u.salary).toLocaleString() : ''}</td><td>${r.full || ''}</td>
          ${days.map(d => `<td class="${U().isOff(d) ? 'off' : ''}" style="font-size:11pt">${mine.filter(s => s.date === d).map(s => esc(s.code)).join('/').replace(/^(.+\/.+)$/, '<span class="two">$1</span>')}</td>`).join('')}
          <td>${mine.length - off || ''}</td><td>${off || ''}</td><td>${mine.reduce((a, s) => a + U().slot(s).hours, 0) || ''}</td><td>${sum ? U().money(sum) : '0'}</td><td></td><td></td><td></td></tr>`;
      }).join('');
      const cols = [7, 44, 16, 14].concat(days.map(() => (162 / days.length).toFixed(2))).concat([10, 10, 11, 22, 11, 20, 11]);
      html += `<div class="page" style="font-size:13pt"><table class="f"><colgroup>${cols.map(w => `<col style="width:${w}mm">`).join('')}</colgroup>
        <thead><tr><th class="title" colspan="${days.length + 11}" style="font-size:16pt">หลักฐานการจ่ายเงินตอบแทนนอกเวลาราชการ${note(set)}<br>ชื่อ ส่วนราชการ โรงพยาบาลพยัคฆภูมิพิสัย ประจำเดือน ${U().MONTHS[+ym.slice(5) - 1]} พ.ศ. ${+ym.slice(0, 4) + 543} (กลุ่มเบิก OT ${OTG[g]})<br>เบิกตามฎีกาที่.............................ลงวันที่...........เดือน............................พ.ศ...............</th></tr>
        <tr><th rowspan="2">ที่</th><th rowspan="2">ชื่อ-สกุล</th><th rowspan="2" style="font-size:11pt">อัตรา<br>เงินเดือน</th><th rowspan="2" style="font-size:11pt">อัตราเงิน<br>ตอบแทน</th><th colspan="${days.length}">วันที่และเวลา(น.)ที่ปฏิบัติงานนอกเวลา</th><th colspan="3">รวมเวลาปฏิบัติงาน</th><th rowspan="2">จำนวนเงิน</th><th rowspan="2">ว/ด/ป</th><th rowspan="2">ลายมือชื่อ<br>ผู้รับเงิน</th><th rowspan="2">หมาย<br>เหตุ</th></tr>
        <tr>${days.map(d => `<th class="${U().isOff(d) ? 'off' : ''}">${+d.slice(8)}</th>`).join('')}<th style="font-size:9.5pt">วันปกติ</th><th style="font-size:9.5pt">วันหยุด</th><th style="font-size:9.5pt">ชั่วโมง</th></tr></thead>
        <tbody>${rows}<tr><td class="l" colspan="${days.length + 4}"><b>รวมจ่ายเงินทั้งสิ้น (ตัวอักษร) (${bahtText(total)})</b></td><td colspan="3"><b>รวมเป็นเงิน</b></td><td><b>${U().money(total)}</b></td><td colspan="3">บาท</td></tr></tbody></table>
        <div>ขอรับรองว่าผู้มีรายชื่อข้างต้นปฏิบัติงานนอกเวลาราชการจริง</div>${signs(S().config.signers.pay, approverOf(ym, 'normal'))}</div>`;
    });
    if (!html) return U().toast('ไม่มีข้อมูลเบิกในเดือนนี้', true);
    run(html, '355.6mm 215.9mm', '8mm');
  }

  /* ----- ใบสรุปรายบุคคล A4 แนวตั้ง ----- */
  function person(ym, set) {
    const all = otShifts(ym, set);
    const html = ordered(all.map(s => s.uid)).map(u => {
      const mine = all.filter(s => s.uid === u.id), total = mine.reduce((a, s) => a + s.amount, 0);
      return `<div class="page" style="font-size:16pt"><div class="ph" style="font-size:18pt">รายละเอียดแบบบันทึกการขอเบิกจ่ายเงินค่าปฏิบัติงานนอกเวลาราชการ</div>
        <div style="text-align:center">ตามระเบียบกระทรวงสาธารณสุข ว่าด้วยการจ่ายเงินค่าปฏิบัติงานนอกเวลาราชการ พ.ศ. 2566</div>
        <div class="ph" style="margin:3mm 0">ของ ${esc(u.name)} ตำแหน่ง ${esc(u.position)} อัตราเงินเดือน ${u.salary ? U().money(u.salary) : '……………'} บาท${note(set)}</div>
        <table class="f person" style="${mine.length > 28 ? 'font-size:14pt' : ''}"><colgroup><col style="width:12mm"><col style="width:35mm"><col style="width:45mm"><col style="width:35mm"><col></colgroup>
        <thead><tr><th>ที่</th><th>วัน-เดือน-ปี</th><th>เวลา</th><th>เบิกเวรละ</th><th>หมายเหตุ</th></tr></thead>
        <tbody>${mine.map((s, i) => `<tr><td>${i + 1}</td><td>${U().thShort(s.date)}</td><td>${U().slot(s).start.replace(':', '.')}-${U().slot(s).end.replace(':', '.')}น.</td><td>${s.amount.toLocaleString()}</td><td>${esc(s.code)}${s.factor !== 1 ? ` (ส่วนเพิ่ม ${s.factor} เท่า)` : ''}</td></tr>`).join('')}</tbody></table>
        <div style="margin:3mm 8mm">รวม &nbsp; <b>${mine.length}</b> &nbsp; เวร &nbsp; คิดเป็น &nbsp; <b>${mine.reduce((a, s) => a + U().slot(s).hours, 0)}</b> &nbsp; ชั่วโมง<br>รวมเป็นเงิน &nbsp; <b>${U().money(total)}</b> บาท &nbsp; ( ${bahtText(total)} )</div>
        <div style="margin-left:45%">${signs(S().config.signers.person, approverOf(ym, 'normal'))}</div></div>`;
    }).join('');
    if (!html) return U().toast('ไม่มีเวรที่อนุมัติแล้วในเดือนนี้', true);
    run(html, 'A4 portrait', '15mm');
  }

  return { scheduleDialog, summary, pay, person, bahtText };
})();
