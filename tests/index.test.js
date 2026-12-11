// ทดสอบฟังก์ชันคิดยอดในหน้าเว็บ (index.html) — รัน: node --test tests/index.test.js
// ดึงฟังก์ชันจาก index.html มารันตรงๆ (ไม่ต้องมีเบราว์เซอร์) · กฎคิดเงินจริงอยู่ใน Calc.gs บน Apps Script ไม่ได้ทดสอบที่นี่
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
/** ฟังก์ชันระดับบนสุด: เริ่มที่ต้นบรรทัด จบที่บรรทัด "}" */
function fn(name){
  const m = new RegExp('^(?:async )?function ' + name + '\\([\\s\\S]*?^\\}$', 'm').exec(html);
  assert.ok(m, 'ไม่พบฟังก์ชัน ' + name); return m[0];
}
const line = re => { const m = re.exec(html); assert.ok(m, 'ไม่พบ ' + re); return m[0]; };
const money = x => Math.round((x + Number.EPSILON) * 100) / 100;
function sandbox(extra){
  const ctx = Object.assign({ S: {names: [], staff: {regular: [], extra: []}, cache: {}, today: '2026-12-11'}, CALC: {money}, thDay: d => d }, extra);
  vm.createContext(ctx);
  vm.runInContext([line(/^const normName = .*$/m), line(/^const PAY_GROUPS = .*$/m), fn('joinBank'), fn('splitBank'), fn('parseStaffPaste'), fn('staffFinder'), fn('payData'), fn('loadRange')].join('\n'), ctx);
  return ctx;
}

test('วางรายชื่อ: บัญชีธนาคารกับเลขบัญชีแยก 2 ช่อง (แบบไฟล์ Excel ของแอปนี้) ไม่ทำเลขบัญชีหาย', () => {
  const c = sandbox();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c.parseStaffPaste('1\tทดสอบ หนึ่ง (เอ)\tกสิกร\t1234567890\t450.00\t900.00'))), [{name: 'ทดสอบ หนึ่ง (เอ)', bank: 'กสิกร 1234567890'}]);
  assert.strictEqual(c.parseStaffPaste('2\tทดสอบ สอง (บี)\tออมสิน\t020310900384\t1250.50')[0].bank, 'ออมสิน 020310900384');
  // แบบเดิมยังเหมือนเดิม
  assert.strictEqual(c.parseStaffPaste('1\tทดสอบ หนึ่ง (เอ)\tกสิกร 1234567890\t450.00')[0].bank, 'กสิกร 1234567890');
  assert.strictEqual(c.parseStaffPaste('1\tทดสอบ หนึ่ง (เอ)\tกสิกร\t1,250.00')[0].bank, 'กสิกร');   // ช่องถัดไปเป็นยอดเงิน ไม่ใช่เลขบัญชี
  assert.strictEqual(c.parseStaffPaste('1\tทดสอบ หนึ่ง (เอ)\tกสิกร\t1250')[0].bank, 'กสิกร');
  assert.strictEqual(c.parseStaffPaste('1\tทดสอบ หนึ่ง (เอ)\t450.00')[0].bank, '');
  assert.strictEqual(c.parseStaffPaste('ทดสอบ หนึ่ง (เอ) SCB 1234567890')[0].bank, 'SCB 1234567890');
});

test('สรุปจ่ายเงิน: ชื่อสะกด 2 แบบของคนเดียวกันในวันเดียว → ช่องรายวันรวมกันเท่ายอดรวม', () => {
  const rows = {'2026-12-07': [{name: 'ปุ๊ก', net: 400, ok: true}, {name: 'ปุ้ก', net: 150.25, ok: true}, {name: 'คนอื่น', net: 300, ok: true}],
                '2026-12-08': [{name: 'ปุ้ก', net: 0, ok: false, problem: 'ไม่มีเวลาออก'}]};
  const c = sandbox({ computed: d => rows[d].map(x => ({r: {name: x.name, in: '8:30', out: x.ok ? '17:30' : ''}, c: x})) });
  c.S.staff = {regular: [{name: 'ปุ๊ก', bank: ''}], extra: []};
  const D = c.payData(['2026-12-07', '2026-12-08']), p = D.regular[0];
  assert.strictEqual(p.cells['2026-12-07'].net, 550.25);
  assert.strictEqual(p.total, 550.25);
  assert.strictEqual(money(Object.keys(p.cells).reduce((s, d) => s + p.cells[d].net, 0)), p.total);
  assert.strictEqual(p.cells['2026-12-08'].bad, 'ไม่มีเวลาออก');
  assert.strictEqual(D.none.length, 1); assert.strictEqual(D.none[0].total, 300);
});

test('โหลดช่วงวันที่: วันที่แถวถูกลบออกจากชีตแล้ว ไม่ค้างอยู่ในข้อมูลที่โหลดไว้', async () => {
  let data = [{date: '2026-12-07', name: 'ก'}, {date: '2026-12-08', name: 'ก'}];
  const c = sandbox({ call: async () => ({rows: data.slice(), adj: {}}) });
  c.S.cache['2026-11-30'] = {rows: [{date: '2026-11-30', name: 'ก'}], adj: {}};   // นอกช่วง ต้องไม่ถูกแตะ
  assert.deepStrictEqual(Array.from(await c.loadRange('2026-12-01', '2026-12-31')), ['2026-12-07', '2026-12-08']);
  data = data.slice(0, 1);                                                          // วันที่ 8 ถูกลบในชีต
  assert.deepStrictEqual(Array.from(await c.loadRange('2026-12-01', '2026-12-31')), ['2026-12-07']);
  assert.strictEqual(c.S.cache['2026-12-08'].rows.length, 0);
  assert.strictEqual(c.S.cache['2026-11-30'].rows.length, 1);
});
