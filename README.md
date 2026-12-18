# Sweety

Sweety is a personal blood glucose journal. Record up to four readings per day, revisit a week, and compare daily, month-to-date and previous-month reports. Values are in mg/dl.

The React 18 client uses Vite, React Router, Motion, Recharts and plain CSS. The Express API uses PostgreSQL through `pg`, bcrypt and a signed JWT cookie.

## Install

Use Node.js 20.13 or later, npm, and a running PostgreSQL instance with the `createdb` and `psql` command-line tools. Run these commands from the repository root.

```sh
npm ci --prefix server
npm ci --prefix client
```

## Set up PostgreSQL

The examples assume a local PostgreSQL role that can create databases. Supply the appropriate host, port and role to the PostgreSQL tools if your defaults differ. Apply the initial migration once per empty database.

```sh
createdb sweety
createdb sweety_test
psql -v ON_ERROR_STOP=1 -d sweety -f server/db/001_initial.sql
psql -v ON_ERROR_STOP=1 -d sweety_test -f server/db/001_initial.sql
psql -v ON_ERROR_STOP=1 -d sweety -f server/db/002_care.sql
psql -v ON_ERROR_STOP=1 -d sweety_test -f server/db/002_care.sql
```

Copy [server/.env.example](server/.env.example) to `server/.env`. In PowerShell use `Copy-Item server/.env.example server/.env`. On macOS or Linux use `cp server/.env.example server/.env`.

Set `DATABASE_URL` and `TEST_DATABASE_URL` to the two databases above. If your role needs a password, use the form `postgresql://USER:PASSWORD@localhost:5432/sweety` and URL-encode special characters. Give the test database a distinct name ending in `_test`.

Generate a signing secret and paste the output into `JWT_SECRET` in `server/.env`.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Keep `NODE_ENV=development` for local HTTP. The API defaults to port 3001. If you change `PORT`, copy [client/.env.example](client/.env.example) to `client/.env` and point `API_PROXY_TARGET` at the new API address.

## Run locally

In the first terminal, load fictional demo data and start the API. Skip the seed command to start with an empty journal and register your own account.

```sh
cd server
npm run seed
npm start
```

For automatic server restarts during development, use `npm run dev` in place of `npm start`.

In a second terminal, from the repository root, start Vite.

```sh
cd client
npm run dev
```

Open the local URL printed by Vite, usually [localhost:5173](http://localhost:5173). Vite forwards `/api` requests to Express.

**Demo login** — `demo@example.test` / `Sweety-demo-2026!`

The seed uses Asia/Kolkata dates from the first day of the previous month through today. On a fresh database it leaves today's dinner slot open. Rerunning fills missing sample slots and preserves existing values. It stops if the demo email already has a different password.

Try adding dinner in **Journal**, editing the value, then opening **Reports → Month to date**. Hover, tap or focus the chart and use the arrow keys to inspect each day.

## Daily care

For an existing installation, apply `server/db/002_care.sql` to both databases before starting the updated API. The deployment migration runner applies it automatically.

Open **Daily care** to see today's plan. It uses the last occupied slot in journal order, since readings have no timestamps. The plan always uses the current local day, even if you browse another date in Journal.

- Enter optional fasting and after-meal ceilings agreed with your care team. The examples follow the [CDC plate method](https://www.cdc.gov/diabetes/healthy-eating/diabetes-meal-planning.html). A reading above your chosen ceiling switches the example menu. No meal suggestion changes a medication dose. The app pauses suggestions for values [under 70](https://www.cdc.gov/diabetes/treatment/treatment-low-blood-sugar-hypoglycemia.html) or [at least 250 mg/dl](https://www.cdc.gov/diabetes/about/diabetic-ketoacidosis.html). A recorded value may be out of date.
- Add daily pill, water and balanced meal times in the device timezone. Check off each reminder separately. In-app reminders require an open, signed-in tab. Optional generic browser notifications require permission and an active browser. They can be delayed or missed. Use an independent medication alarm.
- Set personal water, protein, vitamin C, D and B12 goals. Edit daily totals using food labels or a food diary. These replace previous totals. Clearing an amount removes it. A check-off does not change intake. Reaching a logged goal does not establish nutritional adequacy.
- Goals and reminders persist. Totals and check-offs start fresh each local day. PostgreSQL retains prior daily logs. The interface only displays today's log.

## Tests and production build

Run from the repository root after applying the schema to the separate test database.

```sh
npm test --prefix server
npm test --prefix client
npm run build --prefix client
```

The backend suite uses Vitest and Supertest with real PostgreSQL. It creates temporary users and checks authentication, isolation, validation, competing writes, pagination and report boundaries. Each test suite removes its own accounts. The client suite uses Vitest, jsdom and React Testing Library with simulated API responses. Both suites run independently of the development servers.

## Deploy

For a recruiter demo, use fictional data. The [Render Blueprint](render.yaml) selects a free web service, generates a signing secret, and initializes the database at startup. Connect the Sweety repository to Render and supply a dedicated Neon Free project's **direct** PostgreSQL URL as the secret `DATABASE_URL` with `sslmode=verify-full`. The migration uses a session lock, so use the direct endpoint throughout. Keep credentials out of source control. Free web services can take about a minute to wake after inactivity.

Use a Node web service and a dedicated PostgreSQL database. Set `NODE_ENV=production`, `DATABASE_URL` and a fresh `JWT_SECRET` in the host's environment settings. The host can supply `PORT`. Run the following commands from the repository root in the build, pre-deploy and start phases respectively.

```sh
npm run build
npm run migrate
npm start
```

Express serves `client/dist` and `/api` on the same origin. Use the host's HTTPS domain for Secure cookies. The migration initializes an empty database and skips existing Sweety tables. The public deployment starts with registration and an empty journal per account.

## Notes

- The four slots are Morning (fasting), After breakfast, After lunch and After dinner. The server accepts whole numbers from 40 through 600. The app assigns no clinical interpretation to a value.
- The browser sends its timezone in `X-Timezone`. The API defaults to Asia/Kolkata when the header is absent and rejects invalid zones. Calendar dates travel as `YYYY-MM-DD` strings and use PostgreSQL `DATE` columns.
- Daily covers the selected date. Month to date includes the first through the selected date. Previous month covers the entire preceding calendar month. The summary averages individual readings. Each chart point averages one day's readings, with gaps for missing days.
- Reading queries are scoped to the signed-in user. Saves lock that user's row while checking the four-reading limit and slot uniqueness. An edit excludes its own ID. The database also enforces unique slots and valid values.
- Sessions last seven days in an HttpOnly, SameSite=Lax cookie. Logout clears the cookie. A copied token remains valid until expiry.
- Possible improvements include a single weekly query in place of seven daily requests, server-side session revocation, and automated keyboard and screen-reader checks for the chart and editor.
