/**
 * อนุมัติคำขอจากแอปลงเวลา (วางเป็นไฟล์ใหม่ชื่อ "Approve" ในโปรเจ็กต์ Apps Script ของแอปคิดเงิน)
 * - คำขอลงเวลาเข้างานย้อนหลัง (แท็บ "คำขอลงย้อนหลัง") → อนุมัติแล้วจึงลงชีต "บันทึกเวลา"
 * - การเปลี่ยนเครื่องลงเวลา (แท็บ "เครื่องลงเวลา") → อนุมัติ / ไม่อนุมัติ / ยกเลิกเครื่อง
 * แอปลงเวลาเป็นคนสร้างสองแท็บนี้ ไฟล์นี้อ่านและแก้เฉพาะคอลัมน์สถานะ ไม่ใช้รหัสลับของเครื่อง
 * ใช้ ss_(), SHEET_TIME, readRows_(), trySync_() จาก Code.gs · เรียกผ่าน doPost ใน Api.gs (ต้องมีรหัสผ่าน)
 */
const REQ_SHEET_ = 'คำขอลงย้อนหลัง';
const DEV_SHEET_ = 'เครื่องลงเวลา';
const BACK_COLOR_ = '#fff2cc'; // สีเดียวกับที่แอปลงเวลาใช้ระบายช่องเวลาเข้าที่ลงย้อนหลัง
const NOTE_COL_ = 7;           // คอลัมน์ G "หมายเหตุ"

function nowText_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss'); }
function hhmm_(t) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '').trim());
  return m ? ('0' + Number(m[1])).slice(-2) + ':' + m[2] : '';
}
function minOf_(t) { const s = hhmm_(t); return s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : null; }

function readReq_() {
  const sh = ss_().getSheetByName(REQ_SHEET_);
  if (!sh || sh.getLastRow() < 2) return { sh: sh, rows: [] };
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 10).getDisplayValues().map((r, i) => ({
    row: i + 2, id: r[0], sent: r[1], name: r[2], date: normDate_(r[3]) || r[3], time: hhmm_(r[4]) || r[4],
    map: r[5], dist: r[6], status: r[7], decided: r[8], note: r[9],
  }));
  return { sh: sh, rows: rows };
}
function readDev_() {
  const sh = ss_().getSheetByName(DEV_SHEET_);
  if (!sh || sh.getLastRow() < 2) return { sh: sh, rows: [] };
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 7).getDisplayValues().map((r, i) => ({
    row: i + 2, id: String(r[0]).slice(0, 16), name: r[1], status: r[2], at: r[3], decided: r[4], ua: r[5], used: r[6],
  }));
  return { sh: sh, rows: rows };
}

/** รายการที่รอหัวหน้า + ประวัติล่าสุด (หน้า "อนุมัติ" ในแอปคิดเงิน) */
function approvals_() {
  const req = readReq_().rows, dev = readDev_().rows;
  const day = {};
  if (req.some(r => r.status === 'รออนุมัติ')) readRows_().forEach(r => { day[r.date + '|' + r.name] = r; });
  const pending = req.filter(r => r.status === 'รออนุมัติ').map(r => {
    const d = day[r.date + '|' + r.name] || {};
    return { id: r.id, sent: r.sent, name: r.name, date: r.date, time: r.time, dist: r.dist, map: r.map, curIn: d.in || '', curOut: d.out || '' };
  });
  const recent = req.filter(r => r.status !== 'รออนุมัติ').slice(-15).reverse()
    .map(r => ({ id: r.id, name: r.name, date: r.date, time: r.time, status: r.status, decided: r.decided, note: r.note }));
  const active = dev.filter(d => d.status === 'ใช้งาน');
  return {
    requests: pending,
    recent: recent,
    devicesPending: dev.filter(d => d.status === 'รออนุมัติ').map(d => Object.assign({}, d, { others: active.filter(a => a.name === d.name).length })),
    devicesActive: active,
    checkinReady: !!ss_().getSheetByName(DEV_SHEET_) || !!ss_().getSheetByName(REQ_SHEET_),
  };
}

/** อนุมัติ / ไม่อนุมัติ คำขอลงเวลาเข้าย้อนหลัง — อนุมัติแล้วเขียนลงชีตบันทึกเวลา (ช่องเวลาเข้า + ระบายสี + หมายเหตุคอลัมน์ G) */
function decideBackdate_(args) {
  const id = String(args.id || ''), approve = !!args.approve;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const R = readReq_(), q = R.rows.filter(r => r.id === id)[0];
    if (!q) throw new Error('ไม่พบคำขอนี้ (อาจถูกลบไปแล้ว)');
    if (q.status !== 'รออนุมัติ') throw new Error('คำขอนี้ตัดสินไปแล้ว (' + q.status + ')');
    const stamp = nowText_();
    const mark = (status, note) => { R.sh.getRange(q.row, 8, 1, 3).setValues([[status, stamp, note || '']]); };
    if (!approve) {
      mark('ไม่อนุมัติ', String(args.note || '').slice(0, 200));
      return { done: 'rejected', approvals: approvals_() };
    }
    const sheet = ss_().getSheetByName(SHEET_TIME);
    if (!sheet) throw new Error('ไม่พบชีต "' + SHEET_TIME + '"');
    const cur = readRows_().filter(r => r.date === q.date && r.name === q.name)[0];
    // ตรวจซ้ำตอนอนุมัติ: ระหว่างรอ พนักงานอาจลงเวลาเข้าไปแล้ว หรือเวลาออกเปลี่ยน
    if (cur && cur.in) {
      mark('ไม่อนุมัติ', 'มีเวลาเข้าแล้ว ' + cur.in + ' น. (ตรวจตอนอนุมัติ)');
      return { done: 'conflict', message: q.name + ' มีเวลาเข้างานวันนั้นแล้ว (' + cur.in + ' น.) จึงไม่ลงทับ', approvals: approvals_() };
    }
    if (cur && cur.out && minOf_(q.time) >= minOf_(cur.out)) {
      mark('ไม่อนุมัติ', 'เวลาเข้าไม่ก่อนเวลาออก ' + cur.out + ' น. (ตรวจตอนอนุมัติ)');
      return { done: 'conflict', message: 'เวลาเข้า ' + q.time + ' น. ไม่ก่อนเวลาออก ' + cur.out + ' น. ของวันนั้น จึงไม่ลง', approvals: approvals_() };
    }
    const note = 'ลงเวลาเข้าย้อนหลัง ' + q.time + ' น. (ส่งเมื่อ ' + String(q.sent).slice(0, 16) + ' · อนุมัติเมื่อ ' + stamp.slice(0, 16) + ')';
    let row;
    if (cur) {
      row = cur.row;
      sheet.getRange(row, 3).setValue(q.time);
      sheet.getRange(row, 5).setValue(q.map);
      const nc = sheet.getRange(row, NOTE_COL_), old = String(nc.getDisplayValue()).trim();
      nc.setValue(old ? old + ' | ' + note : note);
    } else {
      // ไม่แทรกแถวกลางชีต (แอปลงเวลาเขียนพร้อมกันได้) — ต่อท้ายเสมอ แอปคิดเงินเรียงตามวันที่เอง
      sheet.appendRow([q.date, q.name, q.time, '', q.map, '', note]);
      row = sheet.getLastRow();
    }
    sheet.getRange(row, 3).setBackground(BACK_COLOR_);
    if (!String(sheet.getRange(1, NOTE_COL_).getDisplayValue()).trim()) sheet.getRange(1, NOTE_COL_).setValue('หมายเหตุ');
    mark('อนุมัติ', 'แถว ' + row);
    trySync_();
    return { done: 'approved', date: q.date, row: row, approvals: approvals_() };
  } finally {
    lock.releaseLock();
  }
}

/** เครื่องลงเวลา: approve = ใช้เครื่องนี้แทนเครื่องเดิม / reject = ไม่อนุมัติเครื่องที่ขอ / revoke = ยกเลิกเครื่องที่ใช้อยู่ */
function decideDevice_(args) {
  const id = String(args.id || ''), action = String(args.action || '');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const D = readDev_(), d = D.rows.filter(r => r.id === id)[0];
    if (!d) throw new Error('ไม่พบเครื่องนี้');
    const stamp = nowText_();
    const set = (x, status, note) => D.sh.getRange(x.row, 3, 1, 3).setValues([[status, x.at, stamp + (note ? ' (' + note + ')' : '')]]);
    if (action === 'approve') {
      if (d.status !== 'รออนุมัติ') throw new Error('เครื่องนี้ไม่ได้รออนุมัติ (' + d.status + ')');
      D.rows.filter(x => x.name === d.name && x.status === 'ใช้งาน').forEach(x => set(x, 'ยกเลิก', 'เปลี่ยนเป็นเครื่องใหม่'));
      set(d, 'ใช้งาน', 'อนุมัติ');
    } else if (action === 'reject') {
      if (d.status !== 'รออนุมัติ') throw new Error('เครื่องนี้ไม่ได้รออนุมัติ (' + d.status + ')');
      set(d, 'ยกเลิก', 'ไม่อนุมัติ');
    } else if (action === 'revoke') {
      if (d.status !== 'ใช้งาน') throw new Error('เครื่องนี้ไม่ได้ใช้งานอยู่ (' + d.status + ')');
      set(d, 'ยกเลิก', 'หัวหน้ายกเลิก');
    } else {
      throw new Error('คำสั่งไม่ถูกต้อง');
    }
    return { done: action, approvals: approvals_() };
  } finally {
    lock.releaseLock();
  }
}
