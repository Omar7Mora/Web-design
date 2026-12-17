# CampusFix

A local maintenance request hub for MSA University. Find a report, submit a problem or sign in as facility staff to record a repair. The app uses semantic HTML, CSS, browser JavaScript modules, Express and SQLite.

![CampusFix request board with sample requests, search, filters and status badges](docs/requests.png)

## Run locally

Use Node.js 22.13+ (24 LTS recommended) and npm. From the repository root, run these commands once.

```sh
cd CampusFix
npm ci
node -e "require('node:fs').writeFileSync('.env', 'SESSION_SECRET=' + require('node:crypto').randomBytes(32).toString('hex'), { flag: 'wx' })"
npm run seed
npm start
```

Open **http://127.0.0.1:3000**. The Express server serves both the pages and the API. For subsequent runs, use `npm start` in this directory. Stop with Ctrl+C.

- The command creates a local `.env` without overwriting an existing file. Alternatively, copy `.env.example` to `.env` and set a random session secret of at least 32 characters. Set `PORT` there if 3000 is busy.
- `npm ci` installs the locked dependencies. `npm install` also works. If native SQLite binaries are unavailable for your platform, use a supported Node LTS with Python and a C++ build toolchain.
- Seeding adds two fictional accounts and 18 requests on a fresh database. Rerunning it preserves your changes. For a fresh demo, stop the server, move `campusfix.db` somewhere safe, then seed again.
- This is a **local demonstration** with public demo credentials and in-memory login sessions. Requests, notes and reporter names are visible to everyone who can access the app. Use sample data only. Do not expose this installation to the internet.

## Demo accounts

Use **Log in** and select a role to fill the form, then submit it.

| Role | Email | Demo password |
| --- | --- | --- |
| Student | student@example.com | Student123! |
| Facility staff | staff@example.com | Staff123! |

1. **Browse** — Search titles, descriptions and rooms. Combine building, category and status filters. Open any card for the full report and history.
2. **Report** — Sign in as the student, select **Report a problem** and fill in all six fields. **My requests** shows your submissions. Only the owner can cancel an open request.
3. **Progress** — Sign in as staff and find the same request. Move it to **In Progress**, then **Resolved** with a note of at least 10 characters. Staff also have student capabilities.

## Verification

```sh
npm test
npm audit
```

The Jest/Supertest suite uses isolated databases. For keyboard, accessibility and end-to-end browser checks, install Playwright Chromium once or use an existing Chromium executable by setting `BROWSER_PATH`.

```sh
npx playwright install chromium
npm run test:browser
```

Optional compatibility runs use the same script. Set `BROWSER=firefox` after installing Playwright Firefox, or set `BROWSER_CHANNEL=msedge` or `BROWSER_CHANNEL=chrome` for those installed browsers. Leave `BROWSER_PATH` unset when using a channel. The tests start their own temporary server and never change your demo database.

## Project files

- [Original proposal](web.pdf)
- [Implementation report, API and verification evidence](docs/report.md)
- [Presentation slides](docs/slides.pdf)
- [Demo script and discussion questions](docs/demo.md)
- [Server](server) · [Browser modules](public/js) · [Tests](tests)

Inter and Lucide are served locally from npm packages. The campus and brand illustrations are SVGs in `public/`.
