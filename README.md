# VÉNORA — Full-stack fashion e-commerce demo

A responsive cream-and-brown fashion storefront for Men, Women and Kids, with an Express API, SQLite database, customer accounts, demo checkout and an admin workspace.

## Requirements

- Node.js 20 or newer
- VS Code (recommended)
- Internet connection for Google Fonts and the remote demo product photography

## 1. Open the project

1. Extract `venora-store.zip`.
2. In VS Code choose **File → Open Folder** and select `venora-store`.
3. Open the VS Code terminal: **Terminal → New Terminal**.

## 2. Install dependencies

```bash
npm install
```

If `better-sqlite3` reports a build error, install the current Node.js LTS version and reopen the terminal.

## 3. Configure environment

Copy `.env.example` to a new file named `.env`.

The included values are for local demonstration only. The default admin login is:

- Email: `admin@venora.local`
- Password: `ChangeMe123!`

Change `ADMIN_PASSWORD` and `SESSION_SECRET` in `.env` before running the app if you want different local credentials. Do not publish `.env` or share these demo credentials.

## 4. Start the website

```bash
npm run dev
```

Open:

- Store: http://localhost:3000
- Admin: http://localhost:3000/admin
- Health check: http://localhost:3000/api/health

Stop the server with `Ctrl + C`.

The SQLite database is created automatically at `data/venora.sqlite` on first start. Seed products and the demo admin account are added automatically.

## Included functionality

### Storefront
- Responsive editorial-style homepage
- Men, Women and Kids categories
- Product search and sorting
- Wishlist saved in browser local storage
- Cart saved in browser local storage
- Size selection and quantity controls
- Customer registration and sign-in
- Delivery form and demo order creation
- Stock validation and order history API

### Admin workspace
- Admin-only sign-in
- Summary metrics
- Create and edit products
- Archive products
- Stock and featured-product management
- View orders and update order status

## Demo checkout notice

This project does **not** connect to a payment gateway. Placing an order creates a local demo order and does not collect money. The demo checkout is not a real shipping, tax, refund or payment workflow.

## Important before public deployment

This is a learning/demo foundation, not a production-ready commerce platform. Before accepting real customers or payments, add and test:

- A production session store (not Express's default in-memory store)
- CSRF protection and stricter security headers
- Email verification, password reset and account recovery
- A real payment provider with server-side webhook verification
- Tax, shipping, returns, privacy and consumer-law workflows
- Image upload storage with file validation
- Database backups, monitoring, logging and migrations
- HTTPS, secure secrets, rate limits and security review
- Automated tests and accessibility checks

Never store card numbers or CVVs in this application. Use a compliant payment provider's hosted checkout.

## Troubleshooting

- **Port already in use:** change `PORT=3001` in `.env`, then visit `http://localhost:3001`.
- **Changes not visible:** save files and refresh the browser. Restart `npm run dev` after server-side changes.
- **Images not loading:** the sample images are remote URLs and require internet access.
- **Database reset for practice:** stop the server, delete `data/venora.sqlite` and start again. This deletes local demo accounts and orders.
