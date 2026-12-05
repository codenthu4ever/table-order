# Saffron Table — restaurant ordering demo

A small web app for trying out table ordering, made for fun and for demos.

- A guest scans the QR code on their table, browses the menu on their phone and places an order.
- The order shows up on the **kitchen screen** within a few seconds, with a chime.
- The kitchen taps one button to move the order along (**Received → Preparing → Ready → Served**), and the guest's phone updates by itself.
- An **admin screen** lets you edit the menu, print QR codes, close tables and see today's sales.

> Demo app. Orders are not real. No payments, no logins for guests, no personal data.

It runs on **Cloudflare Workers** with a **D1** database (both free), and also runs fully on your own laptop.

---

## Screens

| Screen | Address | Who |
|---|---|---|
| Guest menu | `/?table=5` (from the QR code) | Guests, on a phone |
| Kitchen board | `/kitchen` | Kitchen, on a tablet or laptop. Needs the **kitchen PIN** |
| Admin | `/admin` | Owner. Needs the **admin PIN** |

**Guest:** menu by category with a sticky category bar, green dot for veg and red dot for non-veg, “Veg only” switch, search, sold-out dishes greyed out, plus/minus buttons, a note per dish (for example “less spicy”), cart with total, a confirmation step, live status for each order, a running total for the table, and “Call waiter” and “Ask for the bill” buttons.

**Kitchen:** large cards for open orders, oldest first, showing the table number, dishes, quantities, notes, veg/non-veg marks and minutes since ordered. Cards turn **amber after 10 minutes** and **red after 20**. A chime and a highlight when a new order arrives. Waiter calls and bill requests appear in a strip at the top with a “Done” button.

**Admin:** today’s summary (orders, total sales, top 5 dishes), a list of tables with **Close table** (marks the bill as paid and clears the table), a menu editor (name, description, price, category, veg, spice, sold out), a printable page of **QR codes** (made inside the app, no outside service), and **Reset demo data**.

---

## Try it on your Windows laptop

You need two free programs. Install each with the default options.

1. **Node.js** (the “LTS” version): <https://nodejs.org>
2. **Git**: <https://git-scm.com/download/win>

Then:

1. Open the **Start** menu, type `cmd` and open **Command Prompt**.
2. Copy the repository to your computer and open its folder:

```bash
git clone https://github.com/codenthu4ever/table-order.git
```

```bash
cd table-order
```

3. Install the app’s building blocks (only needed once, takes a minute or two):

```bash
npm install
```

4. Start the app:

```bash
npm run dev
```

The first time, this creates a file called `.dev.vars` with two random PINs and prints something like:

```
  Saffron Table (local)
  Guest menu:   http://localhost:5173/?table=5
  Kitchen:      http://localhost:5173/kitchen   PIN 116764
  Admin:        http://localhost:5173/admin     PIN 993550
```

5. Open those addresses in your browser. A good way to see it working: put the kitchen in one window and the guest menu in another, place an order, and watch it arrive.

- The local database is created automatically, with the menu already loaded. It lives in the hidden `.wrangler` folder.
- To change the local PINs, open `.dev.vars` in Notepad and edit the numbers. This file is never uploaded to GitHub.
- To stop the app, click the Command Prompt window and press **Ctrl + C**.
- To try it on your phone at home, both must be on the same Wi-Fi. Run `npm run dev -- --host` and open the “Network” address it prints, adding `/?table=5` at the end.

---

## Put it online with Cloudflare (step by step)

This takes about 10 minutes. Everything here fits in Cloudflare’s **free plan**.

### Before you start: which branch?

Cloudflare builds the app from one **branch** of the GitHub repository. The code is on the branch **`claude/vigilant-hopper-dcchts`**. You can either:

- **choose that branch** in step 6 below (simplest), or
- merge it into `main` on GitHub first (open the repo → **Pull requests** → **New pull request** → base: `main`, compare: `claude/vigilant-hopper-dcchts` → **Create pull request** → **Merge pull request**), then use `main`.

### 1. Create a Cloudflare account

1. Go to <https://dash.cloudflare.com/sign-up> and sign up (free). Confirm your email.

### 2. Connect the GitHub repository

1. In the Cloudflare dashboard, open **Workers & Pages** in the left menu. You may find it under **Compute (Workers)**.
2. Click **Create application**.
3. Choose **GitHub** (it may be called **Import a repository** or **Connect GitHub**).
4. If asked, sign in to GitHub and allow Cloudflare to see the repository **codenthu4ever/table-order**. You can choose “Only select repositories” and pick just this one.
5. Pick **table-order** from the list.

### 3. Fill in the build settings

| Setting | What to enter |
|---|---|
| **Project name** | `saffron-table` (it **must** be exactly this, because it has to match the `name` in `wrangler.jsonc`) |
| **Build command** | `npm run build` |
| **Deploy command** | `npx wrangler deploy` (usually filled in already) |
| **Branch** (production branch) | `claude/vigilant-hopper-dcchts`, or `main` if you merged it |
| **Root directory** | leave empty |

Click **Save and Deploy** (or **Deploy**). The first build takes about 1–2 minutes. You can watch the log.

### 4. Check the database

You don’t need to create the database yourself. On the first deploy Cloudflare creates a D1 database called **`saffron-table-db`** and connects it to the app. The app then creates its tables and loads the menu the first time someone opens it.

To see it: left menu → **Storage & databases** → **D1 SQL database**. You should see `saffron-table-db`.

<details>
<summary>If the build fails with an error about the D1 database</summary>

Create the database by hand and tell the app its ID:

1. Left menu → **Storage & databases** → **D1 SQL database** → **Create Database**.
2. Name: `saffron-table-db` → **Create**.
3. Copy the **Database ID** shown on the database page (a long code like `1a2b3c4d-...`).
4. On GitHub, open `wrangler.jsonc` on your branch, click the ✏️ pencil to edit, and add the ID under `"database_name"`:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "saffron-table-db",
    "database_id": "PASTE-YOUR-ID-HERE"
  }
],
```

5. Click **Commit changes**. Cloudflare builds and deploys again by itself.

</details>

### 5. Set the two PINs (secrets)

The PINs are not stored in the code. You set them in Cloudflare as **secrets**:

1. **Workers & Pages** → click **saffron-table** → **Settings**.
2. Find **Variables and Secrets** and click **Add**.
3. **Type:** choose **Secret**. **Variable name:** `KITCHEN_PIN`. **Value:** the PIN for the kitchen (use 6 digits or more, for example `482913`).
4. Click **Add variable** and add a second one: **Type:** **Secret**, **Variable name:** `ADMIN_PIN`, **Value:** a *different* PIN for the admin.
5. Click **Deploy** (or **Save and deploy**).

Until both secrets are set, the kitchen and admin screens refuse every PIN and show a message saying the PIN has not been set up. Secrets stay in place when the app is rebuilt.

### 6. Open your app

1. **Workers & Pages** → **saffron-table**. Your address is shown at the top (under **Domains** or **Visit**). It looks like `https://saffron-table.your-name.workers.dev`.
2. Open these, adding to the end of that address:
   - `/?table=1`: guest menu for table 1
   - `/kitchen`: kitchen screen (enter `KITCHEN_PIN`)
   - `/admin`: admin screen (enter `ADMIN_PIN`)
3. In **Admin → QR codes**, check that “Link address” is your `workers.dev` address, then click **Print QR codes**.

From now on, **every change pushed to that branch on GitHub is deployed automatically.**

### Tips for the kitchen screen

- Browsers only play sound after a tap. Logging in counts as that tap. If you reload the page, press **🔔 Turn on sound** in the top bar.
- Keep the kitchen tab visible. Screens stop checking for updates while their tab is hidden, which saves free-plan requests.

---

## Change the restaurant

Everything about the restaurant is in **one file: [`saffron.config.ts`](saffron.config.ts)**. It holds the name, currency, number of tables, time zone, how often screens check for updates, the order cooldown, the kitchen colour timings, and the full menu.

- **Locally:** save the file, then in Admin press **Reset demo data** to load the new menu.
- **Online:** edit the file on GitHub (✏️ pencil → **Commit changes**). After the automatic deploy, press **Reset demo data** in Admin. Smaller changes, like prices or sold out, can be made directly in **Admin → Menu** without touching the file.

---

## How it works

```
Phone / tablet (React)  ──every 4 s──►  Cloudflare Worker (/api/*)  ──►  D1 database
```

- **Live updates use simple polling** every 4 seconds (no WebSockets). The menu is re-checked every 30 seconds.
- **Prices are always calculated on the server** from the database. Prices or totals sent by a phone are ignored.
- **Everything is checked on the server:** table number 1–12, quantity 1–20, notes up to 100 characters, dishes must exist and not be sold out.
- **Order cooldown:** a table can place one order every 10 seconds, which stops double taps and spam.
- **PINs** are checked on the server against the `KITCHEN_PIN` and `ADMIN_PIN` secrets, in constant time. With no secret set, access is refused.
- **The database sets itself up.** On first use the Worker creates the tables and loads the menu, so there is no separate migration step.

### Free plan limits

| | Free allowance | What this app uses |
|---|---|---|
| Worker requests | 100,000 per day | One request per open screen every 4 s, about 900 per hour. Page loads and images are free. |
| D1 rows read | 5 million per day | Queries use indexes, so each check reads only open orders |
| D1 rows written | 100,000 per day | A few rows per order |
| D1 storage | 5 GB | Tiny |

For example, 10 phones and a kitchen screen open for 4 hours is about 40,000 requests, well inside the limit.

### Project structure

```
saffron.config.ts        Restaurant settings and menu (edit this)
wrangler.jsonc           Cloudflare settings: Worker name, database, static files
worker/                  The server (Cloudflare Worker)
  index.ts               API routes
  orders.ts              Order checks, pricing, status rules
  repo.ts                Database queries
  db.ts                  Tables, menu loading, reset
  auth.ts                PIN check
shared/types.ts          Types used by both server and app
src/                     The React app
  guest/  kitchen/  admin/  components/
test/                    Automated tests (Vitest, in the Workers runtime)
scripts/setup-dev.mjs    Creates local PINs before npm run dev
```

### API

| Method | Path | Who |
|---|---|---|
| GET | `/api/config`, `/api/menu` | Anyone |
| POST | `/api/orders` | Guest. Body: `{ "table": 5, "items": [{ "id": "dal-tadka", "qty": 2, "note": "less spicy" }] }` |
| GET | `/api/tables/:table` | Guest. That table’s open orders, statuses and running total |
| POST | `/api/tables/:table/requests` | Guest. Body: `{ "type": "waiter" }` or `{ "type": "bill" }` |
| GET | `/api/kitchen/board` | Kitchen PIN (`X-Pin` header) |
| POST | `/api/kitchen/orders/:id/status` | Kitchen PIN. Moves the order to its next status |
| POST | `/api/kitchen/requests/:id/done` | Kitchen PIN |
| GET | `/api/admin/check`, `/api/admin/tables`, `/api/admin/summary` | Admin PIN |
| PUT | `/api/admin/menu/:id` | Admin PIN. Edits a dish |
| POST | `/api/admin/tables/:table/close`, `/api/admin/reset` | Admin PIN |

---

## Tests

```bash
npm test
```

The tests run inside a local copy of the Cloudflare Workers runtime with a real (local) D1 database. They check:

- placing an order stores the right dishes and the server-calculated total;
- orders with a sold-out dish, an unknown dish, a bad table number or a quantity of 0 are refused with a clear message;
- a changed price sent from the phone is ignored;
- status only moves forward: Received → Preparing → Ready → Served;
- kitchen and admin requests are refused without the correct PIN (and each PIN only opens its own screen);
- two tables ordering at the same time don’t see each other’s orders;
- closing a table clears its running total;
- plus the order cooldown, double taps, waiter and bill requests, menu editing, the summary and reset.

Other commands: `npm run build` checks types and builds the app; `npm run deploy` deploys from your own computer (needs `npx wrangler login` first).

---

## Good to know

- **Table links are not secret.** Anyone who edits `?table=5` to `?table=6` can see table 6’s orders. That is fine for a demo without logins.
- **PINs:** use at least 6 digits. There is no lockout after wrong attempts.
- **“Today”** in the summary uses the `timeZone` in `saffron.config.ts` (Europe/Oslo by default).
- Closing a table while food is still being prepared is allowed. The kitchen still sees the order until it is served.
- **Something not working online?** Open **Workers & Pages → saffron-table → Deployments → View build history** to see the build log, or **Observability / Logs** for errors while the app runs.
