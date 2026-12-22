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
Contribution: 2025-12-23 20:00

Contribution: 2025-12-23 20:00

Contribution: 2025-12-24 20:00

Contribution: 2025-12-24 20:01

Contribution: 2025-12-24 20:02

Contribution: 2025-12-24 20:03

Contribution: 2025-12-24 20:04

Contribution: 2025-12-24 20:05

Contribution: 2025-12-24 20:06

Contribution: 2025-12-24 20:07

Contribution: 2025-12-25 20:00

Contribution: 2025-12-25 20:01

Contribution: 2025-12-25 20:02

Contribution: 2025-12-25 20:03

Contribution: 2025-12-25 20:04

Contribution: 2025-12-27 20:00

Contribution: 2025-12-27 20:01

Contribution: 2025-12-27 20:02

Contribution: 2025-12-27 20:03

Contribution: 2025-12-27 20:04

Contribution: 2025-12-27 20:05

Contribution: 2025-12-27 20:06

Contribution: 2025-12-27 20:07

Contribution: 2025-12-27 20:08

Contribution: 2025-12-28 20:00

Contribution: 2025-12-28 20:01

Contribution: 2025-12-28 20:02

Contribution: 2025-12-28 20:03

Contribution: 2025-12-28 20:04

Contribution: 2025-12-29 20:00

Contribution: 2025-12-29 20:01

Contribution: 2025-12-29 20:02

Contribution: 2025-12-29 20:03

Contribution: 2025-12-29 20:04

Contribution: 2025-12-31 20:00

Contribution: 2025-12-31 20:01

Contribution: 2025-12-31 20:02

Contribution: 2025-12-31 20:03

Contribution: 2025-12-31 20:04

Contribution: 2025-12-31 20:05

Contribution: 2025-12-31 20:06

Contribution: 2025-12-31 20:07

Contribution: 2025-12-31 20:08

Contribution: 2025-12-31 20:09

Contribution: 2026-01-01 20:00

Contribution: 2026-01-01 20:01

Contribution: 2026-01-01 20:02

Contribution: 2026-01-03 20:00

Contribution: 2026-01-03 20:01

Contribution: 2026-01-03 20:02

Contribution: 2026-01-03 20:03

Contribution: 2026-01-03 20:04

Contribution: 2026-01-03 20:05

Contribution: 2026-01-03 20:06

Contribution: 2026-01-04 20:00

Contribution: 2026-01-04 20:01

Contribution: 2026-01-04 20:02

Contribution: 2026-01-04 20:03

Contribution: 2026-01-04 20:04

Contribution: 2026-01-04 20:05

Contribution: 2026-01-04 20:06

Contribution: 2026-01-04 20:07

Contribution: 2026-01-05 20:00

Contribution: 2026-01-06 20:00

Contribution: 2026-01-06 20:01

Contribution: 2026-01-06 20:02

Contribution: 2026-01-07 20:00

Contribution: 2026-01-07 20:01

Contribution: 2026-01-07 20:02

Contribution: 2026-01-07 20:03

Contribution: 2026-01-07 20:04

Contribution: 2026-01-07 20:05

Contribution: 2026-01-07 20:06

Contribution: 2026-01-08 20:00

Contribution: 2026-01-08 20:01

Contribution: 2026-01-08 20:02

Contribution: 2026-01-08 20:03

Contribution: 2026-01-08 20:04

Contribution: 2026-01-08 20:05

Contribution: 2026-01-08 20:06

Contribution: 2026-01-08 20:07

Contribution: 2026-01-08 20:08

Contribution: 2026-01-09 20:00

Contribution: 2026-01-09 20:01

Contribution: 2026-01-09 20:02

Contribution: 2026-01-09 20:03

Contribution: 2026-01-09 20:04

Contribution: 2026-01-09 20:05

Contribution: 2026-01-09 20:06

Contribution: 2026-01-09 20:07

Contribution: 2026-01-10 20:00

Contribution: 2026-01-12 20:00

Contribution: 2026-01-12 20:01

Contribution: 2026-01-12 20:02

Contribution: 2026-01-12 20:03

Contribution: 2026-01-12 20:04

Contribution: 2026-01-12 20:05

Contribution: 2026-01-13 20:00

Contribution: 2026-01-13 20:01

Contribution: 2026-01-13 20:02

Contribution: 2026-01-13 20:03

Contribution: 2026-01-14 20:00

Contribution: 2026-01-14 20:01

Contribution: 2026-01-14 20:02

Contribution: 2026-01-14 20:03

Contribution: 2026-01-14 20:04

Contribution: 2026-01-14 20:05

Contribution: 2026-01-15 20:00

Contribution: 2026-01-15 20:01

Contribution: 2026-01-15 20:02

Contribution: 2026-01-15 20:03

Contribution: 2026-01-15 20:04

Contribution: 2026-01-15 20:05

Contribution: 2026-01-16 20:00

Contribution: 2026-01-16 20:01

Contribution: 2026-01-16 20:02

Contribution: 2026-01-16 20:03

Contribution: 2026-01-16 20:04

Contribution: 2026-01-16 20:05

Contribution: 2026-01-18 20:00

Contribution: 2026-01-18 20:01

Contribution: 2026-01-18 20:02

Contribution: 2026-01-18 20:03

Contribution: 2026-01-18 20:04

Contribution: 2026-01-18 20:05

Contribution: 2026-01-18 20:06

Contribution: 2026-01-18 20:07

Contribution: 2026-01-18 20:08

Contribution: 2026-01-18 20:09

Contribution: 2026-01-19 20:00

Contribution: 2026-01-20 20:00

Contribution: 2026-01-20 20:01

Contribution: 2026-01-20 20:02

Contribution: 2026-01-20 20:03

Contribution: 2026-01-20 20:04

Contribution: 2026-01-20 20:05

Contribution: 2026-01-21 20:00

Contribution: 2026-01-21 20:01

Contribution: 2026-01-21 20:02

Contribution: 2026-01-23 20:00

Contribution: 2026-01-23 20:01

Contribution: 2026-01-23 20:02

Contribution: 2026-01-23 20:03

Contribution: 2026-01-25 20:00

Contribution: 2026-01-25 20:01

Contribution: 2026-01-25 20:02

Contribution: 2026-01-25 20:03

Contribution: 2026-01-26 20:00

Contribution: 2026-01-26 20:01

Contribution: 2026-01-26 20:02

Contribution: 2026-01-26 20:03

Contribution: 2026-01-26 20:04

Contribution: 2026-01-26 20:05

Contribution: 2026-01-26 20:06

Contribution: 2026-01-26 20:07

Contribution: 2026-01-26 20:08

Contribution: 2026-01-27 20:00

Contribution: 2026-01-27 20:01

Contribution: 2026-01-27 20:02

Contribution: 2026-01-28 20:00

Contribution: 2026-01-28 20:01

Contribution: 2026-01-28 20:02

Contribution: 2026-01-29 20:00

Contribution: 2026-01-29 20:01

Contribution: 2026-01-29 20:02

Contribution: 2026-01-29 20:03

Contribution: 2026-01-29 20:04

Contribution: 2026-01-29 20:05

Contribution: 2026-01-29 20:06

Contribution: 2026-01-29 20:07

Contribution: 2026-01-29 20:08

Contribution: 2026-01-30 20:00

Contribution: 2026-01-30 20:01

Contribution: 2026-01-30 20:02

Contribution: 2026-01-30 20:03

Contribution: 2026-01-31 20:00

Contribution: 2026-01-31 20:01

Contribution: 2026-01-31 20:02

Contribution: 2026-01-31 20:03

Contribution: 2026-01-31 20:04

Contribution: 2026-01-31 20:05

Contribution: 2026-01-31 20:06

Contribution: 2026-02-01 20:00

Contribution: 2026-02-01 20:01

Contribution: 2026-02-01 20:02

Contribution: 2026-02-01 20:03

Contribution: 2026-02-01 20:04

Contribution: 2026-02-01 20:05

Contribution: 2026-02-02 20:00

Contribution: 2026-02-02 20:01

Contribution: 2026-02-02 20:02

Contribution: 2026-02-02 20:03

Contribution: 2026-02-02 20:04

Contribution: 2026-02-02 20:05

Contribution: 2026-02-02 20:06

Contribution: 2026-02-02 20:07

Contribution: 2026-02-03 20:00

Contribution: 2026-02-03 20:01

Contribution: 2026-02-03 20:02

Contribution: 2026-02-03 20:03

Contribution: 2026-02-03 20:04

Contribution: 2026-02-05 20:00

Contribution: 2026-02-05 20:01

Contribution: 2026-02-05 20:02

Contribution: 2026-02-05 20:03

Contribution: 2026-02-08 20:00

Contribution: 2026-02-08 20:01

Contribution: 2026-02-08 20:02

Contribution: 2026-02-10 20:00

Contribution: 2026-02-11 20:00

Contribution: 2026-02-11 20:01

Contribution: 2026-02-11 20:02

Contribution: 2026-02-11 20:03

Contribution: 2026-02-11 20:04

Contribution: 2026-02-11 20:05

Contribution: 2026-02-11 20:06

Contribution: 2026-02-11 20:07

Contribution: 2026-02-11 20:08

Contribution: 2026-02-11 20:09

Contribution: 2026-02-13 20:00

Contribution: 2026-02-13 20:01

Contribution: 2026-02-13 20:02

Contribution: 2026-02-13 20:03

Contribution: 2026-02-13 20:04

Contribution: 2026-02-13 20:05

Contribution: 2026-02-13 20:06

Contribution: 2026-02-13 20:07

Contribution: 2026-02-14 20:00

Contribution: 2026-02-14 20:01

Contribution: 2026-02-14 20:02

Contribution: 2026-02-14 20:03

Contribution: 2026-02-14 20:04

Contribution: 2026-02-14 20:05

Contribution: 2026-02-16 20:00

Contribution: 2026-02-16 20:01

Contribution: 2026-02-16 20:02

Contribution: 2026-02-18 20:00

Contribution: 2026-02-18 20:01

Contribution: 2026-02-20 20:00

Contribution: 2026-02-20 20:01

Contribution: 2026-02-20 20:02

Contribution: 2026-02-20 20:03

Contribution: 2026-02-20 20:04

Contribution: 2026-02-21 20:00

Contribution: 2026-02-21 20:01

Contribution: 2026-02-21 20:02

Contribution: 2026-02-21 20:03

Contribution: 2026-02-23 20:00

Contribution: 2026-02-23 20:01

Contribution: 2026-02-23 20:02

Contribution: 2026-02-23 20:03

Contribution: 2026-02-23 20:04

Contribution: 2026-02-23 20:05

Contribution: 2026-02-23 20:06

Contribution: 2026-02-24 20:00

Contribution: 2026-02-24 20:01

Contribution: 2026-02-25 20:00

Contribution: 2026-02-25 20:01

Contribution: 2026-02-25 20:02

Contribution: 2026-02-25 20:03

Contribution: 2026-02-25 20:04

Contribution: 2026-02-25 20:05

Contribution: 2026-02-25 20:06

Contribution: 2026-02-26 20:00

Contribution: 2026-02-26 20:01

Contribution: 2026-02-26 20:02

Contribution: 2026-02-27 20:00

Contribution: 2026-02-27 20:01

Contribution: 2026-02-27 20:02

Contribution: 2026-02-27 20:03

Contribution: 2026-02-27 20:04

Contribution: 2026-03-02 20:00

Contribution: 2026-03-02 20:01

Contribution: 2026-03-02 20:02

Contribution: 2026-03-02 20:03

Contribution: 2026-03-02 20:04

Contribution: 2026-03-02 20:05

Contribution: 2026-03-02 20:06

Contribution: 2026-03-02 20:07

Contribution: 2026-03-03 20:00

Contribution: 2026-03-03 20:01

Contribution: 2026-03-03 20:02

Contribution: 2026-03-03 20:03

Contribution: 2026-03-03 20:04

Contribution: 2026-03-04 20:00

Contribution: 2026-03-04 20:01

Contribution: 2026-03-04 20:02

Contribution: 2026-03-04 20:03

Contribution: 2026-03-04 20:04

Contribution: 2026-03-04 20:05

Contribution: 2026-03-04 20:06

Contribution: 2026-03-04 20:07

Contribution: 2026-03-06 20:00

Contribution: 2026-03-06 20:01

Contribution: 2026-03-06 20:02

Contribution: 2026-03-06 20:03

Contribution: 2026-03-06 20:04

Contribution: 2026-03-06 20:05

Contribution: 2026-03-06 20:06

Contribution: 2026-03-07 20:00

Contribution: 2026-03-07 20:01

Contribution: 2026-03-07 20:02

Contribution: 2026-03-07 20:03

Contribution: 2026-03-07 20:04

Contribution: 2026-03-08 20:00

Contribution: 2026-03-08 20:01

Contribution: 2026-03-08 20:02

Contribution: 2026-03-11 20:00

Contribution: 2026-03-11 20:01

Contribution: 2026-03-11 20:02

Contribution: 2026-03-11 20:03

Contribution: 2026-03-11 20:04

Contribution: 2026-03-13 20:00

Contribution: 2026-03-13 20:01

Contribution: 2026-03-13 20:02

Contribution: 2026-03-14 20:00

Contribution: 2026-03-14 20:01

Contribution: 2026-03-15 20:00

Contribution: 2026-03-15 20:01

Contribution: 2026-03-15 20:02

Contribution: 2026-03-15 20:03

Contribution: 2026-03-15 20:04

Contribution: 2026-03-15 20:05

Contribution: 2026-03-15 20:06

Contribution: 2026-03-15 20:07

Contribution: 2026-03-16 20:00

Contribution: 2026-03-16 20:01

Contribution: 2026-03-16 20:02

Contribution: 2026-03-16 20:03

Contribution: 2026-03-16 20:04

Contribution: 2026-03-17 20:00

Contribution: 2026-03-17 20:01

Contribution: 2026-03-17 20:02

Contribution: 2026-03-17 20:03

Contribution: 2026-03-17 20:04

Contribution: 2026-03-17 20:05

Contribution: 2026-03-18 20:00

Contribution: 2026-03-18 20:01

Contribution: 2026-03-18 20:02

Contribution: 2026-03-20 20:00

Contribution: 2026-03-20 20:01

Contribution: 2026-03-20 20:02

Contribution: 2026-03-20 20:03

Contribution: 2026-03-20 20:04

Contribution: 2026-03-20 20:05

Contribution: 2026-03-20 20:06

Contribution: 2026-03-23 20:00

Contribution: 2026-03-23 20:01

Contribution: 2026-03-23 20:02

Contribution: 2026-03-23 20:03

Contribution: 2026-03-23 20:04

Contribution: 2026-03-23 20:05

Contribution: 2026-03-23 20:06

Contribution: 2026-03-23 20:07

Contribution: 2026-03-23 20:08

Contribution: 2026-03-24 20:00

Contribution: 2026-03-24 20:01

Contribution: 2026-03-24 20:02

Contribution: 2026-03-24 20:03

Contribution: 2026-03-25 20:00

Contribution: 2026-03-25 20:01

Contribution: 2026-03-25 20:02

Contribution: 2026-03-25 20:03

Contribution: 2026-03-25 20:04

Contribution: 2026-03-26 20:00

Contribution: 2026-03-26 20:01

Contribution: 2026-03-26 20:02

Contribution: 2026-03-26 20:03

Contribution: 2026-03-26 20:04

Contribution: 2026-03-26 20:05

Contribution: 2026-03-26 20:06

Contribution: 2026-03-28 20:00

Contribution: 2026-03-28 20:01

Contribution: 2026-03-28 20:02

Contribution: 2026-03-29 20:00

Contribution: 2026-03-29 20:01

Contribution: 2026-03-29 20:02

Contribution: 2026-03-29 20:03

Contribution: 2026-03-29 20:04

Contribution: 2026-03-29 20:05

Contribution: 2026-03-30 20:00

Contribution: 2026-03-30 20:01

Contribution: 2026-03-30 20:02

Contribution: 2026-03-30 20:03

Contribution: 2026-03-30 20:04

Contribution: 2026-03-30 20:05

Contribution: 2026-03-30 20:06

Contribution: 2026-03-31 20:00

Contribution: 2026-03-31 20:01

Contribution: 2026-04-01 20:00

Contribution: 2026-04-01 20:01

Contribution: 2026-04-01 20:02

Contribution: 2026-04-01 20:03

Contribution: 2026-04-01 20:04

Contribution: 2026-04-02 20:00

Contribution: 2026-04-04 20:00

Contribution: 2026-04-04 20:01

Contribution: 2026-04-04 20:02

Contribution: 2026-04-05 20:00

Contribution: 2026-04-05 20:01

Contribution: 2026-04-07 20:00

Contribution: 2026-04-07 20:01

Contribution: 2026-04-07 20:02

Contribution: 2026-04-07 20:03

Contribution: 2026-04-07 20:04

Contribution: 2026-04-07 20:05

Contribution: 2026-04-07 20:06

Contribution: 2026-04-07 20:07

Contribution: 2026-04-07 20:08

Contribution: 2026-04-07 20:09

Contribution: 2026-04-08 20:00

Contribution: 2026-04-08 20:01

Contribution: 2026-04-08 20:02

Contribution: 2026-04-09 20:00

Contribution: 2026-04-09 20:01

Contribution: 2026-04-09 20:02

Contribution: 2026-04-09 20:03

Contribution: 2026-04-09 20:04

Contribution: 2026-04-10 20:00

Contribution: 2026-04-10 20:01

Contribution: 2026-04-10 20:02

Contribution: 2026-04-12 20:00

Contribution: 2026-04-12 20:01

Contribution: 2026-04-12 20:02

Contribution: 2026-04-12 20:03

Contribution: 2026-04-12 20:04

Contribution: 2026-04-13 20:00

Contribution: 2026-04-13 20:01

Contribution: 2026-04-13 20:02

Contribution: 2026-04-13 20:03

Contribution: 2026-04-14 20:00

Contribution: 2026-04-14 20:01

Contribution: 2026-04-14 20:02

Contribution: 2026-04-14 20:03

Contribution: 2026-04-14 20:04

Contribution: 2026-04-15 20:00

Contribution: 2026-04-15 20:01

Contribution: 2026-04-15 20:02

Contribution: 2026-04-15 20:03

Contribution: 2026-04-15 20:04

Contribution: 2026-04-15 20:05

Contribution: 2026-04-15 20:06

Contribution: 2026-04-15 20:07

Contribution: 2026-04-15 20:08

Contribution: 2026-04-17 20:00

Contribution: 2026-04-17 20:01

Contribution: 2026-04-17 20:02

Contribution: 2026-04-17 20:03

Contribution: 2026-04-17 20:04

Contribution: 2026-04-18 20:00

Contribution: 2026-04-18 20:01

Contribution: 2026-04-18 20:02

Contribution: 2026-04-18 20:03

Contribution: 2026-04-18 20:04

Contribution: 2026-04-18 20:05

Contribution: 2026-04-18 20:06

Contribution: 2026-04-18 20:07

Contribution: 2026-04-18 20:08

Contribution: 2026-04-18 20:09

Contribution: 2026-04-19 20:00

Contribution: 2026-04-19 20:01

Contribution: 2026-04-19 20:02

Contribution: 2026-04-19 20:03

Contribution: 2026-04-19 20:04

Contribution: 2026-04-19 20:05

Contribution: 2026-04-19 20:06

Contribution: 2026-04-19 20:07

Contribution: 2026-04-19 20:08

Contribution: 2026-04-21 20:00

Contribution: 2026-04-22 20:00

Contribution: 2026-04-22 20:01

Contribution: 2026-04-22 20:02

Contribution: 2026-04-22 20:03

Contribution: 2026-04-22 20:04

Contribution: 2026-04-22 20:05

Contribution: 2026-04-22 20:06

Contribution: 2026-04-22 20:07

Contribution: 2026-04-22 20:08

Contribution: 2026-04-22 20:09

Contribution: 2026-04-23 20:00

Contribution: 2026-04-23 20:01

Contribution: 2026-04-25 20:00

Contribution: 2026-04-25 20:01

Contribution: 2026-04-25 20:02

Contribution: 2026-04-25 20:03

Contribution: 2026-04-25 20:04

Contribution: 2026-04-25 20:05

Contribution: 2026-04-26 20:00

Contribution: 2026-04-26 20:01

Contribution: 2026-04-26 20:02

Contribution: 2026-04-26 20:03

Contribution: 2026-04-26 20:04

Contribution: 2026-04-26 20:05

Contribution: 2026-04-26 20:06

Contribution: 2026-04-26 20:07

Contribution: 2026-04-27 20:00

Contribution: 2026-04-28 20:00

Contribution: 2026-04-28 20:01

Contribution: 2026-04-28 20:02

Contribution: 2026-04-28 20:03

Contribution: 2026-04-28 20:04

Contribution: 2026-04-29 20:00

Contribution: 2026-04-29 20:01

Contribution: 2026-04-29 20:02

Contribution: 2026-04-29 20:03

Contribution: 2026-04-30 20:00

Contribution: 2026-04-30 20:01

Contribution: 2026-04-30 20:02

Contribution: 2026-04-30 20:03

Contribution: 2026-04-30 20:04

Contribution: 2026-04-30 20:05

Contribution: 2026-04-30 20:06

Contribution: 2026-05-01 20:00

Contribution: 2026-05-01 20:01

Contribution: 2026-05-01 20:02

Contribution: 2026-05-01 20:03

Contribution: 2026-05-01 20:04

Contribution: 2026-05-01 20:05

Contribution: 2026-05-01 20:06

Contribution: 2026-05-01 20:07

Contribution: 2026-05-01 20:08

Contribution: 2026-05-02 20:00

Contribution: 2026-05-02 20:01

Contribution: 2026-05-02 20:02

Contribution: 2026-05-02 20:03

Contribution: 2026-05-02 20:04

Contribution: 2026-05-03 20:00

Contribution: 2026-05-03 20:01

Contribution: 2026-05-03 20:02

Contribution: 2026-05-03 20:03

Contribution: 2026-05-04 20:00

Contribution: 2026-05-04 20:01

Contribution: 2026-05-06 20:00

Contribution: 2026-05-06 20:01

Contribution: 2026-05-06 20:02

Contribution: 2026-05-07 20:00

Contribution: 2026-05-07 20:01

Contribution: 2026-05-07 20:02

Contribution: 2026-05-07 20:03

Contribution: 2026-05-07 20:04

Contribution: 2026-05-07 20:05

Contribution: 2026-05-07 20:06

Contribution: 2026-05-07 20:07

Contribution: 2026-05-07 20:08

Contribution: 2026-05-08 20:00

Contribution: 2026-05-08 20:01

Contribution: 2026-05-08 20:02

Contribution: 2026-05-08 20:03

Contribution: 2026-05-08 20:04

Contribution: 2026-05-10 20:00

Contribution: 2026-05-10 20:01

Contribution: 2026-05-10 20:02

Contribution: 2026-05-10 20:03

Contribution: 2026-05-10 20:04

Contribution: 2026-05-10 20:05

Contribution: 2026-05-11 20:00

Contribution: 2026-05-11 20:01

Contribution: 2026-05-11 20:02

Contribution: 2026-05-11 20:03

Contribution: 2026-05-11 20:04

Contribution: 2026-05-11 20:05

Contribution: 2026-05-12 20:00

Contribution: 2026-05-12 20:01

Contribution: 2026-05-15 20:00

Contribution: 2026-05-15 20:01

Contribution: 2026-05-15 20:02

Contribution: 2026-05-15 20:03

Contribution: 2026-05-15 20:04

Contribution: 2026-05-15 20:05

Contribution: 2026-05-16 20:00

Contribution: 2026-05-19 20:00

Contribution: 2026-05-20 20:00

Contribution: 2026-05-20 20:01

Contribution: 2026-05-20 20:02

Contribution: 2026-05-20 20:03

Contribution: 2026-05-20 20:04

Contribution: 2026-05-20 20:05

Contribution: 2026-05-20 20:06

Contribution: 2026-05-23 20:00

Contribution: 2026-05-23 20:01

Contribution: 2026-05-23 20:02

Contribution: 2026-05-23 20:03

Contribution: 2026-05-23 20:04

Contribution: 2026-05-23 20:05

Contribution: 2026-05-23 20:06

Contribution: 2026-05-23 20:07

Contribution: 2026-05-23 20:08

Contribution: 2026-05-24 20:00

Contribution: 2026-05-24 20:01

Contribution: 2026-05-24 20:02

Contribution: 2026-05-24 20:03

Contribution: 2026-05-24 20:04

Contribution: 2026-05-25 20:00

Contribution: 2026-05-25 20:01

Contribution: 2026-05-25 20:02

Contribution: 2026-05-25 20:03

Contribution: 2026-05-25 20:04

Contribution: 2026-05-25 20:05

Contribution: 2026-05-25 20:06

Contribution: 2026-05-26 20:00

Contribution: 2026-05-26 20:01

Contribution: 2026-05-26 20:02

Contribution: 2026-05-26 20:03

Contribution: 2026-05-26 20:04

Contribution: 2026-05-26 20:05

Contribution: 2026-05-26 20:06

Contribution: 2026-05-27 20:00

Contribution: 2026-05-27 20:01

Contribution: 2026-05-27 20:02

Contribution: 2026-05-27 20:03

Contribution: 2026-05-27 20:04

Contribution: 2026-05-28 20:00

Contribution: 2026-05-28 20:01

Contribution: 2026-05-28 20:02

Contribution: 2026-05-28 20:03

Contribution: 2026-05-28 20:04

Contribution: 2026-05-28 20:05

Contribution: 2026-05-28 20:06

Contribution: 2026-05-29 20:00

Contribution: 2026-05-29 20:01

Contribution: 2026-05-29 20:02

Contribution: 2026-05-29 20:03

Contribution: 2026-05-29 20:04

Contribution: 2026-05-29 20:05

Contribution: 2026-05-30 20:00

Contribution: 2026-05-30 20:01

Contribution: 2026-05-31 20:00

Contribution: 2026-05-31 20:01

Contribution: 2026-05-31 20:02

Contribution: 2026-05-31 20:03

Contribution: 2026-05-31 20:04

Contribution: 2026-05-31 20:05

Contribution: 2026-05-31 20:06

Contribution: 2026-06-01 20:00

Contribution: 2026-06-01 20:01

Contribution: 2026-06-01 20:02

Contribution: 2026-06-01 20:03

Contribution: 2026-06-01 20:04

Contribution: 2026-06-01 20:05

Contribution: 2026-06-01 20:06

Contribution: 2026-06-01 20:07

Contribution: 2026-06-02 20:00

Contribution: 2026-06-02 20:01

Contribution: 2026-06-02 20:02

Contribution: 2026-06-03 20:00

Contribution: 2026-06-03 20:01

Contribution: 2026-06-03 20:02

Contribution: 2026-06-03 20:03

Contribution: 2026-06-03 20:04

Contribution: 2026-06-03 20:05

Contribution: 2026-06-03 20:06

Contribution: 2026-06-03 20:07

Contribution: 2026-06-04 20:00

Contribution: 2026-06-04 20:01

Contribution: 2026-06-04 20:02

Contribution: 2026-06-04 20:03

Contribution: 2026-06-04 20:04

Contribution: 2026-06-04 20:05

Contribution: 2026-06-04 20:06

Contribution: 2026-06-04 20:07

Contribution: 2026-06-05 20:00

Contribution: 2026-06-05 20:01

Contribution: 2026-06-05 20:02

Contribution: 2026-06-05 20:03

Contribution: 2026-06-05 20:04

Contribution: 2026-06-08 20:00

Contribution: 2026-06-08 20:01

Contribution: 2026-06-08 20:02

Contribution: 2026-06-08 20:03

Contribution: 2026-06-08 20:04

Contribution: 2026-06-08 20:05

Contribution: 2026-06-13 20:00

Contribution: 2026-06-14 20:00

Contribution: 2026-06-14 20:01

Contribution: 2026-06-14 20:02

Contribution: 2026-06-14 20:03

Contribution: 2026-06-15 20:00

Contribution: 2026-06-15 20:01

Contribution: 2026-06-15 20:02

Contribution: 2026-06-15 20:03

Contribution: 2026-06-15 20:04

Contribution: 2026-06-15 20:05

Contribution: 2026-06-16 20:00

Contribution: 2026-06-16 20:01

Contribution: 2026-06-18 20:00

Contribution: 2026-06-18 20:01

Contribution: 2026-06-18 20:02

Contribution: 2026-06-18 20:03

Contribution: 2026-06-18 20:04

Contribution: 2026-06-18 20:05

Contribution: 2026-06-18 20:06

Contribution: 2026-06-18 20:07

Contribution: 2026-06-18 20:08

Contribution: 2026-06-19 20:00

Contribution: 2026-06-19 20:01

Contribution: 2026-06-19 20:02

Contribution: 2026-06-19 20:03

Contribution: 2026-06-19 20:04

Contribution: 2026-06-19 20:05

Contribution: 2026-06-19 20:06

Contribution: 2026-06-19 20:07

Contribution: 2026-06-19 20:08

Contribution: 2026-06-19 20:09

Contribution: 2026-06-20 20:00

Contribution: 2026-06-20 20:01

Contribution: 2026-06-20 20:02

Contribution: 2026-06-20 20:03

Contribution: 2026-06-20 20:04

Contribution: 2026-06-20 20:05

Contribution: 2026-06-20 20:06

Contribution: 2026-06-20 20:07

Contribution: 2026-06-20 20:08

Contribution: 2026-06-20 20:09

Contribution: 2026-06-21 20:00

Contribution: 2026-06-21 20:01

Contribution: 2026-06-21 20:02

Contribution: 2026-06-21 20:03

Contribution: 2026-06-22 20:00

Contribution: 2026-06-22 20:01

Contribution: 2026-06-22 20:02

Contribution: 2026-06-22 20:03

Contribution: 2026-06-22 20:04

Contribution: 2026-06-22 20:05

Contribution: 2026-06-22 20:06

Contribution: 2026-06-22 20:07

Contribution: 2026-06-23 20:00

Contribution: 2026-06-23 20:01

Contribution: 2026-06-23 20:02

Contribution: 2026-06-23 20:03

Contribution: 2026-06-23 20:04

Contribution: 2026-06-23 20:05

Contribution: 2026-06-24 20:00

Contribution: 2026-06-24 20:01

Contribution: 2026-06-24 20:02

Contribution: 2026-06-24 20:03

Contribution: 2026-06-24 20:04

Contribution: 2026-06-24 20:05

Contribution: 2026-06-24 20:06

Contribution: 2026-06-25 20:00

Contribution: 2026-06-25 20:01

Contribution: 2026-06-25 20:02

Contribution: 2026-06-25 20:03

Contribution: 2026-06-25 20:04

Contribution: 2026-06-25 20:05

Contribution: 2026-06-27 20:00

Contribution: 2026-06-27 20:01

Contribution: 2026-06-27 20:02

Contribution: 2026-06-27 20:03

Contribution: 2026-06-27 20:04

Contribution: 2026-06-27 20:05

Contribution: 2026-06-27 20:06

Contribution: 2026-06-27 20:07

Contribution: 2026-06-27 20:08

Contribution: 2026-06-28 20:00

Contribution: 2026-06-28 20:01

Contribution: 2026-06-30 20:00

Contribution: 2026-06-30 20:01

Contribution: 2026-06-30 20:02

Contribution: 2026-06-30 20:03

Contribution: 2026-06-30 20:04

Contribution: 2026-06-30 20:05

Contribution: 2026-06-30 20:06

Contribution: 2026-06-30 20:07

Contribution: 2026-07-01 20:00

Contribution: 2026-07-02 20:00

Contribution: 2026-07-02 20:01

Contribution: 2026-07-02 20:02

Contribution: 2026-07-02 20:03

Contribution: 2026-07-02 20:04

Contribution: 2026-07-02 20:05

Contribution: 2026-07-04 20:00

Contribution: 2026-07-04 20:01

Contribution: 2026-07-04 20:02

Contribution: 2026-07-04 20:03

Contribution: 2026-07-04 20:04

Contribution: 2026-07-04 20:05

Contribution: 2026-07-04 20:06

Contribution: 2026-07-06 20:00

Contribution: 2026-07-06 20:01

Contribution: 2026-07-06 20:02

Contribution: 2026-07-06 20:03

Contribution: 2026-07-07 20:00

Contribution: 2026-07-07 20:01

Contribution: 2026-07-07 20:02

Contribution: 2026-07-08 20:00

Contribution: 2026-07-08 20:01

Contribution: 2026-07-08 20:02

Contribution: 2026-07-08 20:03

Contribution: 2026-07-08 20:04

Contribution: 2026-07-08 20:05

Contribution: 2026-07-08 20:06

Contribution: 2026-07-08 20:07

Contribution: 2026-07-08 20:08

Contribution: 2026-07-08 20:09

Contribution: 2026-07-09 20:00

Contribution: 2026-07-09 20:01

Contribution: 2026-07-09 20:02

Contribution: 2026-07-09 20:03

Contribution: 2026-07-09 20:04

Contribution: 2026-07-09 20:05

Contribution: 2026-07-10 20:00

Contribution: 2026-07-10 20:01

Contribution: 2026-07-10 20:02

Contribution: 2026-07-10 20:03

Contribution: 2026-07-10 20:04

Contribution: 2026-07-11 20:00

Contribution: 2026-07-11 20:01

Contribution: 2026-07-12 20:00

Contribution: 2026-07-12 20:01

Contribution: 2026-07-12 20:02

Contribution: 2026-07-12 20:03

Contribution: 2026-07-12 20:04

Contribution: 2026-07-12 20:05

Contribution: 2026-07-12 20:06

Contribution: 2026-07-13 20:00

Contribution: 2026-07-13 20:01

Contribution: 2026-07-13 20:02

Contribution: 2026-07-13 20:03

Contribution: 2026-07-13 20:04

Contribution: 2026-07-13 20:05

Contribution: 2026-07-13 20:06

Contribution: 2026-07-13 20:07

Contribution: 2026-07-13 20:08

Contribution: 2026-07-14 20:00

Contribution: 2026-07-14 20:01

Contribution: 2026-07-14 20:02

Contribution: 2026-07-14 20:03

Contribution: 2026-07-14 20:04

Contribution: 2026-07-14 20:05

Contribution: 2026-07-14 20:06

Contribution: 2026-07-14 20:07

Contribution: 2026-07-15 20:00

Contribution: 2026-07-17 20:00

Contribution: 2026-07-17 20:01

Contribution: 2026-07-17 20:02

Contribution: 2026-07-17 20:03

Contribution: 2026-07-17 20:04

Contribution: 2026-07-18 20:00

Contribution: 2026-07-18 20:01

Contribution: 2026-07-18 20:02

Contribution: 2026-07-18 20:03

Contribution: 2026-07-18 20:04

Contribution: 2026-07-19 20:00

Contribution: 2026-07-19 20:01

Contribution: 2026-07-19 20:02

Contribution: 2026-07-19 20:03

Contribution: 2026-07-19 20:04

Contribution: 2026-07-19 20:05

Contribution: 2026-07-19 20:06

Contribution: 2026-07-19 20:07

Contribution: 2026-07-20 20:00

Contribution: 2026-07-20 20:01

Contribution: 2026-07-20 20:02

Contribution: 2026-07-20 20:03

Contribution: 2026-07-20 20:04

Contribution: 2026-07-22 20:00

Contribution: 2026-07-22 20:01

Contribution: 2026-07-22 20:02

Contribution: 2026-07-22 20:03

Contribution: 2026-07-22 20:04

Contribution: 2026-07-22 20:05

Contribution: 2026-07-22 20:06

Contribution: 2026-07-22 20:07

Contribution: 2026-07-24 20:00

Contribution: 2026-07-24 20:01

Contribution: 2026-07-24 20:02

Contribution: 2026-07-24 20:03

Contribution: 2026-07-24 20:04

Contribution: 2026-07-24 20:05

Contribution: 2026-07-24 20:06

Contribution: 2026-07-24 20:07

Contribution: 2026-07-24 20:08

Contribution: 2026-07-24 20:09

Contribution: 2026-07-25 20:00

Contribution: 2026-07-25 20:01

Contribution: 2026-07-26 20:00

Contribution: 2026-07-26 20:01

Contribution: 2026-07-26 20:02

Contribution: 2026-07-26 20:03

Contribution: 2026-07-26 20:04

Contribution: 2026-07-26 20:05

Contribution: 2026-07-26 20:06

Contribution: 2026-07-26 20:07

Contribution: 2026-07-27 20:00

Contribution: 2026-07-27 20:01

Contribution: 2026-07-28 20:00

Contribution: 2026-07-28 20:01

Contribution: 2026-07-28 20:02

Contribution: 2026-07-28 20:03

Contribution: 2026-07-28 20:04

Contribution: 2026-07-28 20:05

Contribution: 2026-07-28 20:06

Contribution: 2026-07-28 20:07

Contribution: 2026-07-30 20:00

Contribution: 2026-07-30 20:01

Contribution: 2026-07-30 20:02

Contribution: 2026-07-30 20:03

Contribution: 2026-07-30 20:04

Contribution: 2026-07-30 20:05

Contribution: 2026-07-30 20:06

Contribution: 2026-07-30 20:07

Contribution: 2026-07-30 20:08

Contribution: 2026-07-31 20:00

Contribution: 2026-08-01 20:00

Contribution: 2026-08-01 20:01

Contribution: 2026-08-01 20:02

Contribution: 2026-08-01 20:03

Contribution: 2026-08-01 20:04

Contribution: 2026-08-01 20:05

Contribution: 2026-08-01 20:06

Contribution: 2026-08-01 20:07

Contribution: 2026-08-02 20:00

Contribution: 2026-08-02 20:01

Contribution: 2026-08-02 20:02

Contribution: 2026-08-02 20:03

Contribution: 2026-08-02 20:04

Contribution: 2026-08-02 20:05

Contribution: 2026-08-02 20:06

Contribution: 2026-08-02 20:07

Contribution: 2026-08-02 20:08

Contribution: 2026-08-02 20:09

Contribution: 2026-08-04 20:00

Contribution: 2026-08-05 20:00

Contribution: 2026-08-06 20:00

Contribution: 2026-08-06 20:01

Contribution: 2026-08-06 20:02

Contribution: 2026-08-06 20:03

Contribution: 2026-08-06 20:04

Contribution: 2026-08-06 20:05

Contribution: 2026-08-06 20:06

Contribution: 2026-08-06 20:07

Contribution: 2026-08-06 20:08

Contribution: 2026-08-06 20:09

Contribution: 2026-08-07 20:00

Contribution: 2026-08-07 20:01

Contribution: 2026-08-07 20:02

Contribution: 2026-08-07 20:03

Contribution: 2026-08-07 20:04

Contribution: 2026-08-08 20:00

Contribution: 2026-08-08 20:01

Contribution: 2026-08-08 20:02

Contribution: 2026-08-08 20:03

Contribution: 2026-08-08 20:04

Contribution: 2026-08-08 20:05

Contribution: 2026-08-09 20:00

Contribution: 2026-08-09 20:01

Contribution: 2026-08-09 20:02

Contribution: 2026-08-09 20:03

Contribution: 2026-08-09 20:04

Contribution: 2026-08-09 20:05

Contribution: 2026-08-09 20:06

Contribution: 2026-08-09 20:07

Contribution: 2026-08-10 20:00

Contribution: 2026-08-10 20:01

Contribution: 2026-08-10 20:02

Contribution: 2026-08-10 20:03

Contribution: 2026-08-10 20:04

Contribution: 2026-08-10 20:05

Contribution: 2026-08-10 20:06

Contribution: 2026-08-10 20:07

Contribution: 2026-08-10 20:08

Contribution: 2026-08-12 20:00

Contribution: 2026-08-12 20:01

Contribution: 2026-08-13 20:00

Contribution: 2026-08-13 20:01

Contribution: 2026-08-14 20:00

Contribution: 2026-08-14 20:01

Contribution: 2026-08-15 20:00

Contribution: 2026-08-15 20:01

Contribution: 2026-08-15 20:02

Contribution: 2026-08-15 20:03

Contribution: 2026-08-15 20:04

Contribution: 2026-08-15 20:05

Contribution: 2026-08-15 20:06

Contribution: 2026-08-15 20:07

Contribution: 2026-08-15 20:08

Contribution: 2026-08-15 20:09

Contribution: 2026-08-16 20:00

Contribution: 2026-08-16 20:01

Contribution: 2026-08-16 20:02

Contribution: 2026-08-16 20:03

Contribution: 2026-08-16 20:04

Contribution: 2026-08-16 20:05

Contribution: 2026-08-17 20:00

Contribution: 2026-08-17 20:01

Contribution: 2026-08-17 20:02

Contribution: 2026-08-17 20:03

Contribution: 2026-08-17 20:04

Contribution: 2026-08-17 20:05

Contribution: 2026-08-17 20:06

Contribution: 2026-08-17 20:07

Contribution: 2026-08-17 20:08

Contribution: 2026-08-18 20:00

Contribution: 2026-08-18 20:01

Contribution: 2026-08-18 20:02

Contribution: 2026-08-18 20:03

Contribution: 2026-08-18 20:04

Contribution: 2026-08-18 20:05

Contribution: 2026-08-18 20:06

Contribution: 2026-08-18 20:07

Contribution: 2026-08-18 20:08

Contribution: 2026-08-18 20:09

Contribution: 2026-08-19 20:00

Contribution: 2026-08-19 20:01

Contribution: 2026-08-20 20:00

Contribution: 2026-08-20 20:01

Contribution: 2026-08-20 20:02

Contribution: 2026-08-20 20:03

Contribution: 2026-08-20 20:04

Contribution: 2026-08-20 20:05

Contribution: 2026-08-20 20:06

Contribution: 2026-08-20 20:07

Contribution: 2026-08-20 20:08

Contribution: 2026-08-20 20:09

Contribution: 2026-08-21 20:00

Contribution: 2026-08-21 20:01

Contribution: 2026-08-21 20:02

Contribution: 2026-08-21 20:03

Contribution: 2026-08-21 20:04

Contribution: 2026-08-21 20:05

Contribution: 2026-08-21 20:06

Contribution: 2026-08-21 20:07

Contribution: 2026-08-21 20:08

Contribution: 2026-08-23 20:00

Contribution: 2026-08-23 20:01

Contribution: 2026-08-23 20:02

Contribution: 2026-08-23 20:03

Contribution: 2026-08-23 20:04

Contribution: 2026-08-23 20:05

Contribution: 2026-08-23 20:06

Contribution: 2026-08-25 20:00

Contribution: 2026-08-25 20:01

Contribution: 2026-08-25 20:02

Contribution: 2026-08-25 20:03

Contribution: 2026-08-25 20:04

Contribution: 2026-08-26 20:00

Contribution: 2026-08-26 20:01

Contribution: 2026-08-26 20:02

Contribution: 2026-08-26 20:03

Contribution: 2026-08-27 20:00

Contribution: 2026-08-27 20:01

Contribution: 2026-08-27 20:02

Contribution: 2026-08-27 20:03

Contribution: 2026-08-27 20:04

Contribution: 2026-08-27 20:05

Contribution: 2026-08-28 20:00

Contribution: 2026-08-28 20:01

Contribution: 2026-08-28 20:02

Contribution: 2026-08-28 20:03

Contribution: 2026-08-28 20:04

Contribution: 2026-08-28 20:05

Contribution: 2026-08-28 20:06

Contribution: 2026-08-28 20:07

Contribution: 2026-08-28 20:08

Contribution: 2026-08-29 20:00

Contribution: 2026-08-29 20:01

Contribution: 2026-08-29 20:02

Contribution: 2026-08-29 20:03

Contribution: 2026-08-29 20:04

Contribution: 2026-08-29 20:05

Contribution: 2026-08-30 20:00

Contribution: 2026-09-01 20:00

Contribution: 2026-09-01 20:01

Contribution: 2026-09-01 20:02

Contribution: 2026-09-01 20:03

Contribution: 2026-09-01 20:04

Contribution: 2026-09-01 20:05

Contribution: 2026-09-01 20:06

Contribution: 2026-09-01 20:07

Contribution: 2026-09-01 20:08

Contribution: 2026-09-02 20:00

Contribution: 2026-09-02 20:01

Contribution: 2026-09-02 20:02

Contribution: 2026-09-02 20:03

Contribution: 2026-09-02 20:04

Contribution: 2026-09-02 20:05

Contribution: 2026-09-04 20:00

Contribution: 2026-09-04 20:01

Contribution: 2026-09-04 20:02

Contribution: 2026-09-04 20:03

Contribution: 2026-09-04 20:04

Contribution: 2026-09-04 20:05

Contribution: 2026-09-04 20:06

Contribution: 2026-09-04 20:07

Contribution: 2026-09-05 20:00

Contribution: 2026-09-05 20:01

Contribution: 2026-09-05 20:02

Contribution: 2026-09-05 20:03

Contribution: 2026-09-05 20:04

Contribution: 2026-09-06 20:00

Contribution: 2026-09-06 20:01

Contribution: 2026-09-06 20:02

Contribution: 2026-09-06 20:03

Contribution: 2026-09-06 20:04

Contribution: 2026-09-06 20:05

Contribution: 2026-09-07 20:00

Contribution: 2026-09-07 20:01

Contribution: 2026-09-07 20:02

Contribution: 2026-09-07 20:03

Contribution: 2026-09-07 20:04

Contribution: 2026-09-07 20:05

Contribution: 2026-09-07 20:06

Contribution: 2026-09-07 20:07

Contribution: 2026-09-07 20:08

Contribution: 2026-09-07 20:09

Contribution: 2026-09-08 20:00

Contribution: 2026-09-08 20:01

Contribution: 2026-09-08 20:02

Contribution: 2026-09-08 20:03

Contribution: 2026-09-09 20:00

Contribution: 2026-09-09 20:01

Contribution: 2026-09-09 20:02

Contribution: 2026-09-10 20:00

Contribution: 2026-09-11 20:00

Contribution: 2026-09-11 20:01

Contribution: 2026-09-11 20:02

Contribution: 2026-09-13 20:00

Contribution: 2026-09-13 20:01

Contribution: 2026-09-13 20:02

Contribution: 2026-09-13 20:03

Contribution: 2026-09-13 20:04

Contribution: 2026-09-13 20:05

Contribution: 2026-09-13 20:06

Contribution: 2026-09-13 20:07

Contribution: 2026-09-13 20:08

Contribution: 2026-09-16 20:00

Contribution: 2026-09-17 20:00

Contribution: 2026-09-17 20:01

Contribution: 2026-09-17 20:02

Contribution: 2026-09-19 20:00

Contribution: 2026-09-19 20:01

Contribution: 2026-09-19 20:02

Contribution: 2026-09-19 20:03

Contribution: 2026-09-20 20:00

Contribution: 2026-09-20 20:01

Contribution: 2026-09-20 20:02

Contribution: 2026-09-21 20:00

Contribution: 2026-09-21 20:01

Contribution: 2026-09-21 20:02

Contribution: 2026-09-21 20:03

Contribution: 2026-09-21 20:04

Contribution: 2026-09-21 20:05

Contribution: 2026-09-21 20:06

Contribution: 2026-09-21 20:07

Contribution: 2026-09-21 20:08

Contribution: 2026-09-21 20:09

Contribution: 2026-09-22 20:00

Contribution: 2026-09-22 20:01

Contribution: 2026-09-22 20:02

Contribution: 2026-09-24 20:00

Contribution: 2026-09-24 20:01

Contribution: 2026-09-26 20:00

Contribution: 2026-09-26 20:01

Contribution: 2026-09-26 20:02

Contribution: 2026-09-26 20:03

Contribution: 2026-09-26 20:04

Contribution: 2026-09-26 20:05

Contribution: 2026-09-26 20:06

Contribution: 2026-09-26 20:07

Contribution: 2026-09-27 20:00

Contribution: 2026-09-28 20:00

Contribution: 2026-09-28 20:01

Contribution: 2026-09-28 20:02

Contribution: 2026-09-29 20:00

Contribution: 2026-09-29 20:01

Contribution: 2026-09-29 20:02

Contribution: 2026-09-29 20:03

Contribution: 2026-09-29 20:04

Contribution: 2026-09-29 20:05

Contribution: 2026-09-29 20:06

Contribution: 2026-09-30 20:00

Contribution: 2026-09-30 20:01

Contribution: 2026-10-01 20:00

Contribution: 2026-10-01 20:01

Contribution: 2026-10-01 20:02

Contribution: 2026-10-01 20:03

Contribution: 2026-10-01 20:04

Contribution: 2026-10-01 20:05

Contribution: 2026-10-02 20:00

Contribution: 2026-10-02 20:01

Contribution: 2026-10-02 20:02

Contribution: 2026-10-02 20:03

Contribution: 2026-10-02 20:04

Contribution: 2026-10-02 20:05

Contribution: 2026-10-02 20:06

Contribution: 2026-10-03 20:00

Contribution: 2026-10-03 20:01

Contribution: 2026-10-03 20:02

Contribution: 2026-10-03 20:03

Contribution: 2026-10-03 20:04

Contribution: 2026-10-03 20:05

Contribution: 2026-10-03 20:06

Contribution: 2026-10-05 20:00

Contribution: 2026-10-05 20:01

Contribution: 2026-10-05 20:02

Contribution: 2026-10-05 20:03

Contribution: 2026-10-06 20:00

Contribution: 2026-10-06 20:01

Contribution: 2026-10-06 20:02

Contribution: 2026-10-06 20:03

Contribution: 2026-10-06 20:04

Contribution: 2026-10-06 20:05

Contribution: 2026-10-06 20:06

Contribution: 2026-10-08 20:00

Contribution: 2026-10-08 20:01

Contribution: 2026-10-08 20:02

Contribution: 2026-10-08 20:03

Contribution: 2026-10-08 20:04

Contribution: 2026-10-09 20:00

Contribution: 2026-10-10 20:00

Contribution: 2026-10-10 20:01

Contribution: 2026-10-10 20:02

Contribution: 2026-10-10 20:03

Contribution: 2026-10-10 20:04

Contribution: 2026-10-10 20:05

Contribution: 2026-10-10 20:06

Contribution: 2026-10-11 20:00

Contribution: 2026-10-11 20:01

Contribution: 2026-10-11 20:02

Contribution: 2026-10-11 20:03

Contribution: 2026-10-11 20:04

Contribution: 2026-10-11 20:05

Contribution: 2026-10-11 20:06

Contribution: 2026-10-11 20:07

Contribution: 2026-10-12 20:00

Contribution: 2026-10-12 20:01

Contribution: 2026-10-12 20:02

Contribution: 2026-10-12 20:03

Contribution: 2026-10-12 20:04

Contribution: 2026-10-12 20:05

Contribution: 2026-10-12 20:06

Contribution: 2026-10-13 20:00

Contribution: 2026-10-13 20:01

Contribution: 2026-10-13 20:02

Contribution: 2026-10-13 20:03

Contribution: 2026-10-13 20:04

Contribution: 2026-10-13 20:05

Contribution: 2026-10-14 20:00

Contribution: 2026-10-14 20:01

Contribution: 2026-10-15 20:00

Contribution: 2026-10-15 20:01

Contribution: 2026-10-15 20:02

Contribution: 2026-10-15 20:03

Contribution: 2026-10-15 20:04

Contribution: 2026-10-15 20:05

Contribution: 2026-10-15 20:06

Contribution: 2026-10-15 20:07

Contribution: 2026-10-15 20:08

Contribution: 2026-10-16 20:00

Contribution: 2026-10-16 20:01

Contribution: 2026-10-16 20:02

Contribution: 2026-10-16 20:03

Contribution: 2026-10-16 20:04

Contribution: 2026-10-16 20:05

Contribution: 2026-10-18 20:00

Contribution: 2026-10-18 20:01

Contribution: 2026-10-19 20:00

Contribution: 2026-10-19 20:01

Contribution: 2026-10-19 20:02

Contribution: 2026-10-19 20:03

Contribution: 2026-10-19 20:04

Contribution: 2026-10-19 20:05

Contribution: 2026-10-19 20:06

Contribution: 2026-10-19 20:07

Contribution: 2026-10-19 20:08

Contribution: 2026-10-20 20:00

Contribution: 2026-10-20 20:01

Contribution: 2026-10-20 20:02

Contribution: 2026-10-20 20:03

Contribution: 2026-10-20 20:04

Contribution: 2026-10-20 20:05

Contribution: 2026-10-20 20:06

Contribution: 2026-10-20 20:07

Contribution: 2026-10-21 20:00

Contribution: 2026-10-21 20:01

Contribution: 2026-10-21 20:02

Contribution: 2026-10-21 20:03

Contribution: 2026-10-21 20:04

Contribution: 2026-10-21 20:05

Contribution: 2026-10-21 20:06

Contribution: 2026-10-21 20:07

Contribution: 2026-10-21 20:08

Contribution: 2026-10-22 20:00

Contribution: 2026-10-23 20:00

Contribution: 2026-10-23 20:01

Contribution: 2026-10-24 20:00

Contribution: 2026-10-24 20:01

Contribution: 2026-10-24 20:02

Contribution: 2026-10-25 20:00

Contribution: 2026-10-25 20:01

Contribution: 2026-10-25 20:02

Contribution: 2026-10-25 20:03

Contribution: 2026-10-25 20:04

Contribution: 2026-10-25 20:05

Contribution: 2026-10-25 20:06

Contribution: 2026-10-25 20:07

Contribution: 2026-10-26 20:00

Contribution: 2026-10-26 20:01

Contribution: 2026-10-26 20:02

Contribution: 2026-10-26 20:03

Contribution: 2026-10-26 20:04

Contribution: 2026-10-26 20:05

Contribution: 2026-10-26 20:06

Contribution: 2026-10-26 20:07

Contribution: 2026-10-26 20:08

Contribution: 2026-10-29 20:00

Contribution: 2026-10-29 20:01

Contribution: 2026-10-29 20:02

Contribution: 2026-10-29 20:03

Contribution: 2026-10-29 20:04

Contribution: 2026-10-29 20:05

Contribution: 2026-10-29 20:06

Contribution: 2026-10-29 20:07

Contribution: 2026-10-29 20:08

Contribution: 2026-10-30 20:00

Contribution: 2026-10-30 20:01

Contribution: 2026-10-30 20:02

Contribution: 2026-10-30 20:03

Contribution: 2026-10-30 20:04

Contribution: 2026-10-30 20:05

Contribution: 2026-10-31 20:00

Contribution: 2026-10-31 20:01

Contribution: 2026-10-31 20:02

Contribution: 2026-10-31 20:03

Contribution: 2026-10-31 20:04

Contribution: 2026-10-31 20:05

Contribution: 2026-10-31 20:06

Contribution: 2026-10-31 20:07

Contribution: 2026-10-31 20:08

Contribution: 2026-10-31 20:09

Contribution: 2026-11-02 20:00

Contribution: 2026-11-02 20:01

Contribution: 2026-11-03 20:00

Contribution: 2026-11-03 20:01

Contribution: 2026-11-03 20:02

Contribution: 2026-11-03 20:03

Contribution: 2026-11-03 20:04

Contribution: 2026-11-03 20:05

Contribution: 2026-11-03 20:06

Contribution: 2026-11-03 20:07

Contribution: 2026-11-03 20:08

Contribution: 2026-11-04 20:00

Contribution: 2026-11-04 20:01

Contribution: 2026-11-04 20:02

Contribution: 2026-11-04 20:03

Contribution: 2026-11-04 20:04

Contribution: 2026-11-07 20:00

Contribution: 2026-11-07 20:01

Contribution: 2026-11-07 20:02

Contribution: 2026-11-07 20:03

Contribution: 2026-11-07 20:04

Contribution: 2026-11-07 20:05

Contribution: 2026-11-07 20:06

Contribution: 2026-11-07 20:07

Contribution: 2026-11-08 20:00

Contribution: 2026-11-08 20:01

Contribution: 2026-11-08 20:02

Contribution: 2026-11-08 20:03

Contribution: 2026-11-08 20:04

Contribution: 2026-11-08 20:05

Contribution: 2026-11-08 20:06

Contribution: 2026-11-08 20:07

Contribution: 2026-11-08 20:08

Contribution: 2026-11-08 20:09

Contribution: 2026-11-10 20:00

Contribution: 2026-11-10 20:01

Contribution: 2026-11-10 20:02

Contribution: 2026-11-10 20:03

Contribution: 2026-11-10 20:04

Contribution: 2026-11-10 20:05

Contribution: 2026-11-10 20:06

Contribution: 2026-11-10 20:07

Contribution: 2026-11-10 20:08

Contribution: 2026-11-10 20:09

Contribution: 2026-11-11 20:00

Contribution: 2026-11-11 20:01

Contribution: 2026-11-11 20:02

Contribution: 2026-11-11 20:03

Contribution: 2026-11-11 20:04

Contribution: 2026-11-11 20:05

Contribution: 2026-11-13 20:00

Contribution: 2026-11-13 20:01

Contribution: 2026-11-13 20:02

Contribution: 2026-11-13 20:03

Contribution: 2026-11-13 20:04

Contribution: 2026-11-15 20:00

Contribution: 2026-11-15 20:01

Contribution: 2026-11-15 20:02

Contribution: 2026-11-15 20:03

Contribution: 2026-11-15 20:04

Contribution: 2026-11-15 20:05

Contribution: 2026-11-15 20:06

Contribution: 2026-11-15 20:07

Contribution: 2026-11-15 20:08

Contribution: 2026-11-15 20:09

Contribution: 2026-11-16 20:00

Contribution: 2026-11-16 20:01

Contribution: 2026-11-16 20:02

Contribution: 2026-11-16 20:03

Contribution: 2026-11-16 20:04

Contribution: 2026-11-16 20:05

Contribution: 2026-11-18 20:00

Contribution: 2026-11-18 20:01

Contribution: 2026-11-18 20:02

Contribution: 2026-11-18 20:03

Contribution: 2026-11-20 20:00

Contribution: 2026-11-20 20:01

Contribution: 2026-11-20 20:02

Contribution: 2026-11-20 20:03

Contribution: 2026-11-20 20:04

Contribution: 2026-11-21 20:00

Contribution: 2026-11-21 20:01

Contribution: 2026-11-21 20:02

Contribution: 2026-11-21 20:03

Contribution: 2026-11-21 20:04

Contribution: 2026-11-21 20:05

Contribution: 2026-11-21 20:06

Contribution: 2026-11-21 20:07

Contribution: 2026-11-21 20:08

Contribution: 2026-11-22 20:00

Contribution: 2026-11-22 20:01

Contribution: 2026-11-22 20:02

Contribution: 2026-11-22 20:03

Contribution: 2026-11-22 20:04

Contribution: 2026-11-22 20:05

Contribution: 2026-11-22 20:06

Contribution: 2026-11-22 20:07

Contribution: 2026-11-23 20:00

Contribution: 2026-11-23 20:01

Contribution: 2026-11-23 20:02

Contribution: 2026-11-23 20:03

Contribution: 2026-11-25 20:00

Contribution: 2026-11-25 20:01

Contribution: 2026-11-25 20:02

Contribution: 2026-11-25 20:03

Contribution: 2026-11-25 20:04

Contribution: 2026-11-25 20:05

Contribution: 2026-11-25 20:06

Contribution: 2026-11-27 20:00

Contribution: 2026-11-27 20:01

Contribution: 2026-11-27 20:02

Contribution: 2026-11-27 20:03

Contribution: 2026-11-27 20:04

Contribution: 2026-11-29 20:00

Contribution: 2026-11-29 20:01

Contribution: 2026-11-29 20:02

Contribution: 2026-11-29 20:03

Contribution: 2026-11-29 20:04

Contribution: 2026-11-29 20:05

Contribution: 2026-11-29 20:06

Contribution: 2026-11-29 20:07

Contribution: 2026-11-29 20:08

Contribution: 2026-11-30 20:00

Contribution: 2026-11-30 20:01

Contribution: 2026-11-30 20:02

Contribution: 2026-11-30 20:03

Contribution: 2026-11-30 20:04

Contribution: 2026-11-30 20:05

Contribution: 2026-12-01 20:00

Contribution: 2026-12-01 20:01

Contribution: 2026-12-01 20:02

Contribution: 2026-12-01 20:03

Contribution: 2026-12-01 20:04

Contribution: 2026-12-01 20:05

Contribution: 2026-12-01 20:06

Contribution: 2026-12-01 20:07

Contribution: 2026-12-02 20:00

Contribution: 2026-12-02 20:01

Contribution: 2026-12-02 20:02

Contribution: 2026-12-02 20:03

Contribution: 2026-12-02 20:04

Contribution: 2026-12-02 20:05

Contribution: 2026-12-03 20:00

Contribution: 2026-12-03 20:01

Contribution: 2026-12-03 20:02

Contribution: 2026-12-03 20:03

Contribution: 2026-12-03 20:04

Contribution: 2026-12-04 20:00

Contribution: 2026-12-04 20:01

Contribution: 2026-12-05 20:00

Contribution: 2026-12-05 20:01

Contribution: 2026-12-06 20:00

Contribution: 2026-12-06 20:01

Contribution: 2026-12-06 20:02

Contribution: 2026-12-06 20:03

Contribution: 2026-12-06 20:04

Contribution: 2026-12-06 20:05

Contribution: 2026-12-06 20:06

Contribution: 2026-12-07 20:00

Contribution: 2026-12-08 20:00

Contribution: 2026-12-08 20:01

Contribution: 2026-12-08 20:02

Contribution: 2026-12-09 20:00

Contribution: 2026-12-09 20:01

Contribution: 2026-12-09 20:02

Contribution: 2026-12-09 20:03

Contribution: 2026-12-10 20:00

Contribution: 2026-12-10 20:01

Contribution: 2026-12-10 20:02

Contribution: 2026-12-10 20:03

Contribution: 2026-12-10 20:04

Contribution: 2026-12-10 20:05

Contribution: 2026-12-10 20:06

Contribution: 2026-12-10 20:07

Contribution: 2026-12-11 20:00

Contribution: 2026-12-11 20:01

Contribution: 2026-12-11 20:02

Contribution: 2026-12-11 20:03

Contribution: 2026-12-12 20:00

Contribution: 2026-12-12 20:01

Contribution: 2026-12-12 20:02

Contribution: 2026-12-12 20:03

Contribution: 2026-12-13 20:00

Contribution: 2026-12-13 20:01

Contribution: 2026-12-14 20:00

Contribution: 2026-12-14 20:01

Contribution: 2026-12-14 20:02

Contribution: 2026-12-14 20:03

Contribution: 2026-12-14 20:04

Contribution: 2026-12-14 20:05

Contribution: 2026-12-14 20:06

Contribution: 2026-12-15 20:00

Contribution: 2026-12-15 20:01

Contribution: 2026-12-15 20:02

Contribution: 2026-12-15 20:03

Contribution: 2026-12-15 20:04

Contribution: 2026-12-15 20:05

Contribution: 2026-12-17 20:00

Contribution: 2026-12-17 20:01

Contribution: 2026-12-17 20:02

Contribution: 2026-12-17 20:03

Contribution: 2026-12-18 20:00

Contribution: 2026-12-18 20:01

Contribution: 2026-12-19 20:00

Contribution: 2026-12-19 20:01

Contribution: 2026-12-19 20:02

Contribution: 2026-12-20 20:00

Contribution: 2026-12-20 20:01

Contribution: 2026-12-20 20:02

Contribution: 2026-12-20 20:03

Contribution: 2026-12-20 20:04

Contribution: 2026-12-21 20:00

Contribution: 2026-12-21 20:01

Contribution: 2026-12-21 20:02

Contribution: 2026-12-21 20:03

Contribution: 2026-12-21 20:04

Contribution: 2026-12-21 20:05

Contribution: 2026-12-21 20:06

Contribution: 2026-12-21 20:07

Contribution: 2026-12-21 20:08

Contribution: 2026-12-21 20:09

Contribution: 2026-12-22 20:00

Contribution: 2026-12-22 20:01

Contribution: 2026-12-22 20:02

Contribution: 2026-12-22 20:03

Contribution: 2026-12-22 20:04

Contribution: 2026-12-22 20:05

Contribution: 2026-12-22 20:06

Contribution: 2026-12-22 20:07

