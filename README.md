# ✂️ SalonBook Server — REST API for Salon Appointment Booking

The backend for **SalonBook**, a men's salon and barbershop appointment booking platform. Built with **Express.js, MongoDB, JSON Web Token and Stripe**.

The server handles services, appointment requests, customer profiles, admin management and Stripe payments. Every protected route verifies the user's token and checks their **role and blocked status directly from the database**, so the client can never decide its own permissions.

---

## 🌐 Live Links

🔗 **Live Website:** https://salonbook-alpha.vercel.app

🔗 **Live API:** https://salonbook-server-wine.vercel.app — shows a status message. Try [`/services`](https://salonbook-server-wine.vercel.app/services) to see live data.

🔗 **Client Repository:** https://github.com/Sadekul21/salonbook

🔗 **Server Repository:** https://github.com/Sadekul21/salonbook-server

---

## 📖 About the Server

The SalonBook client (Next.js) handles sign in with Better Auth and sends a JWT with every private request. This Express server verifies that token, finds the user in MongoDB and only then lets the request through.

Customers send appointment requests, which are saved as **Pending** and **Unpaid**. An admin confirms or cancels them. For confirmed appointments, the server creates a **Stripe Checkout** session. When Stripe sends a verified webhook, the server marks the appointment as **Paid** and saves the transaction. No other route can change payment status.

---

## ✨ Important Features

- 🔐 **JWT Verification** — Every private route checks the Bearer token before doing anything.
- 🛡️ **Server-Side Roles** — Role and blocked status are read from MongoDB on each request, never trusted from the client.
- ⛔ **Blocked User Check** — Blocked accounts get a `403` on every protected route.
- 👮 **Role Middleware** — `verifyAdmin` and `verifyCustomer` keep admin and customer routes separate. Admins can't book appointments.
- 🔎 **Service Search, Filter & Sort** — Search by name, filter by category, sort by price and limit results.
- 🙈 **Inactive Services Hidden** — Only active services are shown to customers and can be booked.
- 📅 **Slot Booking Rules** — Booked slots are returned for each date, and duplicate active bookings for the same slot are rejected.
- ❌ **Own Appointments Only** — Customers can view and cancel only their own pending requests.
- 💳 **Stripe Checkout** — Payment sessions are created only for confirmed, unpaid appointments that belong to the customer.
- 🔁 **Verified Webhook** — Raw-body signature verification with `constructEvent`. Duplicate events are ignored.
- 🧾 **Transactions** — Saved only by the webhook and read-only for everyone.
- 🗑️ **Safe Service Delete** — A service with active appointments can't be deleted.
- 👤 **Safe Profile Update** — Users can change only name, phone and photo, not role or blocked status.
- 📊 **Dashboard Stats** — Aggregated counts for the admin and customer dashboards.
- ⚠️ **Error Handling** — Clear status codes and messages, plus 404 and error handlers.
- 🌍 **CORS Allow List** — Only the configured client URLs can call the API.

---

## 🔌 API Endpoints

### Services

| Method | Endpoint | Access |
|---|---|---|
| GET | `/services?search=&category=&sort=&limit=` | Public |
| GET | `/services/:id` | Signed in |

### Users

| Method | Endpoint | Access |
|---|---|---|
| GET | `/users/me` | Signed in |
| PATCH | `/users/me` | Signed in |

### Appointments

| Method | Endpoint | Access |
|---|---|---|
| GET | `/appointments/booked-slots?serviceId=&date=` | Signed in |
| POST | `/appointments` | Customer |
| GET | `/appointments/my` | Customer |
| GET | `/appointments/my/stats` | Customer |
| GET | `/appointments/my/:id` | Customer |
| PATCH | `/appointments/my/:id/cancel` | Customer |

### Payments

| Method | Endpoint | Access |
|---|---|---|
| POST | `/payments/create-checkout-session` | Customer |
| GET | `/payments/session/:sessionId` | Customer |
| GET | `/payments/my` | Customer |
| POST | `/webhook/stripe` | Stripe only (signature verified) |

### Admin

| Method | Endpoint | Access |
|---|---|---|
| GET | `/admin/stats` | Admin |
| GET | `/admin/services` | Admin |
| POST | `/admin/services` | Admin |
| PUT | `/admin/services/:id` | Admin |
| PATCH | `/admin/services/:id/status` | Admin |
| DELETE | `/admin/services/:id` | Admin |
| GET | `/admin/appointments` | Admin |
| PATCH | `/admin/appointments/:id/confirm` | Admin |
| PATCH | `/admin/appointments/:id/cancel` | Admin |
| GET | `/admin/users` | Admin |
| PATCH | `/admin/users/:id/block` | Admin |
| GET | `/admin/transactions` | Admin |

---

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| 🟢 Node.js | JavaScript runtime |
| 🚂 Express.js 5 | REST API and routing |
| 🍃 MongoDB | Database (native driver) |
| 🍪 JSON Web Token | Verifying signed-in users |
| 💳 Stripe | Checkout sessions and webhooks |
| 🌍 CORS | Allowing requests from the client |
| 🔑 dotenv | Loading environment variables |
| 🔄 Nodemon | Auto restart in development |
| 🚀 Vercel | Deployment |
| 🐙 Git & GitHub | Version control |

---

## ⚙️ Installation

### Prerequisites

- Node.js 20 or later
- A MongoDB Atlas database
- A Stripe account in test mode
- [Stripe CLI](https://docs.stripe.com/stripe-cli) for testing webhooks locally

### 1. Clone the repository

```bash
git clone https://github.com/Sadekul21/salonbook-server.git
cd salonbook-server
```

### 2. Install dependencies

```bash
npm install
```

### 3. Add environment variables

Create a `.env` file in the project root and add these variables:

```env
PORT=
MONGODB_URI=
DB_NAME=
CLIENT_URL=
JWT_SECRET=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

| Variable | Purpose |
|---|---|
| `PORT` | Local port for the server (5000 by default) |
| `MONGODB_URI` | MongoDB connection string |
| `DB_NAME` | Database name — same as the client |
| `CLIENT_URL` | Allowed client URLs, separated by commas |
| `JWT_SECRET` | Secret for verifying tokens — must match the client |
| `STRIPE_SECRET_KEY` | Stripe secret key |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the Stripe webhook |

> Never commit the `.env` file or share real credentials publicly.

---

## 💻 Run Locally

### 1. Add sample services (optional)

Adds six services if the collection is empty:

```bash
npm run seed
```

### 2. Start the server

```bash
npm run dev
```

The API runs at http://localhost:5000.

### 3. Forward Stripe webhooks

In a second terminal, run:

```bash
stripe listen --forward-to localhost:5000/webhook/stripe --events checkout.session.completed,checkout.session.async_payment_failed
```

Copy the `whsec_...` secret it prints into `STRIPE_WEBHOOK_SECRET`, then restart the server.

Test payments with the card `4242 4242 4242 4242`, any future date and any CVC.

---

## 📚 What I Practiced

- Building a REST API with Express.js and route modules
- Using the MongoDB native driver with aggregations and `$lookup`
- Verifying JWTs and writing role-based middleware
- Checking permissions on the server instead of trusting the client
- Preventing duplicate bookings with database checks
- Creating Stripe Checkout sessions with metadata
- Verifying Stripe webhook signatures with the raw request body
- Making webhook handling safe against repeated events
- Validating input and returning proper status codes
- Configuring CORS for local and live clients
- Deploying an Express server on Vercel

---

## 👨‍💻 Author

**Md Sadekul Islam**
Computer Science Student | Full-Stack Web Developer

Currently focused on building practical projects and improving my skills in JavaScript, TypeScript, React, Next.js, Node.js, Express, APIs, authentication, databases and modern web development.

GitHub: https://github.com/Sadekul21

⭐ If you found this project interesting, feel free to explore the repository and visit the live application.
