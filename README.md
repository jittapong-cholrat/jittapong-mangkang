# Charoensap Flow

## วิธีรันโปรเจกต์สำหรับตรวจงานในเครื่อง

1. คัดลอกไฟล์ `.env.example` เป็น `.env` ไว้ที่โฟลเดอร์หลักของโปรเจกต์ ตัวอย่างนี้ใช้รหัสผ่านสำหรับการพัฒนาและรัน Docker ในเครื่องเท่านั้น
2. เปิด terminal ที่โฟลเดอร์โปรเจกต์ แล้วรันคำสั่ง:

   ```sh
   docker compose up --build
   ```

3. เปิดเว็บที่ `http://localhost:3000`

Nginx ให้บริการหน้าเว็บและส่งคำขอ `/api` ไปยัง FastAPI ส่วน FastAPI เชื่อมต่อกับ MySQL ผ่าน Docker Compose network เมื่อเริ่มระบบครั้งแรก MySQL จะสร้างโครงสร้างฐานข้อมูลจาก `backend/database/schema.sql` ข้อมูลจะคงอยู่ใน Docker volume ชื่อ `mysql_data`

### ลิงก์สำหรับตรวจระบบ

- หน้าเว็บ: `http://localhost:3000`
- API docs: `http://localhost:8000/docs`
- สถานะ API และฐานข้อมูล: `http://localhost:8000/api/health`

หยุดระบบโดยเก็บข้อมูลฐานข้อมูลไว้:

```sh
docker compose down
```

ลบระบบพร้อมข้อมูลฐานข้อมูลใน volume:

```sh
docker compose down -v
```

ไฟล์ `.env` จริงไม่ถูกเก็บใน GitHub เพื่อป้องกันการเผยแพร่รหัสผ่าน ส่วน `.env.example` สามารถแชร์ได้และมีค่าตัวอย่างสำหรับรันในเครื่อง หากนำระบบไป deploy ต้องเปลี่ยนรหัสผ่านก่อนใช้งาน
