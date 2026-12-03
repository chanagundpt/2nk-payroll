/**
 * โหลดหน้าเว็บล่าสุดจาก GitHub — วางไฟล์นี้เป็นไฟล์ใหม่ชื่อ "Loader" ในโปรเจ็กต์ Apps Script
 * แล้วแก้ doGet() ใน Code.gs ให้เรียก indexTemplate_() (ดู README ข้อ "ติดตั้งครั้งเดียว")
 *
 * - ดึง Index.html จาก repo บน GitHub แล้วเก็บแคชไว้ 5 นาที (เปิดหน้าเว็บไม่ต้องรอ GitHub ทุกครั้ง)
 * - ดึงไม่ได้ (GitHub ล่ม / เน็ตมีปัญหา / ไฟล์ผิดรูปแบบ) → ใช้ไฟล์ Index ในโปรเจ็กต์นี้แทน หน้าเว็บจึงไม่ล่ม
 * - อยากเห็นเวอร์ชันใหม่ทันทีไม่รอ 5 นาที: รันฟังก์ชัน clearIndexCache ในเอดิเตอร์
 */
const INDEX_URL = 'https://raw.githubusercontent.com/chanagundpt/2nk-payroll/main/Index.html';
const INDEX_CACHE_SEC = 300;
const INDEX_CHUNK = 30000; // แคชเก็บได้ค่าละไม่เกิน 100KB (ภาษาไทย 1 ตัว = 3 ไบต์)

/** เทมเพลตหน้าเว็บ (ยังไม่ evaluate) */
function indexTemplate_() {
  const src = indexSource_();
  return src ? HtmlService.createTemplate(src) : HtmlService.createTemplateFromFile('Index');
}

function indexSource_() {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('IDX_N') || 0);
  if (n) {
    const keys = [];
    for (let i = 0; i < n; i++) keys.push('IDX_' + i);
    const got = cache.getAll(keys);
    if (keys.every(k => got[k] != null)) return keys.map(k => got[k]).join('');
  }
  try {
    const res = UrlFetchApp.fetch(INDEX_URL, { muteHttpExceptions: true, followRedirects: true });
    const text = res.getResponseCode() === 200 ? res.getContentText('UTF-8') : '';
    if (text.indexOf('PAGE_VERSION') < 0 || text.indexOf('calcScript_()') < 0) return ''; // ไม่ใช่ไฟล์หน้าเว็บของโปรเจ็กต์นี้
    const parts = {};
    let k = 0;
    for (let i = 0; i < text.length; i += INDEX_CHUNK) parts['IDX_' + (k++)] = text.slice(i, i + INDEX_CHUNK);
    parts.IDX_N = String(k);
    try { cache.putAll(parts, INDEX_CACHE_SEC); } catch (e) { /* แคชเต็ม: ใช้ได้ แค่ดึงใหม่ทุกครั้ง */ }
    return text;
  } catch (e) {
    return '';
  }
}

/** รันเองในเอดิเตอร์เมื่ออยากให้หน้าเว็บโหลดเวอร์ชันล่าสุดจาก GitHub ทันที */
function clearIndexCache() {
  CacheService.getScriptCache().remove('IDX_N');
}
