# Plan and checklist

Goal: every required feature works on the live site by the night of 13 Dec. 14 Dec is the buffer. 15 Dec is the hard deadline.
Tick items as they are merged into `main` and work online.

## Thu 10 Dec: setup (all together)
- [ ] A: repo created, B and C invited, starter files pushed
- [ ] All: review docs/schema.md and docs/api.md, agree changes
- [ ] A: Supabase project (Singapore), Vercel account
- [ ] A: scaffold `frontend/` and `backend/`, Prisma schema, first migration, seed one admin
- [ ] A: both apps deployed on Vercel, frontend calls backend `/health`
- [ ] B: test a deploy from your own commit
- [ ] B: sketch invoice and receipt screens
- [ ] C: LINE Official Account + Messaging API channel, test message to own phone
- [ ] C: email sender (Gmail app password) and test email
- [ ] C: draft quotation PDF from docs/templates.md

## Fri 11 Dec
- [ ] A: login, refresh, logout, roles, guards (by noon)
- [ ] A: app layout and navigation (by noon)
- [ ] A: admin user management
- [ ] A: quotation create, edit, delete, submit, approve, reject, lock
- [ ] A: activity logs written for every action
- [ ] B: invoice API and screens, direct and from quotation
- [ ] B: company settings and logo upload
- [ ] C: quotation PDF with company settings
- Tonight: a real quotation goes from screen to database to approval on the live site

## Sat 12 Dec
- [ ] A: LINE linking and LINE send on submit, approve, reject
- [ ] A: activity log page for admin, request logging middleware
- [ ] B: receipt API and screens, payment rules
- [ ] B: email sending on submit, approve, reject (document summary)
- [ ] B: in-app notifications list
- [ ] C: invoice and receipt PDFs
- Tonight: quotation -> invoice -> receipt works end to end online

## Sun 13 Dec
- [ ] B: realtime updates
- [ ] B: responsive layout and clear error messages
- [ ] A: permission and input validation check, response time check (<300 ms)
- [ ] A: Swagger at `/docs`, Dockerfile, `.env.example`
- [ ] C: sample data seed, setup guide (README), test as User and as Admin
- Tonight: all required features online. Stop adding features.

## Mon 14 Dec: buffer
- [ ] Fix bugs found on 13 Dec
- [ ] Demo video and live link
- [ ] Optional, only if everything else is done: dashboard

## Not doing unless everything is finished
Multi-language, per-company template editor, payment gateway.

## Deliverables (from spec)
- [ ] Source code, database schema
- [ ] Swagger / OpenAPI docs
- [ ] Setup guide, Dockerfile, `.env.example`
- [ ] Sample data and print templates
- [ ] Demo video or live deployment link
