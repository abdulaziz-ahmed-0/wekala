# Wekala

Two shops in one storefront: OK Store for clothing and Trend for sneakers, on an Express and MongoDB API with a React front end, in English and Arabic with full right-to-left support.

**Live demo:** `https://REPLACE-WITH-DEPLOYED-URL`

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
| API | Node.js, Express, MongoDB with Mongoose, JWT and bcrypt, multer for uploads, helmet and rate limiting |
| Storefront | React 18, Vite, React Router, React Context for auth, cart, theme and config, plain CSS with design tokens |
| Tests | Jest and Supertest against an in-memory MongoDB |

## How it fits together

**Two apps, one HTTP contract.** `server/` is the API on port 4000, `web/` is the storefront on 5173. The storefront only calls `/api` and `/uploads`, which Vite proxies to the API in development. In production `VITE_API_URL` points at the deployed API and `CLIENT_ORIGIN` on the API allows the storefront's address, so the two deploy and scale apart.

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
git clone https://github.com/<your-username>/wekala.git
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
| `TRUST_PROXY` | `0` | Proxies in front of the API. `1` on Render, Railway or Fly |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | demo admin in development | The admin account the seed creates |
| `CARD_PAYMENTS_ENABLED` | off | Online card payment. Off means cash on delivery only, and the storefront does not draw the card option |
| `UPLOADS_DIR` | `server/uploads` | Where photos uploaded from the admin are written |

## API overview

Everything sits under `/api`. The auth column says who may call it: `public`, `customer` (any signed-in account) or `admin`.

| Method | Path | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/health` | public | Service check |
| `GET` | `/config` | public | What checkout can offer, for example `{"payments":{"cod":true,"card":false}}` |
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

Build the storefront with `npm run build` in `web/` and serve `web/dist` from any static host. Point `VITE_API_URL` at the API, set `CLIENT_ORIGIN` on the API to the storefront's address, and keep `UPLOADS_DIR` on a disk that survives a deploy if products will be uploaded from the admin. `web/vercel.json` carries the storefront's security headers for Vercel.
