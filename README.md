# Wekala

Two shops in one storefront: OK Store for clothing and Trend for sneakers, on an Express and MongoDB API with a React front end, in English and Arabic with full right-to-left support.

**Live demo:** `https://wekala-store-rho.vercel.app/`

## What it is

Wekala is a complete e-commerce project rather than a single page. A REST API serves two shops that share one site but never share a catalogue, a React storefront renders them, and an admin area runs both. A visitor can browse in English or Arabic, in a light or dark theme, open a product with several photos, add to the cart or the wishlist, check out with cash on delivery, and review what they bought. An admin can add products with their own photos, watch stock, and move orders through their statuses.

## Features

**Storefront**

- Two shops, each with its own landing page, categories, colour accent and catalogue: OK Store (tees, shirts, knitwear, outerwear, denim) and Trend (running, court, trail, skate and lifestyle sneakers). The API refuses a product type its shop does not sell.
- English and Arabic with real RTL: every interface string lives in `web/src/i18n/en.json` and `ar.json`, switching language sets `<html lang>` and `dir`, and the CSS uses logical properties so the layout mirrors instead of being duplicated.
- Light and dark theme from one header toggle, saved in `localStorage`, following the system preference until the visitor picks one.
- Search, filters (shop, type, price, rating, in stock), sorting and pagination. Search stays inside one shop or widens to both.
- Product pages with a photo gallery, description, details, rating and reviews, plus related products from the same shop.

**Shopping**

- A cart that survives a reload, totals computed on the server, 60 EGP shipping free over 1,500.
- Checkout with cash on delivery and a saved address. A double click still makes one order.
- An address book, and a governorate-then-city picker in both the address form and checkout. The city list stays empty until a governorate is chosen, then holds only that governorate's cities; changing the governorate clears a city that no longer fits. The API refuses a city that does not belong to the governorate it was sent with, and writes both names from its own copy of the data rather than from the request body.
- Accounts: register, sign in, profile, phone, password change, and a sign out that ends the session on every device.
- Order history and order detail, with cancellation before shipping that puts the stock back.
- Reviews, one per customer per product, with the product rating recalculated on every save.
- A wishlist saved on the account.

**Admin**

- Dashboard: revenue, orders, customers, active products, a per-shop split, low stock, best sellers, recent orders.
- Products: the full catalogue including retired items, create and edit, with multi-photo upload straight from the form, cover selection and photo order.
- Orders: every order filterable by status, with a status control that writes to the API.

## Tech stack

| Layer | What it uses |
| --- | --- |
| API | Node.js, Express, MongoDB with Mongoose, JWT and bcrypt, multer for uploads, helmet and rate limiting. The same app runs as a Vercel function |
| Storefront | React 18, Vite, React Router, React Context for auth, cart, theme and config, plain CSS with design tokens |
| Tests | Jest and Supertest against an in-memory MongoDB |

## How it fits together

**Two apps, one HTTP contract.** `server/` is the API on port 4000, `web/` is the storefront on 5173. The storefront only calls `/api` and `/uploads`, which Vite proxies to the API in development. In production `VITE_API_URL` points at the deployed API and `CLIENT_ORIGIN` on the API allows the storefront's address, so the two deploy and scale apart. On Vercel the API is one serverless function: the Mongo connection is cached across invocations, and an uploaded photo is stored in the database and served back by the API, because there is no disk to write to.

**Data model**

- `User`: name, email, bcrypt hash, role (`customer` or `admin`), phone, saved addresses, wishlist.
- `Product`: bilingual name, description and details, shop, type, brand, price, stock, an ordered photo gallery whose first photo is the cover, rating, active flag.
- `Order`: a snapshot of every line (name, photo, price), subtotal, shipping, total, a status timeline, the payment method and the address, plus a readable order number from a counter.
- `Review`: one per customer per product, and each save recalculates the product's average.
- `Counter`: the yearly sequence behind order numbers.

**Conventions.** Lists answer `{ items, total, page, limit, pages }`. Errors answer `{ error: { message, details? } }` with a matching status code, and validation failures are 422 with a `details` array of `{ field, message }`. Prices are whole pounds, and every total is recomputed on the server rather than taken from the request body.

## Screenshots

The images live in [`docs/screenshots`](docs/screenshots).

| **Home** | **Shop page** |
| :--: | :--: |
| ![Home page with the two shops and featured products](docs/screenshots/home.png) | ![OK Store landing page with its categories](docs/screenshots/shop.png) |
| **Product page** | **Cart and checkout** |
| ![Product page with the multi-photo gallery](docs/screenshots/product.png) | ![Cart and checkout with cash on delivery](docs/screenshots/checkout.png) |
| **Arabic, right to left** | **Dark theme** |
| ![Storefront in Arabic with a mirrored layout](docs/screenshots/arabic-rtl.png) | ![Storefront in dark theme](docs/screenshots/dark-theme.png) |
| **Admin dashboard** | **Admin product form** |
| ![Admin dashboard with revenue, orders and per-shop stats](docs/screenshots/admin-dashboard.png) | ![Product form with several uploaded photos](docs/screenshots/admin-product-form.png) |

## Getting started

Node.js 20 or newer, and a MongoDB you can reach: a local server, an Atlas connection string, or the in-memory database the repo ships for development.

```bash
git clone https://github.com/abdulaziz-ahmed-0/wekala.git
cd wekala
npm run install:all
cp server/.env.example server/.env        # Windows: copy server\.env.example server\.env
```

Start a throwaway database in the first terminal. Skip this step if MongoDB is already running.

```bash
cd server && npm run db
```

Then, from the project root, in three more terminals:

```bash
npm run seed      # catalogue, sample orders and reviews, and the accounts
npm run api       # API on http://localhost:4000
npm run store     # storefront on http://localhost:5173
```

Open <http://localhost:5173>.

The seed prints the accounts it created, with their emails only and never a password, so you know who to sign in as. It reads the admin account from `ADMIN_EMAIL` and `ADMIN_PASSWORD` when they are set, and falls back to a development admin when they are not; a production seed refuses to run without them. Seeding clears the database.

Every variable is documented in `server/.env.example`. The ones that change behaviour:

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/wekala` | Database connection |
| `JWT_SECRET` | temporary in development | Token signing key. Required, and at least 32 characters, in production |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin, comma separated for several |
| `TRUST_PROXY` | `0`, or `1` on Vercel | Proxies in front of the API. `1` on Vercel, Render, Railway or Fly |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | demo admin in development | The admin account the seed creates |
| `CARD_PAYMENTS_ENABLED` | off | Online card payment. Off means cash on delivery only, and the storefront does not draw the card option |
| `UPLOADS_DIR` | `server/uploads` | Where photos uploaded from the admin are written, when `IMAGE_STORAGE=disk` |
| `IMAGE_STORAGE` | `disk` locally, `db` on Vercel | Where an uploaded photo is kept: a file, or a document served back by `GET /uploads/:name` |
| `UPLOAD_MAX_BYTES` | `5242880` | Largest photo the admin may upload. Capped at 4 MB on Vercel, where the request body may not exceed 4.5 MB |

## API overview

Everything sits under `/api`. The auth column says who may call it: `public`, `customer` (any signed-in account) or `admin`.

| Method | Path | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/health` | public | Service check |
| `GET` | `/config` | public | What checkout can offer and how big a photo may be, for example `{"payments":{"cod":true,"card":false},"uploads":{"maxBytes":5242880}}` |
| `GET` | `/shops` | public | The two shops with counts, price bands and type counts |
| `GET` | `/products` | public | Catalogue: `shop, type, q, minPrice, maxPrice, rating, inStock, featured, brand, sort, page, limit` |
| `GET` | `/products/:slug` | public | One product with its reviews and related items |
| `GET` | `/products/:slug/reviews` | public | Reviews for one product |
| `POST` | `/products/:slug/reviews` | customer | `rating, body`, one per customer per product |
| `POST` | `/auth/register` | public | `name, email, password`, answers a token |
| `POST` | `/auth/login` | public | `email, password`, answers a token |
| `POST` | `/auth/logout` | customer | Ends the session on every device |
| `GET` | `/auth/me` | customer | Current account |
| `PATCH` | `/auth/me` | customer | `name, phone` |
| `PATCH` | `/auth/password` | customer | `currentPassword, newPassword` |
| `GET` | `/wishlist` | customer | Saved products |
| `POST` | `/wishlist/:productId` | customer | Save a product |
| `DELETE` | `/wishlist/:productId` | customer | Remove it |
| `POST` | `/orders` | customer | `items[], shippingAddress, payment` |
| `GET` | `/orders` | customer | My orders |
| `GET` | `/orders/:id` | customer | One order, owner or admin |
| `POST` | `/orders/:id/cancel` | customer | Before shipping, returns the stock |
| `GET` | `/admin/stats` | admin | Dashboard numbers, including a per-shop split |
| `POST` | `/admin/uploads` | admin | Multipart `image`, answers `{ image: "/uploads/..." }` |
| `GET` | `/admin/products` | admin | Includes retired products, `?shop=&type=&q=` |
| `POST` | `/admin/products` | admin | Create, `images` is the gallery |
| `PUT` | `/admin/products/:id` | admin | Update, omit `images` to keep the gallery |
| `DELETE` | `/admin/products/:id` | admin | Retire the product (soft delete) |
| `GET` | `/admin/orders` | admin | `?status=` |
| `PATCH` | `/admin/orders/:id/status` | admin | `pending, confirmed, shipped, delivered, cancelled` |

## Tests

```bash
cd server
npm test
```

Jest and Supertest run against an in-memory MongoDB, so the suite needs no database of its own.

## Deploy

Both halves run on Vercel's free plan, with no server to keep alive and no card on file. They are two projects built from the same repository: `web/` is the storefront, `server/` is the API as one serverless function.

### The API project

| Setting | Value |
| --- | --- |
| Root Directory | `server` |
| Framework Preset | Other |
| Build Command | none (leave it off; there is nothing to build) |
| Output Directory | none |
| Install Command | `npm install` |

`server/vercel.json` sends every path to `server/api/index.js`, which is the Express app wrapped as a function. `server/src/server.js` is untouched, so `npm run api` still starts an ordinary server on a laptop.

Environment variables:

| Variable | Value |
| --- | --- |
| `MONGODB_URI` | Your Atlas connection string |
| `JWT_SECRET` | 32+ random characters: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `CLIENT_ORIGIN` | The storefront's URL, for example `https://wekala-web.vercel.app` (comma separated for more) |

Nothing else is required. `NODE_ENV` is set to `production` by Vercel itself, and the API refuses to start if `JWT_SECRET` is missing or too short. `TRUST_PROXY` defaults to `1` on Vercel, `IMAGE_STORAGE` defaults to `db`, and the photo limit is capped at 4 MB by the platform's request size.

### The storefront project

| Setting | Value |
| --- | --- |
| Root Directory | `web` |
| Framework Preset | Vite |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Environment variable | `VITE_API_URL=https://<api-project>.vercel.app/api` |

`VITE_API_URL` is read when the bundle is built, so set it before the first deploy; changing it later needs a redeploy. The trailing `/api` is optional. With it set, requests and uploaded photos both go to the API's address; left empty, they go to `/api` on the storefront itself, which is what the Vite dev server proxies to `:4000`.

`web/vercel.json` adds the security headers and sends any storefront route (`/p/heavyweight-tee-black`, `/admin/products`) to `index.html`, so a deep link works instead of answering 404.

### What changes without a disk

An uploaded product photo is stored in MongoDB instead of on disk, and served back by `GET /uploads/:name`. Products keep the same `/uploads/<name>` path, so nothing else in the app changes. The photo limit on Vercel is 4 MB, because the whole request body has to fit in the platform's 4.5 MB function limit; `GET /api/config` reports the real number and the admin form enforces it. Atlas's free tier holds 512 MB, which is a few hundred photos at that size.

Two things worth knowing:

- The rate limits live in each function instance's memory, so they are approximate across instances rather than one shared counter. They still stop a single client hammering a warm instance.
- Vercel's Hobby plan is for personal and non-commercial projects. A shop taking real orders needs a paid plan.

### If something does not line up

- **Every API path answers 404.** The project's Root Directory is probably not `server`, so the rewrite in `server/vercel.json` was never read. That file only counts inside the project that uses it.
- **The storefront loads but every request fails with a CORS error.** `CLIENT_ORIGIN` on the API does not list the storefront's exact address. The API logs a warning at boot while it is still the development default.
- **Requests go to the wrong API.** `VITE_API_URL` is baked in at build time: change it, then redeploy the storefront.
- **An uploaded photo answers 404.** The API is pointed at a different database than the one the photo was uploaded to, or `IMAGE_STORAGE` is `disk` on a host with no disk.

### Seeding a deployed database

Run the seed from your machine against the deployed database, once, with the admin account named:

```bash
cd server
MONGODB_URI="<atlas connection string>" ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=choose-something-long npm run seed
```

Seeding clears the database it points at, and a production seed refuses to create the demo admin whose password is in this repo.

### Checking a deployment

`web/scripts/verify-deploy-path.mjs` drives a running storefront in Chrome and fails loudly: it browses, adds to cart, checks out with cash on delivery, signs in as admin, uploads a product photo, and confirms the picture on the product page is byte for byte the file it uploaded.

```bash
cd web
BASE=https://wekala-store-rho.vercel.app API_URL=https://wekala-theta.vercel.app/api node scripts/verify-deploy-path.mjs
```

It creates a real order and a real product, so point it at a deployment you are willing to leave those in.
