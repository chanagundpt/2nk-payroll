/**
 * หลังบ้านสำหรับหน้าเว็บบน GitHub Pages (https://chanagundpt.github.io/2nk-payroll/)
 * วางเป็นไฟล์ใหม่ชื่อ "Api" ในโปรเจ็กต์ Apps Script "2NK คิดเงินพนักงานรายวัน" แล้วลบ function doGet() เดิมใน Code.gs ทิ้ง
 *
 * ความปลอดภัย: เว็บแอปต้อง Deploy แบบ "ทุกคน" (Anyone) หน้าเว็บบน GitHub จึงเรียกได้
 * ทุกคำสั่งจึงต้องมีรหัสผ่าน — ตั้งรหัสที่ Project Settings → Script Properties → APP_PASSWORD
 * - หน้าเว็บส่งค่าแฮช SHA-256 ของรหัส ไม่ส่งรหัสจริง
 * - ใส่ผิดเกิน 10 ครั้งใน 10 นาที ระบบล็อกทุกเครื่อง 10 นาที (กันสุ่มรหัส)
 * - doGet ไม่เปิดหน้าเว็บแล้ว (ตอบเป็นข้อความธรรมดา) — หน้า /exec จึงไม่มีช่องให้เรียกคำสั่งโดยไม่มีรหัส
 */
const PAGES_URL = 'https://chanagundpt.github.io/2nk-payroll/';

function doGet() {
  return ContentService.createTextOutput('2NK คิดเงินพนักงานรายวัน ย้ายไปที่ ' + PAGES_URL);
}

function doPost(e) {
  let out, fn = '';
  const t0 = Date.now();
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    checkKey_(req.key);
    fn = String(req.fn || '');
    let result;
    if (fn === 'ping') result = { ok: true };
    else if (fn === 'clientLog') result = clientLog_(req.args || {});   // หน้าเว็บรายงานว่าช้า/ค้าง/ผิดพลาด
    else if (fn === 'calc') result = calcScript_();            // กฎคิดเงิน (Calc.gs) ให้หน้าเว็บคำนวณแบบเดียวกับชีต "คิดเงิน"
    else if (fn === 'saveExport') throw new Error('หน้าเว็บนี้ดาวน์โหลด Excel ในเครื่องโดยตรง');
    else if (fn === 'approvals') result = approvals_();         // หน้า "อนุมัติ" (Approve.gs)
    else if (fn === 'decideBackdate') result = decideBackdate_(req.args || {});
    else if (fn === 'decideDevice') result = decideDevice_(req.args || {});
    else result = api(fn, req.args || {});                       // คำสั่งเดิมใน Code.gs (API_)
    out = { ok: true, result: result };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err), auth: !!(err && err.auth) };
  }
  const ms = Date.now() - t0;
  if (fn !== 'clientLog' && !out.auth && (ms > 6000 || !out.ok)) sysLog_([[new Date(), 'เซิร์ฟเวอร์', fn, Math.round(ms / 100) / 10, out.ok ? 'ช้า' : out.error, '', '']]);
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function checkKey_(key) {
  const fail = msg => { const e = new Error(msg); e.auth = true; throw e; };
  const pass = PropertiesService.getScriptProperties().getProperty('APP_PASSWORD');
  if (!pass) fail('ยังไม่ได้ตั้งรหัสผ่าน: Project Settings → Script Properties → APP_PASSWORD');
  const cache = CacheService.getScriptCache();
  const bad = Number(cache.get('AUTH_FAIL') || 0);
  if (bad >= 10) fail('ใส่รหัสผิดหลายครั้ง ระบบล็อกไว้ 10 นาที');
  if (!key || String(key) !== sha256Hex_(pass)) {
    cache.put('AUTH_FAIL', String(bad + 1), 600);
    fail('รหัสผ่านไม่ถูกต้อง');
  }
}

function sha256Hex_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8)
    .map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}

/* ---------- บันทึกระบบ: คำสั่งที่ช้า (>6 วิ) หรือผิดพลาด + รายงานจากหน้าเว็บ — ใช้ตรวจย้อนหลังเวลามีคนบอกว่าแอปค้าง ---------- */
const SYS_LOG_SHEET_ = 'บันทึกระบบ (แอปคิดเงิน)';
function sysLog_(rows) {
  try {
    if (!rows.length) return;
    const ss = ss_();
    let sh = ss.getSheetByName(SYS_LOG_SHEET_);
    if (!sh) {
      sh = ss.insertSheet(SYS_LOG_SHEET_, ss.getSheets().length);
      sh.appendRow(['เวลา', 'ที่มา', 'คำสั่ง', 'ใช้เวลา (วิ)', 'ผล / ข้อผิดพลาด', 'เวอร์ชันหน้าเว็บ', 'เครื่อง']);
      sh.setFrozenRows(1);
    }
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, 7).setValues(rows);
    const extra = sh.getLastRow() - 1 - 2000; // เก็บแค่ 2,000 แถวล่าสุด
    if (extra > 50) sh.deleteRows(2, extra);
  } catch (e) { /* บันทึกไม่ได้ก็ไม่ให้กระทบงานหลัก */ }
}
function clientLog_(args) {
  const items = (Array.isArray(args.items) ? args.items : []).slice(0, 30);
  sysLog_(items.map(x => [
    isNaN(new Date(x.at)) ? new Date() : new Date(x.at), 'หน้าเว็บ', String(x.fn || '').slice(0, 40),
    Math.round(Number(x.ms) / 100) / 10 || '', String(x.err || 'ช้า').slice(0, 300), String(x.v || '').slice(0, 40), String(x.ua || '').slice(0, 120),
  ]));
  return { logged: items.length };
}
