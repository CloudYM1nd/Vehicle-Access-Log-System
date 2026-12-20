# คู่มือติดตั้งระบบบันทึกรถเข้า-ออกบน Windows Server VM

เอกสารนี้อธิบายขั้นตอนการนำระบบ **Vehicle Access Log System** ไปติดตั้งและอัปเดตบน **Windows Server VM** ภายในเครือข่ายบริษัท (On-Premise) ครบทั้งแบบ **VM ปิดอินเทอร์เน็ต (Air-Gapped / Offline Bundle CI/CD)**, แบบ **Docker Compose**, และแบบ **Native Windows**

---

## สเปกขั้นต่ำของ Windows Server VM

| รายการ | ขั้นต่ำ | แนะนำ |
| --- | --- | --- |
| **OS** | Windows Server 2019 / 2022 | Windows Server 2022 |
| **CPU** | 2 vCPU | 4 vCPU |
| **RAM** | 4 GB (แบบ Native/Offline) / 8 GB (แบบ Docker) | 8 GB |
| **Disk** | 50 GB SSD | 100 GB SSD (แยกไดรฟ์ข้อมูล `D:\`) |
| **Network** | เปิดพอร์ต `3000` หรือ `80`/`443` ภายใน LAN/Wi-Fi ป้อม รปภ. | ไม่จำเป็นต้องออกอินเทอร์เน็ต |

---

## วิธีที่ 0 (แนะนำสำหรับ VM ที่ออกอินเทอร์เน็ตไม่ได้): Offline Bundle CI/CD

วิธีนี้ **ไม่ต้องต่ออินเทอร์เน็ตบน VM, ไม่ต้องลง Git และไม่ต้องรัน `npm install` บน VM เลย**

### สิ่งที่ติดตั้งครั้งเดียวบน Windows Server VM
1. **Node.js 26 LTS** (`node-v26.x.x-x64.msi`)
2. **PostgreSQL 16 / 17 / 18** (ตอนติดตั้งติ๊กเอา *Stack Builder* ออก, จำรหัสผ่าน user `postgres`)
3. **NSSM** — แตกไฟล์เอาเฉพาะ `win64\nssm.exe` ไปวางไว้ที่ `C:\Tools\nssm\nssm.exe`

### ขั้นตอนดาวน์โหลดจาก GitHub Actions และติดตั้งลง VM
1. บนเครื่องที่มีอินเทอร์เน็ต เปิดหน้า GitHub Repo -> แท็บ **Actions** -> เลือก Workflow **"Build Offline Windows Bundle (CI/CD)"** (รันล่าสุดที่สีเขียว) -> ดาวน์โหลด Artifact ชื่อ **`vehicle-access-log-win64-offline`**
   *(หากต้องการสั่งสร้างใหม่เมื่อไหร่ก็กดปุ่ม **Run workflow** ได้ทันที หรือสร้าง Tag เช่น `v1.0.0` เพื่อให้สร้างหน้า GitHub Release อัตโนมัติ)*
2. แตก Artifact จะได้ 2 ไฟล์:
   - `vehicle-access-log-win64-offline.zip`
   - `deploy-offline.ps1`
3. คัดลอกทั้ง 2 ไฟล์ไปวางไว้ในโฟลเดอร์บน VM เช่น `C:\Deploy\`
4. เปิด **PowerShell (Run as Administrator)** บน VM แล้วรันคำสั่งเดียว:
   ```powershell
   powershell.exe -ExecutionPolicy Bypass -File "C:\Deploy\deploy-offline.ps1" -ZipPath "C:\Deploy\vehicle-access-log-win64-offline.zip"
   ```
   - **ติดตั้งครั้งแรก:** สคริปต์จะถามรหัสผ่าน PostgreSQL และชื่อบริษัท, สร้างฐานข้อมูล + สุ่มรหัสลับ `.env` อัตโนมัติ, อัปเดตตาราง DB แบบ Offline, สร้างบัญชีเริ่มต้น (`admin`/`admin1234`, `guard01`/`guard1234`), ลงทะเบียน Windows Service `VehicleAccessLog`, เปิด Firewall พอร์ต `3000` และตรวจ `/api/health` ให้อัตโนมัติ
   - **อัปเดตเวอร์ชันครั้งถัดไป:** รันคำสั่งเดิมซ้ำได้เลย! สคริปต์จะหยุด Service, สำรองโฟลเดอร์เดิมไว้ใน `C:\VehicleAccessLog\backups\` (เผื่อ Rollback), แตกเวอร์ชันใหม่โดย **ไม่แตะ `.env` และโฟลเดอร์รูปภาพ PDPA (`data\uploads`)**, อัปเดต DB และสตาร์ต Service กลับมาให้อัตโนมัติ

---

## วิธีที่ 1: ติดตั้งด้วย Docker Compose (แนะนำเมื่อ VM รองรับ WSL2 / Hyper-V)

> **หมายเหตุ:** บน Windows Server VM ต้องเปิด **Nested Virtualization** จากฝั่ง Hypervisor (VMware ESXi / Hyper-V / Proxmox) ก่อนจึงจะรัน Linux Containers ผ่าน Docker / Rancher Desktop ได้ หาก VM ไม่รองรับ ให้ข้ามไป **วิธีที่ 2 (Native Windows Server)** ได้ทันทีโดยใช้โค้ดชุดเดียวกัน 100%

### ขั้นตอน
1. คัดลอกซอร์สโค้ดไปไว้บน VM เช่น `C:\VehicleAccessLog`
2. สร้างไฟล์ `.env` จาก `.env.example` แล้วเปลี่ยนค่า secret ให้ปลอดภัย:
   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```
   - ตั้งค่า `AUTH_SECRET` (อย่างน้อย 32 ตัวอักษรสุ่ม)
   - ตั้งค่า `RETENTION_CRON_SECRET`
   - ตั้งค่า `POSTGRES_PASSWORD`
3. รันระบบด้วย Docker Compose:
   ```powershell
   # รันแบบ HTTP พอร์ต 3000 (สำหรับทดสอบภายใน LAN หรือใช้ IIS ด้านหน้า)
   docker compose up -d --build

   # หรือรันพร้อม Caddy HTTPS (พอร์ต 80/443 — แนะนำสำหรับการเปิดกล้องมือถือ/แท็บเล็ตและ PWA)
   # อย่าลืมตั้ง COOKIE_SECURE=true ใน .env เมื่อใช้งานผ่าน HTTPS
   docker compose --profile https up -d --build
   ```
4. สร้างข้อมูลเริ่มต้น (บัญชี `admin` / `guard01` และทะเบียนรถตัวอย่าง):
   ```powershell
   docker compose exec app node prisma/seed.cjs
   ```
   > **สำคัญ:** เข้าสู่ระบบครั้งแรกด้วย `admin` / `admin1234` และ `guard01` / `guard1234` แล้วเปลี่ยนรหัสผ่านทันทีในเมนู **จัดการผู้ใช้งาน**

---

## วิธีที่ 2: ติดตั้งแบบ Native Windows Server (ไม่ต้องใช้ Docker / Hyper-V)

เหมาะสำหรับ Windows Server VM ทั่วไปที่ไม่ได้เปิด Nested Virtualization

### 1. ติดตั้งซอฟต์แวร์พื้นฐานบน VM
- ติดตั้ง **Node.js 22 LTS** (Windows Installer `.msi`)
- ติดตั้ง **PostgreSQL 16** (Windows Installer) และสร้างฐานข้อมูลชื่อ `vehicle_access_log` พร้อมผู้ใช้ `val_user`
- (แนะนำ) ติดตั้ง **IIS + Application Request Routing (ARR) + URL Rewrite** หรือดาวน์โหลด **Caddy for Windows** เพื่อทำ HTTPS Reverse Proxy

### 2. Build และเตรียมฐานข้อมูล
```powershell
cd C:\VehicleAccessLog
Copy-Item .env.example .env
# แก้ไข DATABASE_URL, AUTH_SECRET, UPLOAD_DIR (เช่น D:\VehicleAccessLog\uploads) ใน .env

npm ci
npx prisma generate
npx prisma db push
npm run db:seed
npm run build
```

### 3. รันเป็น Windows Service ด้วย NSSM (ให้เปิดอัตโนมัติเมื่อรีสตาร์ต VM)
1. ดาวน์โหลด `nssm.exe` วางไว้ที่ `C:\Tools\nssm\nssm.exe`
2. สร้าง Service ชื่อ `VehicleAccessLog`:
   ```powershell
   C:\Tools\nssm\nssm.exe install VehicleAccessLog "C:\Program Files\nodejs\node.exe"
   C:\Tools\nssm\nssm.exe set VehicleAccessLog AppDirectory "C:\VehicleAccessLog"
   C:\Tools\nssm\nssm.exe set VehicleAccessLog AppParameters "node_modules\next\dist\bin\next start -p 3000 -H 127.0.0.1"
   C:\Tools\nssm\nssm.exe start VehicleAccessLog
   ```
3. ตั้งค่า **IIS Reverse Proxy** หรือ **Caddy** ชี้โดเมนภายใน (เช่น `https://gate.company.local`) มาที่ `http://127.0.0.1:3000` และตั้ง `COOKIE_SECURE=true` ใน `.env`

---

## การตั้งค่า HTTPS สำหรับกล้องมือถือ/แท็บเล็ต รปภ.

เบราว์เซอร์บน iOS/Android อนุญาตให้เปิดกล้องสด (`getUserMedia`) และติดตั้งเป็นแอปหน้าจอหลัก (PWA) เฉพาะบน **HTTPS** เท่านั้น:
- **แนะนำ:** ใช้ใบรับรอง SSL ภายในองค์กร (Internal CA / Active Directory Certificate Services) หรือ SSL ของโดเมนบริษัทติดตั้งที่ IIS / Caddy
- **โหมดสำรอง:** หากช่วงทดสอบยังเปิดผ่าน HTTP (`http://192.168.x.x:3000`) ปุ่ม **"ถ่ายรูปผ่านกล้องเครื่อง / เลือกไฟล์"** ในหน้าขาเข้ายังคงใช้งานถ่ายรูปจากกล้องมือถือได้ตามปกติ

---

## การตั้งเวลาล้างภาพตาม PDPA และสำรองข้อมูลอัตโนมัติ (Windows Task Scheduler)

### 1. ลบภาพหมดอายุตาม PDPA ทุกคืนเวลา 02:00 น.
เปิด **Task Scheduler -> Create Task** ตั้งค่า Action:
- **Program/script:** `powershell.exe`
- **Add arguments:**
  ```text
  -ExecutionPolicy Bypass -File "C:\VehicleAccessLog\scripts\windows\run-retention-purge.ps1" -AppUrl "http://127.0.0.1:3000" -CronSecret "YOUR_RETENTION_CRON_SECRET"
  ```

### 2. สำรองฐานข้อมูล PostgreSQL ทุกคืนเวลา 03:00 น. (เก็บย้อนหลัง 14 วัน)
- **Program/script:** `powershell.exe`
- **Add arguments:**
  ```text
  -ExecutionPolicy Bypass -File "C:\VehicleAccessLog\scripts\windows\backup-db.ps1" -Mode Docker -BackupDir "D:\Backups\VehicleAccessLog"
  ```
  *(เปลี่ยน `-Mode Docker` เป็น `-Mode Native` หากติดตั้งแบบ Native Windows)*

### 3. ป้องกันโฟลเดอร์ไฟล์ภาพ (`UPLOAD_DIR`) บน Windows Server
- กำหนด NTFS Permissions บนโฟลเดอร์ `D:\VehicleAccessLog\uploads` ให้เข้าถึงได้เฉพาะ Service Account ของระบบและกลุ่ม Administrators เพื่อความสอดคล้องกับ พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA)
