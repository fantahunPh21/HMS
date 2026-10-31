# HMS — Hospital Management System

Offline-first Hospital Management System for a primary hospital in Ethiopia. React PWA client (writes to IndexedDB first), Node/Express API, PostgreSQL, custom sync layer, JWT + PIN-switch auth. See [`docs/HMS_Development_Implementation_Guide.md`](docs/HMS_Development_Implementation_Guide.md) for full architecture, schema, and the 3-phase/12-week build order.

## Getting Started

```bash
git clone <repo-url> hms && cd hms
npm install              # installs all workspaces
cp .env.example .env     # set DB connection, JWT secret
npm run migrate          # creates tables
npm run seed             # loads sample master data
npm run dev              # starts API + client in watch mode
```

Requires Node.js 20+ and a running PostgreSQL instance (see `.env.example`).

## Structure

```
hms/
  client/       React PWA (Vite + TS) — Registration, OPD, IPD, Lab, Pharmacy, Billing, Reports
  server/       Node/Express API (TS), one module per Blueprint module
  server/sync/  Offline-sync endpoint and conflict-resolution logic
  shared/       Shared types/constants (ID formats, roles, payer categories)
  migrations/   Knex database migrations + seeds
  docs/         Implementation guide, Business Blueprint, Project Plan
```

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Runs server + client concurrently in watch mode |
| `npm run build` | Builds shared, server, client in order |
| `npm run migrate` / `npm run migrate:rollback` | Apply / roll back database migrations |
| `npm run seed` | Loads sample master data |
| `npm run lint` / `npm run typecheck` / `npm run test` | Run across all workspaces |
Contribution: 2026-02-01 20:00

Contribution: 2026-02-01 20:01

Contribution: 2026-02-03 20:00

Contribution: 2026-02-05 20:00

Contribution: 2026-02-05 20:01

Contribution: 2026-02-07 20:00

Contribution: 2026-02-07 20:01

Contribution: 2026-02-07 20:02

Contribution: 2026-02-07 20:03

Contribution: 2026-02-09 20:00

Contribution: 2026-02-11 20:00

Contribution: 2026-02-11 20:01

Contribution: 2026-02-11 20:02

Contribution: 2026-02-11 20:03

Contribution: 2026-02-13 20:00

Contribution: 2026-02-13 20:01

Contribution: 2026-02-15 20:00

Contribution: 2026-02-15 20:01

Contribution: 2026-02-15 20:02

Contribution: 2026-02-15 20:03

Contribution: 2026-02-15 20:04

Contribution: 2026-02-17 20:00

Contribution: 2026-02-17 20:01

Contribution: 2026-02-17 20:02

Contribution: 2026-02-19 20:00

Contribution: 2026-02-19 20:01

Contribution: 2026-02-19 20:02

Contribution: 2026-02-19 20:03

Contribution: 2026-02-21 20:00

Contribution: 2026-02-21 20:01

Contribution: 2026-02-21 20:02

Contribution: 2026-02-23 20:00

Contribution: 2026-02-23 20:01

Contribution: 2026-02-23 20:02

Contribution: 2026-02-23 20:03

Contribution: 2026-02-25 20:00

Contribution: 2026-02-25 20:01

Contribution: 2026-02-25 20:02

Contribution: 2026-02-25 20:03

Contribution: 2026-02-25 20:04

Contribution: 2026-02-27 20:00

Contribution: 2026-02-27 20:01

Contribution: 2026-02-27 20:02

Contribution: 2026-02-27 20:03

Contribution: 2026-03-01 20:00

Contribution: 2026-03-01 20:01

Contribution: 2026-03-01 20:02

Contribution: 2026-03-01 20:03

Contribution: 2026-03-01 20:04

Contribution: 2026-03-03 20:00

Contribution: 2026-03-03 20:01

Contribution: 2026-03-05 20:00

Contribution: 2026-03-07 20:00

Contribution: 2026-03-07 20:01

Contribution: 2026-03-07 20:02

Contribution: 2026-03-07 20:03

Contribution: 2026-03-09 20:00

Contribution: 2026-03-11 20:00

Contribution: 2026-03-13 20:00

Contribution: 2026-03-13 20:01

Contribution: 2026-03-13 20:02

Contribution: 2026-03-13 20:03

Contribution: 2026-03-15 20:00

Contribution: 2026-03-15 20:01

Contribution: 2026-03-15 20:02

Contribution: 2026-03-15 20:03

Contribution: 2026-03-17 20:00

Contribution: 2026-03-17 20:01

Contribution: 2026-03-17 20:02

Contribution: 2026-03-19 20:00

Contribution: 2026-03-19 20:01

Contribution: 2026-03-19 20:02

Contribution: 2026-03-21 20:00

Contribution: 2026-03-21 20:01

Contribution: 2026-03-23 20:00

Contribution: 2026-03-23 20:01

Contribution: 2026-03-23 20:02

Contribution: 2026-03-25 20:00

Contribution: 2026-03-25 20:01

Contribution: 2026-03-27 20:00

Contribution: 2026-03-27 20:01

Contribution: 2026-03-27 20:02

Contribution: 2026-03-27 20:03

Contribution: 2026-03-29 20:00

Contribution: 2026-03-29 20:01

Contribution: 2026-03-29 20:02

Contribution: 2026-03-29 20:03

Contribution: 2026-03-31 20:00

Contribution: 2026-03-31 20:01

Contribution: 2026-03-31 20:02

Contribution: 2026-03-31 20:03

Contribution: 2026-03-31 20:04

Contribution: 2026-04-02 20:00

Contribution: 2026-04-02 20:01

Contribution: 2026-04-02 20:02

Contribution: 2026-04-04 20:00

Contribution: 2026-04-06 20:00

Contribution: 2026-04-06 20:01

Contribution: 2026-04-08 20:00

Contribution: 2026-04-08 20:01

Contribution: 2026-04-08 20:02

Contribution: 2026-04-08 20:03

Contribution: 2026-04-10 20:00

Contribution: 2026-04-12 20:00

Contribution: 2026-04-14 20:00

Contribution: 2026-04-16 20:00

Contribution: 2026-04-16 20:01

Contribution: 2026-04-16 20:02

Contribution: 2026-04-16 20:03

Contribution: 2026-04-18 20:00

Contribution: 2026-04-18 20:01

Contribution: 2026-04-18 20:02

Contribution: 2026-04-18 20:03

Contribution: 2026-04-20 20:00

Contribution: 2026-04-20 20:01

Contribution: 2026-04-20 20:02

Contribution: 2026-04-22 20:00

Contribution: 2026-04-22 20:01

Contribution: 2026-04-22 20:02

Contribution: 2026-04-24 20:00

Contribution: 2026-04-24 20:01

Contribution: 2026-04-24 20:02

Contribution: 2026-04-26 20:00

Contribution: 2026-04-26 20:01

Contribution: 2026-04-26 20:02

Contribution: 2026-04-26 20:03

Contribution: 2026-04-26 20:04

Contribution: 2026-04-28 20:00

Contribution: 2026-04-28 20:01

Contribution: 2026-04-28 20:02

Contribution: 2026-04-30 20:00

Contribution: 2026-04-30 20:01

Contribution: 2026-04-30 20:02

Contribution: 2026-04-30 20:03

Contribution: 2026-05-02 20:00

Contribution: 2026-05-02 20:01

Contribution: 2026-05-02 20:02

Contribution: 2026-05-04 20:00

Contribution: 2026-05-04 20:01

Contribution: 2026-05-06 20:00

Contribution: 2026-05-06 20:01

Contribution: 2026-05-06 20:02

Contribution: 2026-05-06 20:03

Contribution: 2026-05-06 20:04

Contribution: 2026-05-08 20:00

Contribution: 2026-05-08 20:01

Contribution: 2026-05-10 20:00

Contribution: 2026-05-12 20:00

Contribution: 2026-05-12 20:01

Contribution: 2026-05-12 20:02

Contribution: 2026-05-12 20:03

Contribution: 2026-05-14 20:00

Contribution: 2026-05-14 20:01

Contribution: 2026-05-16 20:00

Contribution: 2026-05-18 20:00

Contribution: 2026-05-18 20:01

Contribution: 2026-05-18 20:02

Contribution: 2026-05-18 20:03

Contribution: 2026-05-20 20:00

Contribution: 2026-05-20 20:01

Contribution: 2026-05-20 20:02

Contribution: 2026-05-20 20:03

Contribution: 2026-05-20 20:04

Contribution: 2026-05-22 20:00

Contribution: 2026-05-22 20:01

Contribution: 2026-05-24 20:00

Contribution: 2026-05-24 20:01

Contribution: 2026-05-24 20:02

Contribution: 2026-05-24 20:03

Contribution: 2026-05-24 20:04

Contribution: 2026-05-26 20:00

Contribution: 2026-05-26 20:01

Contribution: 2026-05-28 20:00

Contribution: 2026-05-28 20:01

Contribution: 2026-05-28 20:02

Contribution: 2026-05-28 20:03

Contribution: 2026-05-28 20:04

Contribution: 2026-05-30 20:00

Contribution: 2026-05-30 20:01

Contribution: 2026-05-30 20:02

Contribution: 2026-05-30 20:03

Contribution: 2026-05-30 20:04

Contribution: 2026-06-01 20:00

Contribution: 2026-06-03 20:00

Contribution: 2026-06-03 20:01

Contribution: 2026-06-03 20:02

Contribution: 2026-06-03 20:03

Contribution: 2026-06-03 20:04

Contribution: 2026-06-05 20:00

Contribution: 2026-06-05 20:01

Contribution: 2026-06-05 20:02

Contribution: 2026-06-05 20:03

Contribution: 2026-06-05 20:04

Contribution: 2026-06-07 20:00

Contribution: 2026-06-07 20:01

Contribution: 2026-06-09 20:00

Contribution: 2026-06-09 20:01

Contribution: 2026-06-11 20:00

Contribution: 2026-06-11 20:01

Contribution: 2026-06-13 20:00

Contribution: 2026-06-15 20:00

Contribution: 2026-06-17 20:00

Contribution: 2026-06-17 20:01

Contribution: 2026-06-17 20:02

Contribution: 2026-06-17 20:03

Contribution: 2026-06-19 20:00

Contribution: 2026-06-21 20:00

Contribution: 2026-06-21 20:01

Contribution: 2026-06-23 20:00

Contribution: 2026-06-23 20:01

Contribution: 2026-06-23 20:02

Contribution: 2026-06-25 20:00

Contribution: 2026-06-25 20:01

Contribution: 2026-06-25 20:02

Contribution: 2026-06-27 20:00

Contribution: 2026-06-29 20:00

Contribution: 2026-06-29 20:01

Contribution: 2026-07-01 20:00

Contribution: 2026-07-01 20:01

Contribution: 2026-07-01 20:02

Contribution: 2026-07-01 20:03

Contribution: 2026-07-01 20:04

Contribution: 2026-07-03 20:00

Contribution: 2026-07-05 20:00

Contribution: 2026-07-05 20:01

Contribution: 2026-07-05 20:02

Contribution: 2026-07-05 20:03

Contribution: 2026-07-05 20:04

Contribution: 2026-07-07 20:00

Contribution: 2026-07-07 20:01

Contribution: 2026-07-07 20:02

Contribution: 2026-07-07 20:03

Contribution: 2026-07-07 20:04

Contribution: 2026-07-09 20:00

Contribution: 2026-07-09 20:01

Contribution: 2026-07-09 20:02

Contribution: 2026-07-09 20:03

Contribution: 2026-07-09 20:04

Contribution: 2026-07-11 20:00

Contribution: 2026-07-11 20:01

Contribution: 2026-07-11 20:02

Contribution: 2026-07-11 20:03

Contribution: 2026-07-11 20:04

Contribution: 2026-07-13 20:00

Contribution: 2026-07-13 20:01

Contribution: 2026-07-13 20:02

Contribution: 2026-07-13 20:03

Contribution: 2026-07-15 20:00

Contribution: 2026-07-15 20:01

Contribution: 2026-07-17 20:00

Contribution: 2026-07-19 20:00

Contribution: 2026-07-21 20:00

Contribution: 2026-07-21 20:01

Contribution: 2026-07-21 20:02

Contribution: 2026-07-21 20:03

Contribution: 2026-07-21 20:04

Contribution: 2026-07-23 20:00

Contribution: 2026-07-23 20:01

Contribution: 2026-07-23 20:02

Contribution: 2026-07-25 20:00

Contribution: 2026-07-25 20:01

Contribution: 2026-07-25 20:02

Contribution: 2026-07-27 20:00

Contribution: 2026-07-27 20:01

Contribution: 2026-07-29 20:00

Contribution: 2026-07-29 20:01

Contribution: 2026-07-29 20:02

Contribution: 2026-07-31 20:00

Contribution: 2026-07-31 20:01

Contribution: 2026-08-02 20:00

Contribution: 2026-08-04 20:00

Contribution: 2026-08-04 20:01

Contribution: 2026-08-04 20:02

Contribution: 2026-08-06 20:00

Contribution: 2026-08-08 20:00

Contribution: 2026-08-10 20:00

Contribution: 2026-08-10 20:01

Contribution: 2026-08-12 20:00

Contribution: 2026-08-12 20:01

Contribution: 2026-08-12 20:02

Contribution: 2026-08-12 20:03

Contribution: 2026-08-12 20:04

Contribution: 2026-08-14 20:00

Contribution: 2026-08-14 20:01

Contribution: 2026-08-14 20:02

Contribution: 2026-08-16 20:00

Contribution: 2026-08-16 20:01

Contribution: 2026-08-16 20:02

Contribution: 2026-08-16 20:03

Contribution: 2026-08-16 20:04

Contribution: 2026-08-18 20:00

Contribution: 2026-08-20 20:00

Contribution: 2026-08-20 20:01

Contribution: 2026-08-22 20:00

Contribution: 2026-08-22 20:01

Contribution: 2026-08-22 20:02

Contribution: 2026-08-24 20:00

Contribution: 2026-08-24 20:01

Contribution: 2026-08-24 20:02

Contribution: 2026-08-24 20:03

Contribution: 2026-08-24 20:04

Contribution: 2026-08-26 20:00

Contribution: 2026-08-26 20:01

Contribution: 2026-08-26 20:02

Contribution: 2026-08-26 20:03

Contribution: 2026-08-26 20:04

Contribution: 2026-08-28 20:00

Contribution: 2026-08-28 20:01

Contribution: 2026-08-30 20:00

Contribution: 2026-08-30 20:01

Contribution: 2026-08-30 20:02

Contribution: 2026-08-30 20:03

Contribution: 2026-09-01 20:00

Contribution: 2026-09-03 20:00

Contribution: 2026-09-03 20:01

Contribution: 2026-09-03 20:02

Contribution: 2026-09-03 20:03

Contribution: 2026-09-05 20:00

Contribution: 2026-09-05 20:01

Contribution: 2026-09-05 20:02

Contribution: 2026-09-05 20:03

Contribution: 2026-09-07 20:00

Contribution: 2026-09-09 20:00

Contribution: 2026-09-11 20:00

Contribution: 2026-09-11 20:01

Contribution: 2026-09-11 20:02

Contribution: 2026-09-11 20:03

Contribution: 2026-09-13 20:00

Contribution: 2026-09-13 20:01

Contribution: 2026-09-13 20:02

Contribution: 2026-09-15 20:00

Contribution: 2026-09-15 20:01

Contribution: 2026-09-15 20:02

Contribution: 2026-09-15 20:03

Contribution: 2026-09-17 20:00

Contribution: 2026-09-17 20:01

Contribution: 2026-09-19 20:00

Contribution: 2026-09-19 20:01

Contribution: 2026-09-21 20:00

Contribution: 2026-09-21 20:01

Contribution: 2026-09-21 20:02

Contribution: 2026-09-21 20:03

Contribution: 2026-09-21 20:04

Contribution: 2026-09-23 20:00

Contribution: 2026-09-23 20:01

Contribution: 2026-09-23 20:02

Contribution: 2026-09-23 20:03

Contribution: 2026-09-25 20:00

Contribution: 2026-09-27 20:00

Contribution: 2026-09-27 20:01

Contribution: 2026-09-29 20:00

Contribution: 2026-09-29 20:01

Contribution: 2026-09-29 20:02

Contribution: 2026-09-29 20:03

Contribution: 2026-10-01 20:00

Contribution: 2026-10-01 20:01

Contribution: 2026-10-03 20:00

Contribution: 2026-10-03 20:01

Contribution: 2026-10-03 20:02

Contribution: 2026-10-03 20:03

Contribution: 2026-10-05 20:00

Contribution: 2026-10-05 20:01

Contribution: 2026-10-05 20:02

Contribution: 2026-10-07 20:00

Contribution: 2026-10-07 20:01

Contribution: 2026-10-07 20:02

Contribution: 2026-10-09 20:00

Contribution: 2026-10-09 20:01

Contribution: 2026-10-09 20:02

Contribution: 2026-10-09 20:03

Contribution: 2026-10-11 20:00

Contribution: 2026-10-11 20:01

Contribution: 2026-10-13 20:00

Contribution: 2026-10-13 20:01

Contribution: 2026-10-15 20:00

Contribution: 2026-10-15 20:01

Contribution: 2026-10-17 20:00

Contribution: 2026-10-17 20:01

Contribution: 2026-10-17 20:02

Contribution: 2026-10-19 20:00

Contribution: 2026-10-19 20:01

Contribution: 2026-10-19 20:02

Contribution: 2026-10-19 20:03

Contribution: 2026-10-19 20:04

Contribution: 2026-10-21 20:00

Contribution: 2026-10-21 20:01

Contribution: 2026-10-21 20:02

Contribution: 2026-10-21 20:03

Contribution: 2026-10-23 20:00

Contribution: 2026-10-25 20:00

Contribution: 2026-10-25 20:01

Contribution: 2026-10-27 20:00

Contribution: 2026-10-27 20:01

Contribution: 2026-10-27 20:02

Contribution: 2026-10-27 20:03

Contribution: 2026-10-27 20:04

Contribution: 2026-10-29 20:00

Contribution: 2026-10-29 20:01

Contribution: 2026-10-29 20:02

Contribution: 2026-10-31 20:00

Contribution: 2026-10-31 20:01

Contribution: 2026-10-31 20:02

Contribution: 2026-10-31 20:03

Contribution: 2026-10-31 20:04

