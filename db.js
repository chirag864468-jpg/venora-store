const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");

const dataDir = path.join(__dirname, "data");
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, "venora.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK(category IN ('Men','Women','Kids')),
  description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK(price >= 0),
  compare_price INTEGER,
  image TEXT NOT NULL,
  images TEXT NOT NULL DEFAULT '[]',
  sizes TEXT NOT NULL DEFAULT '[]',
  color TEXT NOT NULL DEFAULT 'Classic',
  stock INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  shipping INTEGER NOT NULL,
  total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Placed',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  product_name TEXT NOT NULL,
  size TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price INTEGER NOT NULL,
  FOREIGN KEY(order_id) REFERENCES orders(id),
  FOREIGN KEY(product_id) REFERENCES products(id)
);
`);

const count = db.prepare("SELECT COUNT(*) AS n FROM products").get().n;
if (count === 0) {
  const seed = [
    ["Essential Cotton Tee","essential-cotton-tee","Men","A relaxed everyday cotton T-shirt with a clean, versatile silhouette.",899,1199,"https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=900","S,M,L,XL","Off-white",32,1],
    ["Textured Resort Shirt","textured-resort-shirt","Men","An easy-going shirt made for warm days and understated style.",1799,2199,"https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=900","S,M,L,XL","Sand",18,1],
    ["Everyday Straight Denim","everyday-straight-denim","Men","A timeless straight-fit denim staple for everyday outfits.",2299,2799,"https://images.unsplash.com/photo-1542272604-787c3835535d?w=900","30,32,34,36","Indigo",14,0],
    ["Relaxed Knit Polo","relaxed-knit-polo","Men","A refined knit polo that balances comfort and polish.",1599,1999,"https://images.unsplash.com/photo-1625910513413-5fc45e5d4a2c?w=900","S,M,L,XL","Mocha",21,0],
    ["Linen Blend Co-ord","linen-blend-coord","Women","A soft, breathable co-ord set with a relaxed tailored feel.",2499,2999,"https://images.unsplash.com/photo-1539109136881-3be0616acf4b?w=900","XS,S,M,L","Oat",12,1],
    ["Everyday Midi Dress","everyday-midi-dress","Women","An effortless midi dress designed for day-to-evening styling.",2199,2699,"https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?w=900","XS,S,M,L","Warm beige",16,1],
    ["Classic Layering Shirt","classic-layering-shirt","Women","A versatile shirt for layering or wearing on its own.",1499,1899,"https://images.unsplash.com/photo-1551488831-00ddcb6c6bd3?w=900","XS,S,M,L,XL","Cream",25,0],
    ["Soft Knit Cardigan","soft-knit-cardigan","Women","A cosy knit layer with a clean, minimal finish.",1999,2499,"https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=900","XS,S,M,L","Taupe",11,0],
    ["Mini Everyday Set","mini-everyday-set","Kids","A comfortable everyday set made for little adventures.",999,1299,"https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?w=900","2Y,4Y,6Y,8Y","Natural",20,1],
    ["Kids Weekend Tee","kids-weekend-tee","Kids","A soft, easy T-shirt for everyday play and weekends.",599,799,"https://images.unsplash.com/photo-1503919005314-30d93d07d823?w=900","2Y,4Y,6Y,8Y,10Y","Ivory",35,0],
    ["Little Explorer Hoodie","little-explorer-hoodie","Kids","A comfortable layer for cooler days and outdoor fun.",1299,1599,"https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?w=900","2Y,4Y,6Y,8Y","Brown",9,0],
    ["Kids Easy Shorts","kids-easy-shorts","Kids","Lightweight pull-on shorts for everyday comfort.",699,899,"https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?w=900","2Y,4Y,6Y,8Y","Olive",28,0]
  ];
  const insert = db.prepare(`INSERT INTO products
    (name,slug,category,description,price,compare_price,image,sizes,color,stock,featured)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  const tx = db.transaction(rows => rows.forEach(r => insert.run(...r)));
  tx(seed);
}

const adminEmail = (process.env.ADMIN_EMAIL || "admin@venora.local").toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD || "ChangeMe123!";
const admin = db.prepare("SELECT id FROM users WHERE email=?").get(adminEmail);
if (!admin) {
  const hash = bcrypt.hashSync(adminPassword, 12);
  db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'admin')")
    .run(process.env.ADMIN_NAME || "VÉNORA Admin", adminEmail, hash);
}

module.exports = db;
