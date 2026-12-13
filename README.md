# Halika.Clo – Backend

Repository backend untuk proyek **Halika.Clo**, platform e-commerce UMKM fashion wanita yang dilengkapi fitur chatbot dan dashboard pengelolaan stok.

## Project Structure

```text
halika_clo-backend/
└── backend/
    ├── prisma/
    ├── scripts/
    ├── src/
    ├── tests/
    ├── .env.example
    ├── package.json
    └── README.md
```

## Technology Stack

- Node.js
- Express.js
- PostgreSQL
- Prisma ORM
- JWT Authentication

## Backend Features

- Authentication untuk Owner dan Admin.
- Role-based authorization.
- Product management.
- Product variant dan stock management.
- Stock movement.
- User Management khusus Owner.
- Health dan readiness endpoints.
- REST API.

## Getting Started

Masuk ke direktori backend:

```bash
cd backend
```

Instal dependency:

```bash
npm install
```

Konfigurasikan environment berdasarkan `.env.example`, kemudian jalankan:

```bash
npm run dev
```

Untuk panduan instalasi, konfigurasi database, migration, API, dan deployment, lihat dokumentasi [`backend/README.md`](backend/README.md).

## Repository Information

Project: Halika.Clo
Scope: Backend Development
Database: PostgreSQL
