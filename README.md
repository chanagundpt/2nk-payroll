# 2NK คิดเงินพนักงานรายวัน (หน้าเว็บ)

**[▶ เปิดใช้งาน](https://script.google.com/macros/s/AKfycby8dRBwVEoVdCb3J6FSjq4XWZLaDnSde7RdZNT6b1e1sqv9fZ3DNmOYsbD1pIjoqsiX/exec)** (ต้องล็อกอินบัญชี Google ที่มีสิทธิ์)

หน้าเว็บของแอป Apps Script "2NK คิดเงินพนักงานรายวัน" อ่านเวลาเข้า-ออกจากชีต "บันทึกเวลา" แล้วคิดค่าแรง สรุปรายคน และสรุปจ่ายเงินพร้อมแบ่งรอบโอนทีละ 10 คน

แอป Apps Script ดึงไฟล์ `Index.html` จาก repo นี้ทุกครั้งที่เปิด (แคช 5 นาที) ดังนั้นแก้ไฟล์ใน repo นี้แล้ว หน้าเว็บอัปเดตเองภายใน 5 นาที ไม่ต้องคัดลอกโค้ดหรือ Deploy ใหม่

## ข้อมูลอะไรอยู่ที่ไหน

| ที่ | เก็บอะไร |
|---|---|
| repo นี้ (Public) | `Index.html` (หน้าเว็บ) และ `apps-script/Loader.gs` ไม่มีชื่อพนักงาน บัญชีธนาคาร หรือข้อมูลเวลา |
| โปรเจ็กต์ Apps Script | `Code.gs` (รายชื่อเริ่มต้น บัญชี รหัสชีต) และ `Calc.gs` (กฎคิดเงิน) **ห้ามนำมาใส่ repo นี้** |
| Google Sheet | ชีต "บันทึกเวลา" (ต้นฉบับ) "เวลาปัดเศษ" และ "คิดเงิน" |

## ติดตั้งครั้งเดียว

1. ในโปรเจ็กต์ Apps Script กด **+ → Script** ตั้งชื่อ `Loader` แล้ววางเนื้อหาจาก `apps-script/Loader.gs`
2. ใน `Code.gs` แก้ `doGet()` เป็น:

   ```js
   function doGet() {
     return indexTemplate_().evaluate()
       .setTitle(APP_NAME)
       .addMetaTag('viewport', 'width=device-width, initial-scale=1');
   }
   ```
3. เลือกฟังก์ชัน `clearIndexCache` แล้วกด **Run** หนึ่งครั้ง เพื่อกดอนุญาตสิทธิ์ "เชื่อมต่อบริการภายนอก" (ใช้ดึงไฟล์จาก GitHub)
4. Deploy → Manage deployments → แก้ไข → Version: **New version** → Deploy (ครั้งสุดท้ายที่ต้องทำ)

ไฟล์ `Index` ในโปรเจ็กต์ Apps Script ให้เก็บไว้ ใช้เป็นตัวสำรองเมื่อดึงจาก GitHub ไม่ได้

## หลังติดตั้ง

- แก้ `Index.html` ใน repo นี้ → หน้าเว็บอัปเดตภายใน 5 นาที
- อยากเห็นทันที: รัน `clearIndexCache` ในเอดิเตอร์ Apps Script
- เช็กเวอร์ชันที่ใช้อยู่: บรรทัดเล็กใต้หัวข้อหน้า "หน้าเว็บ yyyy-mm-dd.n"
- แก้ `Code.gs` หรือ `Calc.gs` ยังต้องแก้ใน Apps Script และ Deploy เอง

## ทดลองในเครื่อง

เปิด `Index.html` ตรงๆ ในเบราว์เซอร์ จะเข้าโหมดทดลองที่ใช้ข้อมูลตัวอย่าง (ยังไม่เชื่อมชีต และกฎคิดเงินจาก `Calc.gs` ไม่ถูกโหลด)
