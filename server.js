require("dotenv").config();
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const path = require("path");
const db = require("./db");

const app = express();
const PORT = Number(process.env.PORT || 3000);
if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET must be set in production.");
}

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", "https:", "data:"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      connectSrc: ["'self'"]
    }
  }
}));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));
app.use(session({
  name: "venora.sid",
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 1000 * 60 * 60 * 8
  }
}));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
const money = n => Number.isInteger(n) && n >= 0;
const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role });
const requireAuth = (req,res,next) => req.session.user ? next() : res.status(401).json({ error: "Please sign in to continue." });
const requireAdmin = (req,res,next) => req.session.user?.role === "admin" ? next() : res.status(403).json({ error: "Admin access required." });

app.use(express.static(path.join(__dirname, "public")));
app.get("/api/health", (req,res) => res.json({ ok: true, name: "VÉNORA API" }));

app.get("/api/products", (req,res) => {
  const { category, q, sort, featured } = req.query;
  let sql = "SELECT * FROM products WHERE active=1";
  const args = [];
  if (["Men","Women","Kids"].includes(category)) { sql += " AND category=?"; args.push(category); }
  if (typeof q === "string" && q.trim()) {
    sql += " AND (name LIKE ? OR description LIKE ? OR color LIKE ?)";
    const term = `%${q.trim().slice(0,80)}%`; args.push(term,term,term);
  }
  if (featured === "true") sql += " AND featured=1";
  if (sort === "price-asc") sql += " ORDER BY price ASC";
  else if (sort === "price-desc") sql += " ORDER BY price DESC";
  else if (sort === "newest") sql += " ORDER BY id DESC";
  else sql += " ORDER BY featured DESC, id ASC";
  const rows = db.prepare(sql).all(...args).map(p => ({
    ...p,sizes: p.sizes.split(",").map(s => s.trim()).filter(Boolean)``, images: JSON.parse(p.images), featured: !!p.featured
  }));
  res.json(rows);
});

app.get("/api/products/:id", (req,res) => {
  const p = db.prepare("SELECT * FROM products WHERE id=? AND active=1").get(Number(req.params.id));
  if (!p) return res.status(404).json({ error: "Product not found." });
  res.json({ ...p, sizes: JSON.parse(p.sizes), images: JSON.parse(p.images), featured: !!p.featured });
});

app.post("/api/auth/register", authLimiter, (req,res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  if (name.length < 2 || name.length > 80) return res.status(400).json({ error: "Enter a valid name." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid email." });
  if (password.length < 8 || password.length > 100) return res.status(400).json({ error: "Password must be at least 8 characters." });
  if (db.prepare("SELECT id FROM users WHERE email=?").get(email)) return res.status(409).json({ error: "An account with this email already exists." });
  const hash = bcrypt.hashSync(password, 12);
  const result = db.prepare("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)").run(name,email,hash);
  const user = db.prepare("SELECT * FROM users WHERE id=?").get(result.lastInsertRowid);
  req.session.user = publicUser(user);
  res.status(201).json({ user: req.session.user });
});

app.post("/api/auth/login", authLimiter, (req,res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const user = db.prepare("SELECT * FROM users WHERE email=?").get(email);
  if (!user || !bcrypt.compareSync(password,user.password_hash)) return res.status(401).json({ error: "Email or password is incorrect." });
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "Could not start session." });
    req.session.user = publicUser(user);
    res.json({ user: req.session.user });
  });
});

app.post("/api/auth/logout", (req,res) => req.session.destroy(() => {
  res.clearCookie("venora.sid");
  res.json({ ok: true });
}));
app.get("/api/auth/me", (req,res) => res.json({ user: req.session.user || null }));

app.get("/api/orders/mine", requireAuth, (req,res) => {
  const orders = db.prepare("SELECT * FROM orders WHERE user_id=? ORDER BY id DESC").all(req.session.user.id);
  const items = db.prepare("SELECT * FROM order_items WHERE order_id=?");
  res.json(orders.map(o => ({ ...o, items: items.all(o.id) })));
});

app.post("/api/orders", requireAuth, (req,res) => {
  const { items, customerName, phone, address, city, postalCode } = req.body;
  if (!Array.isArray(items) || items.length < 1 || items.length > 30) return res.status(400).json({ error: "Your cart is empty or invalid." });
  if (![customerName,phone,address,city,postalCode].every(v => typeof v === "string" && v.trim().length > 1)) return res.status(400).json({ error: "Complete all delivery details." });

  const normalized = [];
  let subtotal = 0;
  for (const item of items) {
    const id = Number(item.productId), quantity = Number(item.quantity), size = String(item.size || "");
    if (!Number.isInteger(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) return res.status(400).json({ error: "Invalid cart item." });
    const product = db.prepare("SELECT * FROM products WHERE id=? AND active=1").get(id);
    if (!product || product.stock < quantity) return res.status(400).json({ error: `${product?.name || "A product"} is unavailable or has insufficient stock.` });
    const sizes = JSON.parse(product.sizes);
    if (!sizes.includes(size)) return res.status(400).json({ error: `Please choose a valid size for ${product.name}.` });
    subtotal += product.price * quantity;
    normalized.push({ product, quantity, size });
  }
  const shipping = subtotal >= 1999 ? 0 : 99;
  const total = subtotal + shipping;

  const create = db.transaction(() => {
    const result = db.prepare(`INSERT INTO orders
      (user_id,customer_name,phone,address,city,postal_code,subtotal,shipping,total)
      VALUES (?,?,?,?,?,?,?,?,?)`)
      .run(req.session.user.id, customerName.trim(), phone.trim(), address.trim(), city.trim(), postalCode.trim(), subtotal, shipping, total);
    const insertItem = db.prepare(`INSERT INTO order_items(order_id,product_id,product_name,size,quantity,unit_price)
      VALUES(?,?,?,?,?,?)`);
    const reduceStock = db.prepare("UPDATE products SET stock=stock-? WHERE id=?");
    normalized.forEach(({product,quantity,size}) => {
      insertItem.run(result.lastInsertRowid, product.id, product.name, size, quantity, product.price);
      reduceStock.run(quantity, product.id);
    });
    return result.lastInsertRowid;
  });
  const orderId = create();
  res.status(201).json({ orderId, subtotal, shipping, total, status: "Placed", message: "Demo order placed successfully. No payment was collected." });
});

app.get("/api/admin/summary", requireAdmin, (req,res) => {
  const products = db.prepare("SELECT COUNT(*) n FROM products WHERE active=1").get().n;
  const orders = db.prepare("SELECT COUNT(*) n FROM orders").get().n;
  const revenue = db.prepare("SELECT COALESCE(SUM(total),0) n FROM orders").get().n;
  const customers = db.prepare("SELECT COUNT(*) n FROM users WHERE role='customer'").get().n;
  res.json({ products, orders, revenue, customers });
});
app.get("/api/admin/products", requireAdmin, (req,res) => res.json(db.prepare("SELECT * FROM products ORDER BY id DESC").all().map(p => ({sizes: p.sizes.split(",").map(s => s.trim()).filter(Boolean),images:(p.images)}))));
app.post("/api/admin/products", requireAdmin, (req,res) => {
  const p = req.body;
  if (!p.name || !["Men","Women","Kids"].includes(p.category) || !money(Number(p.price)) || !p.image) return res.status(400).json({error:"Name, category, valid price and image URL are required."});
  const slug = String(p.name).toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"") + "-" + Date.now();
  const sizes = Array.isArray(p.sizes) ? p.sizes.slice(0,20) : ["S","M","L","XL"];
  const result = db.prepare(`INSERT INTO products(name,slug,category,description,price,compare_price,image,sizes,color,stock,featured)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(
      String(p.name).slice(0,120),slug,p.category,String(p.description||"").slice(0,1000),
      Number(p.price),p.comparePrice ? Number(p.comparePrice) : null,String(p.image).slice(0,1000),
      JSON.stringify(sizes),String(p.color||"Classic").slice(0,40),Math.max(0,Number(p.stock)||0),p.featured?1:0
    );
  res.status(201).json({id:result.lastInsertRowid});
});
app.patch("/api/admin/products/:id", requireAdmin, (req,res) => {
  const id = Number(req.params.id), p = req.body;
  const old = db.prepare("SELECT * FROM products WHERE id=?").get(id);
  if (!old) return res.status(404).json({error:"Product not found."});
  const fields = {
    name: p.name ?? old.name, category: p.category ?? old.category,
    description: p.description ?? old.description, price: p.price ?? old.price,
    image: p.image ?? old.image, color: p.color ?? old.color,
    stock: p.stock ?? old.stock, featured: p.featured === undefined ? old.featured : (p.featured?1:0),
    active: p.active === undefined ? old.active : (p.active?1:0),
    sizes: p.sizes ? JSON.stringify(p.sizes) : old.sizes
  };
  if (!["Men","Women","Kids"].includes(fields.category) || !money(Number(fields.price)) || Number(fields.stock)<0) return res.status(400).json({error:"Invalid product fields."});
  db.prepare(`UPDATE products SET name=?,category=?,description=?,price=?,image=?,color=?,stock=?,featured=?,active=?,sizes=? WHERE id=?`)
    .run(fields.name,fields.category,fields.description,Number(fields.price),fields.image,fields.color,Number(fields.stock),fields.featured,fields.active,fields.sizes,id);
  res.json({ok:true});
});
app.delete("/api/admin/products/:id", requireAdmin, (req,res) => {
  const result = db.prepare("UPDATE products SET active=0 WHERE id=?").run(Number(req.params.id));
  if (!result.changes) return res.status(404).json({error:"Product not found."});
  res.json({ok:true});
});
app.get("/api/admin/orders", requireAdmin, (req,res) => {
  const orders = db.prepare(`SELECT o.*,u.email FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC`).all();
  const items = db.prepare("SELECT * FROM order_items WHERE order_id=?");
  res.json(orders.map(o => ({...o,items:items.all(o.id)})));
});
app.patch("/api/admin/orders/:id", requireAdmin, (req,res) => {
  const allowed = ["Placed","Processing","Shipped","Delivered","Cancelled"];
  if (!allowed.includes(req.body.status)) return res.status(400).json({error:"Invalid status."});
  const result = db.prepare("UPDATE orders SET status=? WHERE id=?").run(req.body.status,Number(req.params.id));
  if (!result.changes) return res.status(404).json({error:"Order not found."});
  res.json({ok:true});
});

app.get("/admin", (req,res) => res.sendFile(path.join(__dirname,"public","admin.html")));
app.get("*", (req,res) => res.sendFile(path.join(__dirname,"public","index.html")));

app.use((err,req,res,next) => {
  console.error(err);
  res.status(500).json({error:"Something went wrong. Please try again."});
});

app.listen(PORT, () => console.log(`VÉNORA is running at http://localhost:${PORT}`));
