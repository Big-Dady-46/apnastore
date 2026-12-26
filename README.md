# ALGOFORT — Mobile Accessories Store

Full-stack Mobile Accessories eCommerce storefront and Admin Dashboard built with zero-dependency Node.js, HTML, CSS, and vanilla JavaScript.

## Features
- **Storefront:** Home, Shop with category/brand/price/stock filters, Product Detail with variants & gallery, Shopping Cart with coupon codes (`MOBILE10`, `SAVE500`, `FREESHIP`), Checkout (COD / JazzCash / EasyPaisa / Bank Transfer), Order Tracking & Wishlist.
- **Admin Dashboard (`/admin`):** KPI overview, Orders by Status stacked bar, Inventory by Category chart, Low Stock Watchlist with instant restock, full Product CRUD (add, edit, delete, show/hide toggle, direct image upload), Category CRUD, Order management with printable invoices, and Store Settings (including password change).
- **Zero dependencies:** No `npm install` needed. Runs directly with Node.js >= 18.

## Quick Start
```bash
node server.js
```
Or double-click `start-store.bat` on Windows.

- **Storefront:** `http://localhost:3000/`
- **Admin Panel:** `http://localhost:3000/admin`
- **Default Login:** `admin` / `admin123` (change in Settings)
