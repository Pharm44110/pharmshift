/* จัดเวรอัตโนมัติ — ฟังก์ชันล้วน ไม่แตะหน้าจอ */
(function (root) {
  const DAY = 864e5;
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const dates = (a, b) => { const r = []; for (let d = a; d <= b; d = addDays(d, 1)) r.push(d); return r; };
  const dayType = (d, holidays) => holidays.some(h => h.date === d) ? 'hol' : [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay()) ? 'we' : 'wd';
  const slotOf = (slots, s) => slots.find(x => x.code === s.code && (x.group === s.group || x.group === 'any')) || slots.find(x => x.code === s.code) || { start: '00:00', end: '24:00', hours: 8 };
  const allowed = (u, code) => !u.allow || u.allow.split(',').includes(code);
  const eligibleUsers = (users, group, code) => users.filter(u => u.active && u.canShift && (group === 'any' || u.group === group) && allowed(u, code)).sort((a, b) => a.order - b.order);
  const isEvening = c => c.startsWith('บ');

  /** คืนเหตุผลที่ uid รับเวร s ไม่ได้ หรือ '' ถ้าได้ */
  function conflict(list, slots, uid, s) {
    const me = slotOf(slots, s);
    for (const x of list) {
      if (x === s || x.uid !== uid) continue;
      if (x.date === s.date) {
        const o = slotOf(slots, x);
        if (o.start < me.end && me.start < o.end) return 'เวลาซ้อนกับเวร ' + x.code;
      }
      if (((s.code === 'ด' && isEvening(x.code)) || (isEvening(s.code) && x.code === 'ด')) && Math.abs(Date.parse(x.date) - Date.parse(s.date)) <= DAY)
        return 'เวรดึกกับเวรบ่ายอยู่วันเดียวกันหรือติดกัน';
      if (s.code === 'ด' && x.code === 'ด' && x.date !== s.date && Math.abs(Date.parse(x.date) - Date.parse(s.date)) <= DAY)
        return 'เวรดึกติดกันสองวัน';
    }
    return '';
  }

  /** ช่วงหยุดยาว (หยุดติดกันตั้งแต่ 3 วัน) */
  function longRuns(days, holidays) {
    const runs = []; let cur = [];
    days.concat(['']).forEach(d => {
      if (d && dayType(d, holidays) !== 'wd') cur.push(d);
      else { if (cur.length >= 3) runs.push(cur); cur = []; }
    });
    return runs;
  }

  function auto({ users, slots, holidays, history, start, end, month }) {
    const days = dates(start, end), out = [], warnings = [];
    const hist = history.filter(s => s.date < start).sort((a, b) => a.date.localeCompare(b.date) || (a.seq || 0) - (b.seq || 0));
    const all = hist.slice();
    const runs = longRuns(days, holidays);
    const queues = {};
    const queue = (slot, cls) => {
      const pharm = slot.group === 'pharm', key = slot.group + '|' + slot.code + (pharm ? '' : '|' + cls);
      if (queues[key]) return queues[key];
      const el = eligibleUsers(users, slot.group, slot.code);
      const last = hist.filter(s => s.code === slot.code && s.group === slot.group && (pharm || (dayType(s.date, holidays) === 'wd') === (cls === 'wd'))).pop();
      let i = 0;
      if (last) {
        const lu = users.find(u => u.id === last.uid);
        if (lu) { const k = el.findIndex(u => u.order > lu.order); i = k < 0 ? 0 : k; }
      }
      return (queues[key] = el.slice(i).concat(el.slice(0, i)));
    };
    const auto = slots.filter(s => s.group !== 'any').slice().sort((a, b) => a.start.localeCompare(b.start));
    // รอบที่ 1 เภสัชกรเรียงตามวันจริง + จพ./ลจ. วันทำการ, รอบที่ 2 จพ./ลจ. วันหยุด
    [['pharm', 'all'], ['other', 'wd'], ['other', 'off']].forEach(([who, cls]) => {
      days.forEach(date => {
        const t = dayType(date, holidays);
        if (cls === 'wd' && t !== 'wd') return;
        if (cls === 'off' && t === 'wd') return;
        const run = runs.find(r => r.includes(date));
        auto.filter(sl => (sl.group === 'pharm') === (who === 'pharm')).forEach(sl => {
          for (let n = 0; n < (+sl[t] || 0); n++) {
            const q = queue(sl, t === 'wd' ? 'wd' : 'off');
            const s = { date, code: sl.code, group: sl.group, uid: '' };
            let ok = q.filter(u => !conflict(all, slots, u.id, s));
            if (who === 'other' && ok.length) {
              const free = ok.filter(u => !all.some(x => x.uid === u.id && x.date === date));
              if (free.length) ok = free;
              if (run) {
                const c = u => all.filter(x => x.uid === u.id && run.includes(x.date)).length;
                ok = ok.slice().sort((a, b) => c(a) - c(b));
              }
            }
            if (!ok.length) { warnings.push(`${date} เวร ${sl.code} ไม่มีคนที่จัดได้`); continue; }
            s.uid = ok[0].id;
            q.splice(q.indexOf(ok[0]), 1); q.push(ok[0]);
            all.push(s); out.push(s);
          }
        });
      });
    });
    // คนที่รับได้ไม่ครบทุกเวร ได้ตามคิวของเวรที่รับได้ ไม่ดึงเวรมาให้เท่าคนอื่น
    const full = (u, group) => !u.quota && slots.filter(s => s.group === group).every(s => allowed(u, s.code));
    const inGroup = g => users.filter(u => u.active && u.canShift && u.group === g);
    const inMonth = g => out.filter(s => s.group === g && s.date.slice(0, 7) === month);
    const even = () => ['tech', 'staff'].forEach(group => {
      const people = inGroup(group).filter(u => full(u, group));
      runs.forEach(run => balance(people, out.filter(s => s.group === group && run.includes(s.date)), all, slots, holidays));
      balance(people, inMonth(group), all, slots, holidays, runs);
    });
    even();
    // คนที่กำหนดสัดส่วนเวรไว้ เช่น 50% = ครึ่งหนึ่งของค่าเฉลี่ยคนที่ขึ้นได้ครบ
    ['pharm', 'tech', 'staff'].forEach(group => {
      const pool = inMonth(group), others = inGroup(group).filter(u => full(u, group));
      const count = u => pool.filter(s => s.uid === u.id).length;
      inGroup(group).filter(u => u.quota && others.length).forEach(u => {
        const target = Math.round(others.reduce((a, o) => a + count(o), 0) / others.length * u.quota / 100);
        for (let guard = 0; guard < 200 && count(u) !== target; guard++) {
          const more = count(u) < target;
          const ranked = others.slice().sort((a, b) => more ? count(b) - count(a) : count(a) - count(b));
          let done = false;
          for (const o of ranked) {
            const from = more ? o : u, to = more ? u : o;
            const s = pool.filter(x => x.uid === from.id && allowed(to, x.code) && !conflict(all, slots, to.id, x)).pop();
            if (s) { s.uid = to.id; done = true; break; }
          }
          if (!done) break;
        }
      });
    });
    out.sort((a, b) => a.date.localeCompare(b.date));
    out.forEach((s, i) => s.seq = i);
    return { shifts: out, warnings };
  }

  /** เกลี่ยจำนวนเวรให้ใกล้เคียงกัน โดยไม่ผิดเงื่อนไข */
  function balance(people, pool, all, slots, holidays, runs) {
    const count = u => pool.filter(s => s.uid === u.id).length;
    for (let guard = 0; guard < 400; guard++) {
      const sorted = people.slice().sort((a, b) => count(b) - count(a));
      let moved = false;
      for (const hi of sorted) {
        for (const lo of sorted.slice().reverse()) {
          if (count(hi) - count(lo) < 2) continue;
          const cls = s => dayType(s.date, holidays) === 'wd' ? 'wd' : 'off';
          const diff = c => pool.filter(s => s.uid === hi.id && cls(s) === c).length - pool.filter(s => s.uid === lo.id && cls(s) === c).length;
          const inRun = s => runs && runs.some(r => r.includes(s.date)) ? 1 : 0;
          const s = pool.filter(x => x.uid === hi.id && allowed(lo, x.code) && !conflict(all, slots, lo.id, x))
            .sort((a, b) => inRun(a) - inRun(b) || diff(cls(b)) - diff(cls(a)) || b.date.localeCompare(a.date))[0];
          if (s) { s.uid = lo.id; moved = true; break; }
        }
        if (moved) break;
      }
      if (!moved) return;
    }
  }

  root.Scheduler = { auto, conflict, dayType, dates, addDays, slotOf, eligibleUsers, allowed };
})(typeof window !== 'undefined' ? window : module.exports);
