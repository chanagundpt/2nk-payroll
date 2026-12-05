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
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    checkKey_(req.key);
    const fn = String(req.fn || '');
    let result;
    if (fn === 'ping') result = { ok: true };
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
