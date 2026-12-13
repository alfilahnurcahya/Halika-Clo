# Halika.Clo Backend

Backend katalog, autentikasi admin, manajemen produk, varian, dan stok. Aplikasi menggunakan Node.js 22+, Express 4, Prisma ORM 7, PostgreSQL, dan JWT.

## Struktur dan database

- `src/server.js`: koneksi database dan HTTP server.
- `src/routes/`: route health dan API v1.
- `src/controllers/`, `services/`, `repositories/`, `validators/`: lapisan API dan akses data.
- `prisma/schema.prisma`: model AdminUser, Category, Product, ProductVariant, StockMovement, dan Chat.
- `prisma/migrations/`: migration SQL yang dikomit dan diterapkan berurutan.
- `scripts/`: bootstrap Owner dan perubahan role melalui terminal.

Prisma 7 menggunakan PostgreSQL driver adapter `@prisma/adapter-pg`. Prisma Client harus digenerate setelah instalasi dependency dan setiap perubahan schema:

```sh
npm ci
npm run prisma:validate
npm run prisma:generate
```

## Environment

Environment variable yang digunakan:

- `DATABASE_URL`: URL PostgreSQL untuk lingkungan yang sedang dijalankan.
- `JWT_SECRET`: secret JWT minimal 32 byte. Production menolak placeholder dan pola yang jelas lemah, tetapi pemeriksaan statis tidak dapat membuktikan entropy. Buat secret dengan cryptographic random generator dan simpan di secret manager atau environment variable yang terlindungi.
- `NODE_ENV`: gunakan `production` saat deployment; default `development`.
- `PORT`: port HTTP; default `5000`.
- `CORS_ORIGINS`: daftar origin frontend dipisahkan koma. Atur domain production secara eksplisit.

Contoh PowerShell untuk membuat secret acak dan menangkapnya ke environment variable tanpa menampilkan nilainya:

```powershell
$env:JWT_SECRET = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Untuk production, masukkan secret ke secret manager milik hosting dan injeksikan sebagai `JWT_SECRET`. Jangan menyimpan nilainya di source control atau log.

## Migration

### Development lokal

Gunakan database development lokal. Perubahan schema lokal dapat dibuat dengan `npx prisma migrate dev --name <nama_migration>` lalu tinjau file SQL yang dihasilkan dan commit migration baru. Jangan gunakan `migrate dev` pada production.

### Production

Pastikan `DATABASE_URL` menunjuk database production yang benar, Prisma Client sudah digenerate, dan migration sudah ditinjau. Pipeline deployment menerapkan migration yang telah dikomit menggunakan:

```sh
npx prisma migrate deploy
```

Jalankan migration production sebagai langkah deployment terkontrol sebelum mengalihkan traffic ke aplikasi baru. Jangan mengedit migration yang sudah diterapkan; setiap perubahan schema berikutnya harus menjadi migration baru. Jangan menjalankan seed development pada production.

## Bootstrap Owner dan User Management

Migration role memberi akun yang sudah ada role `ADMIN` secara default. Pilih Owner secara eksplisit melalui terminal yang memiliki akses deployment/database:

- Database kosong: jalankan `node scripts/create-admin.js`. Akun pertama dibuat sebagai `OWNER`; password dimasukkan secara tersembunyi.
- Database yang sudah memiliki Admin: jalankan `node scripts/bootstrap-owner.js`. Masukkan email akun aktif yang akan menjadi Owner lalu konfirmasikan email tersebut. Proses ditolak jika role Owner sudah ada.
- Mengubah role setelah Owner tersedia: jalankan `node scripts/set-admin-role.js`, pilih akun dan role, lalu ketik konfirmasi yang diminta. Perintah ini hanya berjalan pada terminal interaktif.

Batasi akses shell deployment dan kredensial database kepada operator yang berwenang. Endpoint User Management hanya dapat diakses oleh Owner. Owner dapat melihat akun, membuat akun Admin, dan memperbarui nama/status akun; role tidak dapat dipromosikan melalui HTTP. Admin dan Owner tetap dapat menggunakan Product CRUD.

API User Management:

- `GET /api/v1/admin/users`
- `POST /api/v1/admin/users`: hanya membuat `ADMIN`.
- `PATCH /api/v1/admin/users/:id`: mengubah nama atau status aktif.

## Health, readiness, dan menjalankan server

- `GET /api/health`: liveness; mengembalikan 200 jika proses HTTP hidup.
- `GET /api/ready`: readiness; mengembalikan 200 jika PostgreSQL dapat dijangkau, atau 503 jika tidak tersedia. Gunakan endpoint ini sebagai readiness probe hosting.
- `GET /api/v1/health` dan `GET /api/v1/ready` juga tersedia di bawah prefix API v1.

Jalankan server:

```sh
npm start
```

Server tetap dapat membuka endpoint liveness ketika koneksi database gagal. Readiness akan melaporkan 503 tanpa membocorkan detail koneksi.
