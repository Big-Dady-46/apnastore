'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');
const {
  UPLOADS_DIR,
  loadDB,
  saveDB,
  ensureDB,
  persistDB,
  slugify,
  hashPassword,
  verifyPassword
} = require('./lib/db');
const supabase = require('./lib/supabase');

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

// Initialize database immediately
loadDB();

// Stateless HMAC-signed admin tokens (works reliably on Vercel serverless & local)
const TOKEN_SECRET = process.env.ADMIN_SECRET || 'algofort-store-secret-key-v1';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function signToken(payloadObj) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const obj = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!obj || !obj.createdAt || Date.now() - obj.createdAt > SESSION_TTL_MS) return null;
    return obj;
  } catch {
    return null;
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject'
};

function sendJSON(res, status, data, headers = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(payload);
}

function sendError(res, status, message) {
  sendJSON(res, status, { ok: false, error: message });
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const result = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      result[k] = decodeURIComponent(v);
    }
  });
  return result;
}

function getAuthSession(req) {
  let token = '';
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }
  if (!token) {
    const cookies = parseCookies(req);
    token = cookies.rbz_admin_token || '';
  }
  if (!token) return null;
  const session = verifyToken(token);
  if (!session) return null;
  return { token, ...session };
}

function requireAdmin(req, res) {
  const session = getAuthSession(req);
  if (!session) {
    sendError(res, 401, 'Unauthorized. Please log in as admin.');
    return null;
  }
  return session;
}

function readBody(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function serveFile(res, filePath) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const isImmutable = /\.(webp|png|jpg|jpeg|woff2|woff|ttf)$/i.test(ext);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Cache-Control': isImmutable ? 'public, max-age=86400' : 'no-cache'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

function safeResolve(baseDir, relPath) {
  const clean = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const full = path.join(baseDir, clean);
  if (!full.startsWith(baseDir)) return null;
  return full;
}

function computeOrderTotals(db, itemsInput, couponCodeRaw) {
  const settings = db.settings || {};
  const freeThreshold = Number(settings.freeShippingThreshold ?? 5000);
  const flatFee = Number(settings.flatShippingFee ?? 250);
  const validatedItems = [];
  let subtotal = 0;

  for (const item of itemsInput) {
    const product = db.products.find((p) => p.id === item.productId && p.active);
    if (!product) {
      return { error: `Product not available: ${item.name || item.productId}` };
    }
    const qty = Math.max(1, Math.floor(Number(item.qty || 1)));
    if (product.stock < qty) {
      return { error: `Insufficient stock for "${product.name}". Only ${product.stock} left.` };
    }
    const unitPrice = product.salePrice > 0 && product.salePrice < product.price
      ? Number(product.salePrice)
      : Number(product.price);
    subtotal += unitPrice * qty;
    validatedItems.push({
      productId: product.id,
      sku: product.sku,
      name: product.name,
      image: product.image,
      variant: String(item.variant || (product.variants && product.variants[0]) || '').trim(),
      price: unitPrice,
      qty
    });
  }

  let discount = 0;
  let shipping = subtotal >= freeThreshold ? 0 : flatFee;
  let appliedCoupon = '';
  const code = String(couponCodeRaw || '').trim().toUpperCase();
  if (code) {
    const coupon = (settings.coupons || []).find((c) => c.active && c.code.toUpperCase() === code);
    if (coupon && subtotal >= Number(coupon.minSubtotal || 0)) {
      appliedCoupon = coupon.code.toUpperCase();
      if (coupon.type === 'percent') {
        discount = Math.round((subtotal * Number(coupon.value || 0)) / 100);
      } else if (coupon.type === 'fixed') {
        discount = Math.min(subtotal, Number(coupon.value || 0));
      } else if (coupon.type === 'shipping') {
        shipping = 0;
      }
    }
  }

  const total = Math.max(0, subtotal - discount + shipping);
  return { items: validatedItems, subtotal, discount, shipping, total, couponCode: appliedCoupon };
}

function publicSettings(settings) {
  const { coupons, ...rest } = settings || {};
  return {
    ...rest,
    hasCoupons: Array.isArray(coupons) && coupons.some((c) => c.active)
  };
}

function getCategoryMap(db) {
  const map = new Map();
  for (const c of db.categories) map.set(c.slug, c);
  return map;
}

function enrichProduct(product, catMap) {
  const cat = catMap.get(product.categorySlug);
  const effectivePrice = product.salePrice > 0 && product.salePrice < product.price
    ? product.salePrice
    : product.price;
  const discountPercent = product.salePrice > 0 && product.salePrice < product.price
    ? Math.round(((product.price - product.salePrice) / product.price) * 100)
    : 0;
  return {
    ...product,
    categoryName: cat ? cat.name : product.categorySlug,
    effectivePrice,
    discountPercent
  };
}

async function handleAPI(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method.toUpperCase();

  // Safe diagnostic endpoint (reveals zero secrets)
  if (method === 'GET' && pathname === '/api/health') {
    const hasUrl = Boolean(process.env.SUPABASE_URL);
    const rawKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
    const hasKey = Boolean(rawKey);
    const keyType = !hasKey ? 'none' : (rawKey.startsWith('sb_secret_') ? 'sb_secret' : (rawKey.startsWith('sb_publishable_') ? 'sb_publishable' : 'jwt_or_other'));
    let supabaseStatus = 'not-configured';
    let supabaseError = null;
    let rowCount = null;
    if (supabase.isConfigured()) {
      try {
        const remote = await supabase.fetchStoreState();
        supabaseStatus = remote ? 'connected-seeded' : 'connected-empty';
        rowCount = remote ? 1 : 0;
      } catch (err) {
        supabaseStatus = 'error';
        supabaseError = err.message;
      }
    }
    return sendJSON(res, 200, {
      ok: true,
      mode: supabase.isConfigured() ? 'supabase' : 'local-fallback',
      hasUrl,
      hasKey,
      keyType,
      supabaseStatus,
      rowCount,
      supabaseError
    });
  }

  const db = await ensureDB();

  // ---------------- PUBLIC BOOTSTRAP ----------------
  if (method === 'GET' && pathname === '/api/bootstrap') {
    const activeCats = db.categories
      .filter((c) => c.active)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map((c) => ({
        ...c,
        productCount: db.products.filter((p) => p.active && p.categorySlug === c.slug).length
      }));
    const brands = Array.from(
      new Set(db.products.filter((p) => p.active && p.brand).map((p) => p.brand))
    ).sort();
    return sendJSON(res, 200, {
      ok: true,
      settings: publicSettings(db.settings),
      categories: activeCats,
      brands,
      stats: {
        activeProducts: db.products.filter((p) => p.active).length,
        totalCategories: activeCats.length
      }
    });
  }

  // ---------------- PUBLIC CATEGORIES ----------------
  if (method === 'GET' && pathname === '/api/categories') {
    const activeCats = db.categories
      .filter((c) => c.active)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map((c) => ({
        ...c,
        productCount: db.products.filter((p) => p.active && p.categorySlug === c.slug).length
      }));
    return sendJSON(res, 200, { ok: true, categories: activeCats });
  }

  // ---------------- PUBLIC PRODUCTS ----------------
  if (method === 'GET' && pathname === '/api/products') {
    const catMap = getCategoryMap(db);
    let list = db.products.filter((p) => p.active);

    const category = (urlObj.searchParams.get('category') || '').trim();
    const search = (urlObj.searchParams.get('search') || '').trim().toLowerCase();
    const brand = (urlObj.searchParams.get('brand') || '').trim().toLowerCase();
    const featured = urlObj.searchParams.get('featured');
    const trending = urlObj.searchParams.get('trending');
    const badge = (urlObj.searchParams.get('badge') || '').trim().toLowerCase();
    const inStock = urlObj.searchParams.get('inStock');
    const minPrice = urlObj.searchParams.get('minPrice');
    const maxPrice = urlObj.searchParams.get('maxPrice');
    const sort = urlObj.searchParams.get('sort') || 'featured';
    const page = Math.max(1, Number(urlObj.searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(urlObj.searchParams.get('limit') || 50)));

    if (category && category !== 'all') {
      list = list.filter((p) => p.categorySlug === category);
    }
    if (search) {
      list = list.filter((p) => {
        const hay = `${p.name} ${p.brand} ${p.sku} ${p.categorySlug} ${p.description}`.toLowerCase();
        return hay.includes(search);
      });
    }
    if (brand) {
      list = list.filter((p) => (p.brand || '').toLowerCase() === brand);
    }
    if (featured === '1' || featured === 'true') {
      list = list.filter((p) => p.featured);
    }
    if (trending === '1' || trending === 'true') {
      list = list.filter((p) => p.trending);
    }
    if (badge) {
      list = list.filter((p) => (p.badge || '').toLowerCase() === badge);
    }
    if (inStock === '1' || inStock === 'true') {
      list = list.filter((p) => Number(p.stock) > 0);
    }

    list = list.map((p) => enrichProduct(p, catMap));

    if (minPrice !== null && minPrice !== '') {
      list = list.filter((p) => p.effectivePrice >= Number(minPrice));
    }
    if (maxPrice !== null && maxPrice !== '') {
      list = list.filter((p) => p.effectivePrice <= Number(maxPrice));
    }

    if (sort === 'price-asc') list.sort((a, b) => a.effectivePrice - b.effectivePrice);
    else if (sort === 'price-desc') list.sort((a, b) => b.effectivePrice - a.effectivePrice);
    else if (sort === 'newest') list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    else if (sort === 'rating') list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else if (sort === 'discount') list.sort((a, b) => (b.discountPercent || 0) - (a.discountPercent || 0));
    else list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.reviewsCount || 0) - (a.reviewsCount || 0));

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const items = list.slice(offset, offset + limit);

    return sendJSON(res, 200, {
      ok: true,
      products: items,
      pagination: { total, page, limit, totalPages }
    });
  }

  // ---------------- PUBLIC SINGLE PRODUCT ----------------
  if (method === 'GET' && pathname.startsWith('/api/products/')) {
    const key = decodeURIComponent(pathname.slice('/api/products/'.length));
    const catMap = getCategoryMap(db);
    const found = db.products.find((p) => p.active && (p.slug === key || p.id === key));
    if (!found) return sendError(res, 404, 'Product not found');
    const related = db.products
      .filter((p) => p.active && p.id !== found.id && p.categorySlug === found.categorySlug)
      .slice(0, 4)
      .map((p) => enrichProduct(p, catMap));
    return sendJSON(res, 200, {
      ok: true,
      product: enrichProduct(found, catMap),
      related
    });
  }

  // ---------------- COUPON VALIDATE ----------------
  if (method === 'POST' && pathname === '/api/coupon/validate') {
    const body = await readBody(req);
    const code = String(body.code || '').trim().toUpperCase();
    const subtotal = Number(body.subtotal || 0);
    const coupon = (db.settings.coupons || []).find((c) => c.active && c.code.toUpperCase() === code);
    if (!coupon) return sendError(res, 404, 'Invalid or expired coupon code.');
    if (subtotal < Number(coupon.minSubtotal || 0)) {
      return sendError(res, 400, `Minimum order of ${db.settings.currency} ${coupon.minSubtotal} required for ${coupon.code}.`);
    }
    let discount = 0;
    let freeShipping = false;
    if (coupon.type === 'percent') discount = Math.round((subtotal * Number(coupon.value || 0)) / 100);
    else if (coupon.type === 'fixed') discount = Math.min(subtotal, Number(coupon.value || 0));
    else if (coupon.type === 'shipping') freeShipping = true;
    return sendJSON(res, 200, {
      ok: true,
      coupon: { code: coupon.code, type: coupon.type, value: coupon.value, discount, freeShipping }
    });
  }

  // ---------------- CREATE ORDER (CHECKOUT) ----------------
  if (method === 'POST' && pathname === '/api/orders') {
    const body = await readBody(req);
    const customerName = String(body.customerName || '').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim();
    const city = String(body.city || '').trim();
    const address = String(body.address || '').trim();
    const notes = String(body.notes || '').trim();
    const paymentMethod = String(body.paymentMethod || 'COD').trim();
    const itemsInput = Array.isArray(body.items) ? body.items : [];

    if (!customerName || !phone || !city || !address) {
      return sendError(res, 400, 'Please fill in your name, phone, city, and full delivery address.');
    }
    if (itemsInput.length === 0) {
      return sendError(res, 400, 'Your cart is empty.');
    }

    const calc = computeOrderTotals(db, itemsInput, body.couponCode);
    if (calc.error) return sendError(res, 400, calc.error);

    // Deduct stock
    for (const item of calc.items) {
      const prod = db.products.find((p) => p.id === item.productId);
      if (prod) prod.stock = Math.max(0, Number(prod.stock) - item.qty);
    }

    const seq = Number(db.meta.nextOrderSeq || 1005);
    db.meta.nextOrderSeq = seq + 1;
    const now = new Date().toISOString();
    const order = {
      id: `ord-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      orderNumber: `RBZ-${seq}`,
      customerName,
      phone,
      email,
      city,
      address,
      notes,
      paymentMethod,
      paymentStatus: paymentMethod === 'COD' ? 'Pending' : 'Awaiting Verification',
      status: 'Pending',
      couponCode: calc.couponCode,
      subtotal: calc.subtotal,
      discount: calc.discount,
      shipping: calc.shipping,
      total: calc.total,
      items: calc.items,
      adminNote: '',
      createdAt: now,
      updatedAt: now
    };
    db.orders.unshift(order);
    await persistDB(db);

    return sendJSON(res, 201, {
      ok: true,
      order: {
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        city: order.city,
        address: order.address,
        phone: order.phone,
        paymentMethod: order.paymentMethod,
        status: order.status,
        subtotal: order.subtotal,
        discount: order.discount,
        shipping: order.shipping,
        total: order.total,
        items: order.items,
        createdAt: order.createdAt
      }
    });
  }

  // ---------------- TRACK ORDER ----------------
  if (method === 'GET' && pathname === '/api/orders/track') {
    const query = (urlObj.searchParams.get('q') || urlObj.searchParams.get('orderNumber') || '').trim().toLowerCase();
    if (!query) return sendError(res, 400, 'Enter your Order ID or phone number.');
    const normalizedPhone = query.replace(/[^0-9]/g, '');
    const matched = db.orders.filter((o) => {
      const numMatch = o.orderNumber.toLowerCase() === query;
      const phoneMatch = normalizedPhone.length >= 7 && o.phone.replace(/[^0-9]/g, '').includes(normalizedPhone);
      return numMatch || phoneMatch;
    });
    if (matched.length === 0) return sendError(res, 404, 'No orders found matching that Order ID or phone number.');
    const safeOrders = matched.map((o) => ({
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      city: o.city,
      status: o.status,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      subtotal: o.subtotal,
      discount: o.discount,
      shipping: o.shipping,
      total: o.total,
      items: o.items,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt
    }));
    return sendJSON(res, 200, { ok: true, orders: safeOrders });
  }

  // ---------------- ADMIN AUTH ----------------
  if (method === 'POST' && pathname === '/api/admin/login') {
    const body = await readBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (username !== db.admin.username || !verifyPassword(password, db.admin.passwordHash)) {
      return sendError(res, 401, 'Invalid username or password.');
    }
    const token = signToken({
      username: db.admin.username,
      name: db.admin.name || 'Store Admin',
      createdAt: Date.now()
    });
    return sendJSON(
      res,
      200,
      { ok: true, token, user: { username: db.admin.username, name: db.admin.name || 'Store Admin' } },
      { 'Set-Cookie': `rbz_admin_token=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800` }
    );
  }

  if (method === 'POST' && pathname === '/api/admin/logout') {
    return sendJSON(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': 'rbz_admin_token=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' }
    );
  }

  if (method === 'GET' && pathname === '/api/admin/me') {
    const session = getAuthSession(req);
    if (!session) return sendJSON(res, 200, { ok: true, authenticated: false });
    return sendJSON(res, 200, {
      ok: true,
      authenticated: true,
      user: { username: session.username, name: session.name }
    });
  }

  // Everything below requires admin authentication
  if (pathname.startsWith('/api/admin/')) {
    const session = requireAdmin(req, res);
    if (!session) return;

    // ---- DASHBOARD SUMMARY ----
    if (method === 'GET' && pathname === '/api/admin/dashboard') {
      const nonCancelled = db.orders.filter((o) => o.status !== 'Cancelled');
      const totalRevenue = nonCancelled.reduce((sum, o) => sum + Number(o.total || 0), 0);
      const deliveredRevenue = db.orders
        .filter((o) => o.status === 'Delivered')
        .reduce((sum, o) => sum + Number(o.total || 0), 0);
      const statusCounts = { Pending: 0, Confirmed: 0, Packed: 0, Shipped: 0, Delivered: 0, Cancelled: 0 };
      db.orders.forEach((o) => {
        statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
      });
      const lowStockProducts = db.products
        .filter((p) => Number(p.stock) <= 10)
        .sort((a, b) => Number(a.stock) - Number(b.stock))
        .slice(0, 8);
      const recentOrders = db.orders.slice(0, 8);
      const categoryBreakdown = db.categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        count: db.products.filter((p) => p.categorySlug === c.slug).length,
        activeCount: db.products.filter((p) => p.active && p.categorySlug === c.slug).length
      }));

      return sendJSON(res, 200, {
        ok: true,
        metrics: {
          totalRevenue,
          deliveredRevenue,
          totalOrders: db.orders.length,
          pendingOrders: statusCounts.Pending || 0,
          activeProducts: db.products.filter((p) => p.active).length,
          totalProducts: db.products.length,
          hiddenProducts: db.products.filter((p) => !p.active).length,
          lowStockCount: db.products.filter((p) => Number(p.stock) <= 10).length,
          totalCategories: db.categories.length
        },
        statusCounts,
        lowStockProducts,
        recentOrders,
        categoryBreakdown,
        currency: db.settings.currency
      });
    }

    // ---- UPLOAD IMAGE ----
    if (method === 'POST' && pathname === '/api/admin/upload') {
      const body = await readBody(req, 12 * 1024 * 1024);
      const dataUrl = String(body.dataUrl || '');
      const originalName = String(body.filename || 'product.png');
      const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/);
      if (!match) {
        return sendError(res, 400, 'Please upload a valid PNG, JPG, WEBP, or GIF image.');
      }
      const mime = match[1];
      const extMap = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' };
      const ext = extMap[mime] || '.png';
      const base = slugify(path.basename(originalName, path.extname(originalName))).slice(0, 32);
      const filename = `${base}-${Date.now()}${ext}`;
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length > 8 * 1024 * 1024) {
        return sendError(res, 400, 'Image file must be under 8 MB.');
      }
      if (supabase.isConfigured()) {
        const publicUrl = await supabase.uploadImageToStorage(filename, buffer, mime);
        return sendJSON(res, 201, { ok: true, url: publicUrl, filename });
      }
      fs.writeFileSync(path.join(UPLOADS_DIR, filename), buffer);
      return sendJSON(res, 201, { ok: true, url: `/uploads/${filename}`, filename });
    }

    // ---- ADMIN PRODUCTS CRUD ----
    if (method === 'GET' && pathname === '/api/admin/products') {
      const catMap = getCategoryMap(db);
      const search = (urlObj.searchParams.get('search') || '').trim().toLowerCase();
      const category = (urlObj.searchParams.get('category') || '').trim();
      const status = (urlObj.searchParams.get('status') || '').trim();
      let list = db.products.map((p) => enrichProduct(p, catMap));
      if (search) {
        list = list.filter((p) => `${p.name} ${p.sku} ${p.brand} ${p.categoryName}`.toLowerCase().includes(search));
      }
      if (category && category !== 'all') {
        list = list.filter((p) => p.categorySlug === category);
      }
      if (status === 'active') list = list.filter((p) => p.active);
      else if (status === 'hidden') list = list.filter((p) => !p.active);
      else if (status === 'low') list = list.filter((p) => Number(p.stock) <= 10);
      return sendJSON(res, 200, { ok: true, products: list });
    }

    if (method === 'POST' && pathname === '/api/admin/products') {
      const body = await readBody(req);
      const name = String(body.name || '').trim();
      const price = Number(body.price || 0);
      if (!name || price <= 0) {
        return sendError(res, 400, 'Product name and a valid regular price are required.');
      }
      const now = new Date().toISOString();
      let baseSlug = slugify(body.slug || name);
      if (db.products.some((p) => p.slug === baseSlug)) {
        baseSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
      }
      const image = String(body.image || '/assets/images/deep-white-headset.webp').trim();
      const gallery = Array.isArray(body.gallery) && body.gallery.length
        ? body.gallery.map((g) => String(g).trim()).filter(Boolean)
        : [image];
      const variants = Array.isArray(body.variants)
        ? body.variants.map((v) => String(v).trim()).filter(Boolean)
        : String(body.variants || '').split(',').map((v) => v.trim()).filter(Boolean);

      const newProduct = {
        id: `prod-${Date.now()}`,
        sku: String(body.sku || `RBZ-${Math.floor(1000 + Math.random() * 9000)}`).trim(),
        name,
        slug: baseSlug,
        categorySlug: String(body.categorySlug || (db.categories[0] && db.categories[0].slug) || 'earbuds-audio').trim(),
        brand: String(body.brand || 'Generic').trim(),
        price,
        salePrice: Number(body.salePrice || 0),
        stock: Math.max(0, Math.floor(Number(body.stock ?? 10))),
        rating: Math.min(5, Math.max(1, Number(body.rating || 4.8))),
        reviewsCount: Math.max(0, Math.floor(Number(body.reviewsCount || 0))),
        badge: String(body.badge || '').trim(),
        featured: Boolean(body.featured),
        trending: Boolean(body.trending),
        active: body.active !== undefined ? Boolean(body.active) : true,
        variants: variants.length ? variants : ['Standard'],
        image,
        gallery,
        description: String(body.description || '').trim(),
        specs: body.specs && typeof body.specs === 'object' ? body.specs : {},
        createdAt: now,
        updatedAt: now
      };
      db.products.unshift(newProduct);
      await persistDB(db);
      return sendJSON(res, 201, { ok: true, product: enrichProduct(newProduct, getCategoryMap(db)) });
    }

    const prodMatch = pathname.match(/^\/api\/admin\/products\/([^/]+)$/);
    if (prodMatch) {
      const id = decodeURIComponent(prodMatch[1]);
      const idx = db.products.findIndex((p) => p.id === id);
      if (idx === -1) return sendError(res, 404, 'Product not found.');

      if (method === 'PUT') {
        const body = await readBody(req);
        const existing = db.products[idx];
        const image = body.image !== undefined ? String(body.image).trim() || existing.image : existing.image;
        const gallery = Array.isArray(body.gallery) && body.gallery.length
          ? body.gallery.map((g) => String(g).trim()).filter(Boolean)
          : (image !== existing.image && !existing.gallery.includes(image) ? [image, ...existing.gallery] : existing.gallery);
        const variants = body.variants !== undefined
          ? (Array.isArray(body.variants)
            ? body.variants.map((v) => String(v).trim()).filter(Boolean)
            : String(body.variants).split(',').map((v) => v.trim()).filter(Boolean))
          : existing.variants;

        db.products[idx] = {
          ...existing,
          sku: body.sku !== undefined ? String(body.sku).trim() : existing.sku,
          name: body.name !== undefined ? String(body.name).trim() : existing.name,
          categorySlug: body.categorySlug !== undefined ? String(body.categorySlug).trim() : existing.categorySlug,
          brand: body.brand !== undefined ? String(body.brand).trim() : existing.brand,
          price: body.price !== undefined ? Number(body.price) : existing.price,
          salePrice: body.salePrice !== undefined ? Number(body.salePrice || 0) : existing.salePrice,
          stock: body.stock !== undefined ? Math.max(0, Math.floor(Number(body.stock))) : existing.stock,
          badge: body.badge !== undefined ? String(body.badge).trim() : existing.badge,
          featured: body.featured !== undefined ? Boolean(body.featured) : existing.featured,
          trending: body.trending !== undefined ? Boolean(body.trending) : existing.trending,
          active: body.active !== undefined ? Boolean(body.active) : existing.active,
          variants: variants.length ? variants : ['Standard'],
          image,
          gallery,
          description: body.description !== undefined ? String(body.description).trim() : existing.description,
          specs: body.specs && typeof body.specs === 'object' ? body.specs : existing.specs,
          updatedAt: new Date().toISOString()
        };
        await persistDB(db);
        return sendJSON(res, 200, { ok: true, product: enrichProduct(db.products[idx], getCategoryMap(db)) });
      }

      if (method === 'DELETE') {
        const [removed] = db.products.splice(idx, 1);
        await persistDB(db);
        return sendJSON(res, 200, { ok: true, deletedId: removed.id });
      }
    }

    const prodToggleMatch = pathname.match(/^\/api\/admin\/products\/([^/]+)\/toggle$/);
    if (prodToggleMatch && method === 'PATCH') {
      const id = decodeURIComponent(prodToggleMatch[1]);
      const prod = db.products.find((p) => p.id === id);
      if (!prod) return sendError(res, 404, 'Product not found.');
      const body = await readBody(req);
      const field = String(body.field || 'active');
      if (['active', 'featured', 'trending'].includes(field)) {
        prod[field] = body.value !== undefined ? Boolean(body.value) : !prod[field];
        prod.updatedAt = new Date().toISOString();
        await persistDB(db);
      }
      return sendJSON(res, 200, { ok: true, product: enrichProduct(prod, getCategoryMap(db)) });
    }

    // ---- ADMIN CATEGORIES CRUD ----
    if (method === 'GET' && pathname === '/api/admin/categories') {
      const list = [...db.categories]
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
        .map((c) => ({
          ...c,
          productCount: db.products.filter((p) => p.categorySlug === c.slug).length
        }));
      return sendJSON(res, 200, { ok: true, categories: list });
    }

    if (method === 'POST' && pathname === '/api/admin/categories') {
      const body = await readBody(req);
      const name = String(body.name || '').trim();
      if (!name) return sendError(res, 400, 'Category name is required.');
      let slug = slugify(body.slug || name);
      if (db.categories.some((c) => c.slug === slug)) {
        slug = `${slug}-${Date.now().toString().slice(-3)}`;
      }
      const cat = {
        id: `cat-${Date.now()}`,
        name,
        slug,
        description: String(body.description || '').trim(),
        image: String(body.image || '/assets/images/deep-white-headset.webp').trim(),
        icon: String(body.icon || 'fa-mobile-alt').trim(),
        active: body.active !== undefined ? Boolean(body.active) : true,
        sortOrder: Number(body.sortOrder || db.categories.length + 1)
      };
      db.categories.push(cat);
      await persistDB(db);
      return sendJSON(res, 201, { ok: true, category: cat });
    }

    const catMatch = pathname.match(/^\/api\/admin\/categories\/([^/]+)$/);
    if (catMatch) {
      const id = decodeURIComponent(catMatch[1]);
      const idx = db.categories.findIndex((c) => c.id === id);
      if (idx === -1) return sendError(res, 404, 'Category not found.');
      if (method === 'PUT') {
        const body = await readBody(req);
        const existing = db.categories[idx];
        db.categories[idx] = {
          ...existing,
          name: body.name !== undefined ? String(body.name).trim() : existing.name,
          description: body.description !== undefined ? String(body.description).trim() : existing.description,
          image: body.image !== undefined ? String(body.image).trim() || existing.image : existing.image,
          icon: body.icon !== undefined ? String(body.icon).trim() : existing.icon,
          active: body.active !== undefined ? Boolean(body.active) : existing.active,
          sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : existing.sortOrder
        };
        await persistDB(db);
        return sendJSON(res, 200, { ok: true, category: db.categories[idx] });
      }
      if (method === 'DELETE') {
        const [removed] = db.categories.splice(idx, 1);
        await persistDB(db);
        return sendJSON(res, 200, { ok: true, deletedId: removed.id });
      }
    }

    // ---- ADMIN ORDERS ----
    if (method === 'GET' && pathname === '/api/admin/orders') {
      const status = (urlObj.searchParams.get('status') || '').trim();
      const search = (urlObj.searchParams.get('search') || '').trim().toLowerCase();
      let list = [...db.orders];
      if (status && status !== 'All') {
        list = list.filter((o) => o.status === status);
      }
      if (search) {
        list = list.filter((o) => {
          const hay = `${o.orderNumber} ${o.customerName} ${o.phone} ${o.city} ${o.email}`.toLowerCase();
          return hay.includes(search);
        });
      }
      return sendJSON(res, 200, { ok: true, orders: list });
    }

    const orderMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)$/);
    if (orderMatch) {
      const id = decodeURIComponent(orderMatch[1]);
      const idx = db.orders.findIndex((o) => o.id === id || o.orderNumber === id);
      if (idx === -1) return sendError(res, 404, 'Order not found.');
      if (method === 'GET') {
        return sendJSON(res, 200, { ok: true, order: db.orders[idx] });
      }
      if (method === 'PATCH' || method === 'PUT') {
        const body = await readBody(req);
        const existing = db.orders[idx];
        const allowedStatuses = ['Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];
        if (body.status && allowedStatuses.includes(body.status)) {
          existing.status = body.status;
          if (body.status === 'Delivered' && existing.paymentMethod === 'COD') {
            existing.paymentStatus = 'Paid';
          }
        }
        if (body.paymentStatus !== undefined) existing.paymentStatus = String(body.paymentStatus);
        if (body.adminNote !== undefined) existing.adminNote = String(body.adminNote);
        existing.updatedAt = new Date().toISOString();
        await persistDB(db);
        return sendJSON(res, 200, { ok: true, order: existing });
      }
      if (method === 'DELETE') {
        const [removed] = db.orders.splice(idx, 1);
        await persistDB(db);
        return sendJSON(res, 200, { ok: true, deletedId: removed.id });
      }
    }

    // ---- ADMIN SETTINGS ----
    if (method === 'GET' && pathname === '/api/admin/settings') {
      return sendJSON(res, 200, { ok: true, settings: db.settings });
    }

    if (method === 'PUT' && pathname === '/api/admin/settings') {
      const body = await readBody(req);
      db.settings = {
        ...db.settings,
        storeName: body.storeName !== undefined ? String(body.storeName).trim() : db.settings.storeName,
        tagline: body.tagline !== undefined ? String(body.tagline).trim() : db.settings.tagline,
        announcementText: body.announcementText !== undefined ? String(body.announcementText).trim() : db.settings.announcementText,
        currency: body.currency !== undefined ? String(body.currency).trim() : db.settings.currency,
        phone: body.phone !== undefined ? String(body.phone).trim() : db.settings.phone,
        whatsapp: body.whatsapp !== undefined ? String(body.whatsapp).trim() : db.settings.whatsapp,
        email: body.email !== undefined ? String(body.email).trim() : db.settings.email,
        address: body.address !== undefined ? String(body.address).trim() : db.settings.address,
        freeShippingThreshold: body.freeShippingThreshold !== undefined ? Math.max(0, Number(body.freeShippingThreshold)) : db.settings.freeShippingThreshold,
        flatShippingFee: body.flatShippingFee !== undefined ? Math.max(0, Number(body.flatShippingFee)) : db.settings.flatShippingFee
      };
      await persistDB(db);
      return sendJSON(res, 200, { ok: true, settings: db.settings });
    }

    if (method === 'POST' && pathname === '/api/admin/password') {
      const body = await readBody(req);
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '');
      if (!verifyPassword(currentPassword, db.admin.passwordHash)) {
        return sendError(res, 400, 'Current password is incorrect.');
      }
      if (newPassword.length < 6) {
        return sendError(res, 400, 'New password must be at least 6 characters.');
      }
      db.admin.passwordHash = hashPassword(newPassword);
      await persistDB(db);
      return sendJSON(res, 200, { ok: true, message: 'Admin password updated successfully.' });
    }
  }

  return sendError(res, 404, `API endpoint not found: ${pathname}`);
}

async function requestHandler(req, res) {
  try {
    let urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    // Support Vercel rewrite query param (?__route=/api/...) while keeping all original query params
    const rewrittenRoute = urlObj.searchParams.get('__route');
    if (rewrittenRoute) {
      urlObj.searchParams.delete('__route');
      const qs = urlObj.searchParams.toString();
      urlObj = new URL(`${rewrittenRoute}${qs ? `?${qs}` : ''}`, `http://${req.headers.host || 'localhost'}`);
    }
    const pathname = decodeURIComponent(urlObj.pathname);

    if (pathname.startsWith('/api/')) {
      return await handleAPI(req, res, urlObj);
    }

    // Uploaded product images
    if (pathname.startsWith('/uploads/')) {
      const rel = pathname.slice('/uploads/'.length);
      const filePath = safeResolve(UPLOADS_DIR, rel);
      if (!filePath) return sendError(res, 403, 'Forbidden');
      return serveFile(res, filePath);
    }

    // Static assets inside public/assets/
    if (pathname.startsWith('/assets/')) {
      const pubCandidate = safeResolve(PUBLIC_DIR, pathname.slice(1));
      if (pubCandidate && fs.existsSync(pubCandidate) && fs.statSync(pubCandidate).isFile()) {
        return serveFile(res, pubCandidate);
      }
      res.writeHead(404);
      return res.end('Asset not found');
    }

    // Clean page routes
    const routeMap = {
      '/': 'index.html',
      '/home': 'index.html',
      '/shop': 'shop.html',
      '/shop/': 'shop.html',
      '/product': 'product.html',
      '/cart': 'cart.html',
      '/cart/': 'cart.html',
      '/checkout': 'checkout.html',
      '/checkout/': 'checkout.html',
      '/track-order': 'track-order.html',
      '/track': 'track-order.html',
      '/wishlist': 'track-order.html',
      '/my-account': 'track-order.html',
      '/admin': 'admin.html',
      '/admin/': 'admin.html'
    };

    if (routeMap[pathname]) {
      return serveFile(res, path.join(PUBLIC_DIR, routeMap[pathname]));
    }
    if (pathname.startsWith('/product/')) {
      return serveFile(res, path.join(PUBLIC_DIR, 'product.html'));
    }
    if (pathname.startsWith('/category/')) {
      return serveFile(res, path.join(PUBLIC_DIR, 'shop.html'));
    }

    // Static files inside public/
    const fileCandidate = safeResolve(PUBLIC_DIR, pathname.replace(/^\/+/, ''));
    if (fileCandidate && fs.existsSync(fileCandidate) && fs.statSync(fileCandidate).isFile()) {
      return serveFile(res, fileCandidate);
    }

    // Fallback to storefront home
    return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));
  } catch (err) {
    console.error('Server error:', err);
    if (!res.headersSent) {
      sendError(res, 500, err.message || 'Internal server error');
    }
  }
}

module.exports = requestHandler;

if (require.main === module) {
  const server = http.createServer(requestHandler);
  server.listen(PORT, () => {
    console.log(`\n================================================`);
    console.log(`  Algofort Mobile Accessories Store is LIVE!`);
    console.log(`  Storefront : http://localhost:${PORT}/`);
    console.log(`  Shop Page  : http://localhost:${PORT}/shop`);
    console.log(`  Admin Panel: http://localhost:${PORT}/admin`);
    console.log(`  Default Login: admin / admin123`);
    console.log(`================================================\n`);
  });
}
