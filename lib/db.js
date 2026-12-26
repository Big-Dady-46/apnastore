'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const supabase = require('./supabase');

const IS_VERCEL = Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME);
const SEED_FILE = path.join(__dirname, '..', 'data', 'store.json');
const DATA_DIR = IS_VERCEL ? path.join('/tmp', 'algofort-data') : path.join(__dirname, '..', 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'store.json');

function ensureDirs() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  } catch (err) {
    console.warn('Could not create data dir (using in-memory fallback):', err.message);
  }
}

function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), s, 64).toString('hex');
  return `${s}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(hash, 'hex'));
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}

function createSeedData() {
  const now = new Date().toISOString();
  const categories = [
    {
      id: 'cat-earbuds',
      name: 'Earbuds & Audio',
      slug: 'earbuds-audio',
      description: 'TWS earbuds, neckbands, wired earphones and portable speakers.',
      image: '/assets/images/deep-white-headset.webp',
      icon: 'fa-headphones',
      active: true,
      sortOrder: 1
    },
    {
      id: 'cat-headsets',
      name: 'Headphones',
      slug: 'headphones',
      description: 'Wireless ANC and gaming over-ear headphones for mobile & studio.',
      image: '/assets/images/black-headpone.webp',
      icon: 'fa-headset',
      active: true,
      sortOrder: 2
    },
    {
      id: 'cat-watches',
      name: 'Smart Watches',
      slug: 'smart-watches',
      description: 'Fitness trackers, AMOLED smartwatches, straps and charging docks.',
      image: '/assets/images/apple-watch-1.webp',
      icon: 'fa-clock',
      active: true,
      sortOrder: 3
    },
    {
      id: 'cat-speakers',
      name: 'Speakers',
      slug: 'speakers',
      description: 'Compact Bluetooth speakers with deep bass and water resistance.',
      image: '/assets/images/deep-black-headset.webp',
      icon: 'fa-volume-up',
      active: true,
      sortOrder: 4
    },
    {
      id: 'cat-chargers',
      name: 'Chargers & Cables',
      slug: 'chargers-cables',
      description: 'GaN fast chargers, braided USB-C cables, MagSafe & car chargers.',
      image: '/assets/images/apple-watchglobal.webp',
      icon: 'fa-bolt',
      active: true,
      sortOrder: 5
    },
    {
      id: 'cat-cases',
      name: 'Cases & Protection',
      slug: 'cases-protection',
      description: 'Shockproof cases, MagSafe covers, tempered glass and lens guards.',
      image: '/assets/images/galaxy-ultra-5g.webp',
      icon: 'fa-shield-alt',
      active: true,
      sortOrder: 6
    },
    {
      id: 'cat-gaming',
      name: 'Mobile Gaming',
      slug: 'mobile-gaming',
      description: 'Controllers, cooling fans, triggers and low-latency gaming gear.',
      image: '/assets/images/gaming-headset.png',
      icon: 'fa-gamepad',
      active: true,
      sortOrder: 7
    },
    {
      id: 'cat-holders',
      name: 'Mounts & Stands',
      slug: 'mounts-stands',
      description: 'Desk stands, car mounts, tripods, vlog rigs and selfie accessories.',
      image: '/assets/images/action-camera.webp',
      icon: 'fa-mobile-alt',
      active: true,
      sortOrder: 8
    }
  ];

  const products = [
    {
      id: 'prod-1',
      sku: 'RBZ-AUD-101',
      name: 'Pro Bass ANC Wireless Headphones',
      slug: 'pro-bass-anc-wireless-headphones',
      categorySlug: 'headphones',
      brand: 'Anker Soundcore',
      price: 8900,
      salePrice: 6499,
      stock: 24,
      rating: 4.9,
      reviewsCount: 142,
      badge: 'Hot',
      featured: true,
      trending: true,
      active: true,
      variants: ['Matte Black', 'Arctic White', 'Midnight Blue'],
      image: '/assets/images/black-headpone.webp',
      gallery: [
        '/assets/images/black-headpone.webp',
        '/assets/images/deep-black-headset.webp',
        '/assets/images/deep-white-headset.webp'
      ],
      description: 'Experience studio-grade sound on the go with hybrid Active Noise Cancellation, 45-hour battery life, and ultra-soft memory foam earcups built for all-day comfort.',
      specs: {
        'Connectivity': 'Bluetooth 5.3 + 3.5mm AUX',
        'Battery Life': 'Up to 45 Hours (ANC Off)',
        'Charging': 'USB-C Fast Charge (10m = 4h)',
        'Driver Size': '40mm Titanium Dynamic',
        'Warranty': '6 Months Replacement'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-2',
      sku: 'RBZ-WTC-201',
      name: 'Series 10 AMOLED Smart Watch',
      slug: 'series-10-amoled-smart-watch',
      categorySlug: 'smart-watches',
      brand: 'Apple Style',
      price: 12500,
      salePrice: 9499,
      stock: 18,
      rating: 4.8,
      reviewsCount: 98,
      badge: 'Sale',
      featured: true,
      trending: true,
      active: true,
      variants: ['Midnight Black', 'Starlight Silver', 'Ocean Blue'],
      image: '/assets/images/apple-watch-1.webp',
      gallery: [
        '/assets/images/apple-watch-1.webp',
        '/assets/images/apple-watch-black.webp',
        '/assets/images/blue-watch.webp'
      ],
      description: 'Edge-to-edge 2.02" AMOLED always-on display with Bluetooth calling, heart rate & SpO2 tracking, IP68 water resistance, and 5-day battery endurance.',
      specs: {
        'Display': '2.02" AMOLED 60Hz',
        'Water Resistance': 'IP68 Splash & Dust Proof',
        'Calling': 'Bluetooth HD Mic & Speaker',
        'Compatibility': 'iOS 12+ & Android 8+',
        'Warranty': '6 Months Official'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-3',
      sku: 'RBZ-SPK-301',
      name: 'PulseMini Waterproof Bluetooth Speaker',
      slug: 'pulsemini-waterproof-bluetooth-speaker',
      categorySlug: 'speakers',
      brand: 'JBL Style',
      price: 5800,
      salePrice: 4299,
      stock: 31,
      rating: 4.7,
      reviewsCount: 74,
      badge: 'Best Seller',
      featured: true,
      trending: false,
      active: true,
      variants: ['Graphite Black', 'Royal Blue', 'Sunset Red'],
      image: '/assets/images/deep-black-headset.webp',
      gallery: [
        '/assets/images/deep-black-headset.webp',
        '/assets/images/deep-black-headset.webp'
      ],
      description: 'Pocket-sized powerhouse delivering 20W stereo bass, RGB ambient ring, TWS dual-pairing, and 12-hour playtime for indoor vibes and outdoor trips.',
      specs: {
        'Output Power': '20W Dual Driver',
        'Playtime': '12 Hours Continuous',
        'Waterproof': 'IPX6 Splashproof',
        'Bluetooth': 'v5.3 (15m Range)',
        'Warranty': '6 Months'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-4',
      sku: 'RBZ-GMG-401',
      name: 'Havit RGB Mobile Gaming Headset',
      slug: 'havit-rgb-mobile-gaming-headset',
      categorySlug: 'mobile-gaming',
      brand: 'Havit',
      price: 4500,
      salePrice: 3299,
      stock: 22,
      rating: 4.8,
      reviewsCount: 65,
      badge: 'Hot',
      featured: true,
      trending: true,
      active: true,
      variants: ['Phantom Black', 'Frost White'],
      image: '/assets/images/gaming-headset.png',
      gallery: [
        '/assets/images/gaming-headset.png',
        '/assets/images/gaming-headset-two.webp'
      ],
      description: 'Zero-latency 3D surround sound headset tuned for PUBG Mobile, CODM, and Free Fire with detachable noise-cancelling boom mic and breathable mesh pads.',
      specs: {
        'Driver': '50mm Neodymium',
        'Microphone': 'Detachable ENC Boom Mic',
        'Cable': '2.1m Braided + Type-C Adapter',
        'Lighting': 'Dynamic RGB Edge',
        'Warranty': '6 Months'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-5',
      sku: 'RBZ-CHG-501',
      name: '65W GaN Triple-Port Fast Charger',
      slug: '65w-gan-triple-port-fast-charger',
      categorySlug: 'chargers-cables',
      brand: 'Anker',
      price: 4900,
      salePrice: 3750,
      stock: 40,
      rating: 4.9,
      reviewsCount: 186,
      badge: 'Best Seller',
      featured: true,
      trending: true,
      active: true,
      variants: ['Arctic White', 'Matte Black'],
      image: '/assets/images/apple-watchglobal.webp',
      gallery: [
        '/assets/images/apple-watchglobal.webp'
      ],
      description: 'Ultra-compact Gallium Nitride fast wall charger with 2x USB-C PD 3.0 and 1x USB-A QC 3.0 ports—charge your iPhone, Samsung Galaxy, and tablet simultaneously.',
      specs: {
        'Max Output': '65W Total PD 3.0 / PPS',
        'Ports': '2x USB-C + 1x USB-A',
        'Protection': 'Over-voltage, Temp & Short-circuit',
        'Size': '45% Smaller than Standard',
        'Warranty': '12 Months Replacement'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-6',
      sku: 'RBZ-CAS-601',
      name: 'Titanium Armor MagSafe Case (S26 / iPhone 17)',
      slug: 'titanium-armor-magsafe-case',
      categorySlug: 'cases-protection',
      brand: 'Spigen Style',
      price: 2400,
      salePrice: 1799,
      stock: 64,
      rating: 4.7,
      reviewsCount: 112,
      badge: 'New',
      featured: true,
      trending: true,
      active: true,
      variants: ['iPhone 17 Pro Max', 'Galaxy S26 Ultra', 'iPhone 16 Pro'],
      image: '/assets/images/galaxy-ultra-5g.webp',
      gallery: [
        '/assets/images/galaxy-ultra-5g.webp',
        '/assets/images/galaxy-back-side.webp'
      ],
      description: 'Military-grade 10ft drop-tested MagSafe case with raised camera bezel, anti-yellow matte backplate, and strong N52 magnetic ring for chargers and wallets.',
      specs: {
        'Material': 'TPU Bumper + Matte PC Back',
        'MagSafe': 'N52 Strong Alignment Ring',
        'Drop Rating': 'MIL-STD-810G (10ft)',
        'Finish': 'Fingerprint-resistant Matte',
        'Warranty': '3 Months'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-7',
      sku: 'RBZ-AUD-102',
      name: 'Studio White Wireless Headset',
      slug: 'studio-white-wireless-headset',
      categorySlug: 'earbuds-audio',
      brand: 'Sony Style',
      price: 7200,
      salePrice: 5499,
      stock: 15,
      rating: 4.6,
      reviewsCount: 53,
      badge: 'Sale',
      featured: false,
      trending: true,
      active: true,
      variants: ['Dust White', 'Carbon Black'],
      image: '/assets/images/deep-white-headset.webp',
      gallery: [
        '/assets/images/deep-white-headset.webp',
        '/assets/images/deep-dust-white.webp'
      ],
      description: 'Clean minimalist aesthetic with crisp vocals, dual-device multipoint switching, foldable travel hinges, and crystal-clear call microphones.',
      specs: {
        'Connectivity': 'Bluetooth 5.3 Multipoint',
        'Battery Life': '38 Hours',
        'Weight': '195g Ultra-Light',
        'Foldable': 'Yes, Travel Hinge',
        'Warranty': '6 Months'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-8',
      sku: 'RBZ-WTC-202',
      name: 'Watch Ultra Silicone Sport Band & Charger Kit',
      slug: 'watch-ultra-sport-band-kit',
      categorySlug: 'smart-watches',
      brand: 'Ugreen',
      price: 3900,
      salePrice: 2899,
      stock: 29,
      rating: 4.8,
      reviewsCount: 41,
      badge: 'New',
      featured: true,
      trending: false,
      active: true,
      variants: ['Deep Blue', 'Stealth Black', 'Alpine White'],
      image: '/assets/images/blue-watch.webp',
      gallery: [
        '/assets/images/blue-watch.webp',
        '/assets/images/apple-watch-white.webp'
      ],
      description: 'Complete smartwatch refresh pack featuring a sweat-proof fluoroelastomer sport strap plus magnetic USB-C fast charging puck.',
      specs: {
        'Strap Size': '42/44/45/49mm Compatible',
        'Material': 'Soft Fluoroelastomer Silicone',
        'Charger': 'USB-C Magnetic 5W',
        'Length': 'Adjustable 130–210mm',
        'Warranty': '3 Months'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-9',
      sku: 'RBZ-SPK-302',
      name: 'BoomBox Mini 360° Portable Speaker',
      slug: 'boombox-mini-360-speaker',
      categorySlug: 'speakers',
      brand: 'Baseus',
      price: 6500,
      salePrice: 4999,
      stock: 19,
      rating: 4.7,
      reviewsCount: 38,
      badge: 'Sale',
      featured: false,
      trending: true,
      active: true,
      variants: ['Jet Black', 'Slate Gray'],
      image: '/assets/images/deep-black-headset.webp',
      gallery: [
        '/assets/images/deep-black-headset.webp',
        '/assets/images/deep-black-headset.webp'
      ],
      description: '360-degree omnidirectional sound with built-in TF card slot, FM radio, carry lanyard, and hands-free speakerphone.',
      specs: {
        'Output': '15W Stereo',
        'Battery': '2400mAh (10h Play)',
        'Inputs': 'BT 5.3 / AUX / MicroSD',
        'Weight': '380g',
        'Warranty': '6 Months'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-10',
      sku: 'RBZ-HLD-801',
      name: '4K Action Mount & Vlog Tripod Kit',
      slug: '4k-action-mount-vlog-tripod-kit',
      categorySlug: 'mounts-stands',
      brand: 'Insta360 Style',
      price: 4200,
      salePrice: 3199,
      stock: 14,
      rating: 4.8,
      reviewsCount: 49,
      badge: 'New',
      featured: false,
      trending: false,
      active: true,
      variants: ['Classic Black'],
      image: '/assets/images/action-camera.webp',
      gallery: [
        '/assets/images/action-camera.webp',
        '/assets/images/black-camera.webp'
      ],
      description: 'All-in-one aluminum phone tripod, magnetic quick-release mount, cold-shoe mic slot, and wireless Bluetooth shutter remote for creators.',
      specs: {
        'Material': 'CNC Aluminum Alloy',
        'Max Height': '150cm Telescopic',
        'Clamp Width': '58mm–92mm Phones',
        'Remote': 'Bluetooth 10m Range',
        'Warranty': '6 Months'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-11',
      sku: 'RBZ-CAS-602',
      name: 'Crystal Clear Anti-Shock Bumper Case',
      slug: 'crystal-clear-anti-shock-bumper-case',
      categorySlug: 'cases-protection',
      brand: 'Baseus',
      price: 1600,
      salePrice: 1199,
      stock: 85,
      rating: 4.5,
      reviewsCount: 129,
      badge: '',
      featured: false,
      trending: false,
      active: true,
      variants: ['Clear / iPhone 17', 'Clear / S26 Ultra', 'Clear / Vivo V40'],
      image: '/assets/images/galaxy-s20-white.webp',
      gallery: [
        '/assets/images/galaxy-s20-white.webp',
        '/assets/images/galaxy-s20.webp'
      ],
      description: 'Ultra-transparent optical grade PC back with air-cushion corners to show off your phone finish while keeping it protected from everyday drops.',
      specs: {
        'Thickness': '1.5mm Slim Profile',
        'Corners': 'Air-Cushion Shock Guards',
        'Anti-Yellow': 'UV-Resistant Coating',
        'Wireless Charge': 'Fully Compatible',
        'Warranty': '1 Month'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-12',
      sku: 'RBZ-GMG-402',
      name: 'Pro Studio Deep-Black Headset',
      slug: 'pro-studio-deep-black-headset',
      categorySlug: 'headphones',
      brand: 'Havit',
      price: 6900,
      salePrice: 5199,
      stock: 6,
      rating: 4.7,
      reviewsCount: 44,
      badge: 'Hot',
      featured: true,
      trending: false,
      active: true,
      variants: ['Deep Black', 'Silver Edition'],
      image: '/assets/images/deep-black-headset.webp',
      gallery: [
        '/assets/images/deep-black-headset.webp',
        '/assets/images/black-headshet.webp'
      ],
      description: 'Immersive low-end punch with plush protein-leather pads, passive noise isolation, and multi-platform compatibility across mobile, tablet, and PC.',
      specs: {
        'Impedance': '32 Ohm',
        'Frequency': '20Hz – 20kHz',
        'Cable': 'Braided Tangle-Free',
        'Connector': '3.5mm + USB-C',
        'Warranty': '6 Months'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-13',
      sku: 'RBZ-AUD-103',
      name: 'AirFit Wireless Earbuds Pro (ANC)',
      slug: 'airfit-wireless-earbuds-pro',
      categorySlug: 'earbuds-audio',
      brand: 'Anker Soundcore',
      price: 5900,
      salePrice: 4499,
      stock: 34,
      rating: 4.9,
      reviewsCount: 204,
      badge: 'Best Seller',
      featured: true,
      trending: true,
      active: true,
      variants: ['Pearl White', 'Obsidian Black'],
      image: '/assets/images/deep-white-headset.webp',
      gallery: [
        '/assets/images/deep-white-headset.webp',
        '/assets/images/deep-white-headset.webp'
      ],
      description: 'Featherweight in-ear TWS earbuds with hybrid noise cancellation, transparency mode, 4-mic ENC calling, and wireless charging case totaling 32 hours.',
      specs: {
        'Playtime': '7h Buds / 32h with Case',
        'Waterproof': 'IPX5 Sweat Resistant',
        'Noise Cancel': 'Active ANC + Transparency',
        'Charging': 'USB-C & Qi Wireless',
        'Warranty': '6 Months Replacement'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-14',
      sku: 'RBZ-HLD-802',
      name: 'Foldable Aluminum Tablet & Phone Stand',
      slug: 'foldable-aluminum-tablet-phone-stand',
      categorySlug: 'mounts-stands',
      brand: 'Ugreen',
      price: 2200,
      salePrice: 1599,
      stock: 48,
      rating: 4.6,
      reviewsCount: 77,
      badge: 'Sale',
      featured: false,
      trending: false,
      active: true,
      variants: ['Space Gray', 'Silver'],
      image: '/assets/images/apple-tab-2.webp',
      gallery: [
        '/assets/images/apple-tab-2.webp',
        '/assets/images/tab-black.webp'
      ],
      description: 'Heavy-duty dual-hinge desk stand that folds flat for your pocket. Anti-slip silicone pads hold any phone or iPad rock-steady during calls or streaming.',
      specs: {
        'Material': 'Anodized Aluminum',
        'Compatibility': '4" to 12.9" Devices',
        'Angle': '270° Dual-Axis Adjustable',
        'Weight': '180g',
        'Warranty': '6 Months'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-15',
      sku: 'RBZ-CHG-502',
      name: '100W Braided USB-C to USB-C Fast Cable (2m)',
      slug: '100w-braided-usbc-fast-cable',
      categorySlug: 'chargers-cables',
      brand: 'Ugreen',
      price: 1500,
      salePrice: 999,
      stock: 92,
      rating: 4.8,
      reviewsCount: 158,
      badge: 'Hot',
      featured: false,
      trending: true,
      active: true,
      variants: ['Black Braided 2m', 'White Braided 2m'],
      image: '/assets/images/acc-gan-charger.png',
      gallery: [
        '/assets/images/acc-gan-charger.png'
      ],
      description: 'E-Marker smart chip delivers safe 100W super-fast charging and 480Mbps data sync. Double-nylon weave survives 30,000+ bends.',
      specs: {
        'Power': '100W (20V/5A) PD 3.0',
        'Length': '2 Meters',
        'Data Speed': '480 Mbps',
        'Durability': '30,000+ Bend Tested',
        'Warranty': '6 Months'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'prod-16',
      sku: 'RBZ-GMG-403',
      name: 'Apex Wireless Gaming Headset Edition',
      slug: 'apex-wireless-gaming-headset',
      categorySlug: 'mobile-gaming',
      brand: 'Havit',
      price: 8500,
      salePrice: 6899,
      stock: 4,
      rating: 4.9,
      reviewsCount: 61,
      badge: 'Sale',
      featured: false,
      trending: true,
      active: true,
      variants: ['Stealth Black', 'White Chrome'],
      image: '/assets/images/gaming-headset-two.webp',
      gallery: [
        '/assets/images/gaming-headset-two.webp',
        '/assets/images/gaming-headset.png'
      ],
      description: 'Dual-mode 2.4GHz USB-C dongle + Bluetooth 5.3 gaming headset with ultra-low 20ms latency, spatial audio tuning, and 35-hour battery.',
      specs: {
        'Latency': '20ms Ultra-Low (2.4GHz)',
        'Battery': '35 Hours Gaming',
        'Audio': '7.1 Virtual Surround',
        'Compatibility': 'Android, iPhone, PC, PS5',
        'Warranty': '12 Months'
      },
      createdAt: now,
      updatedAt: now
    }
  ];

  const orders = [
    {
      id: 'ord-1001',
      orderNumber: 'RBZ-1001',
      customerName: 'Usman Ali',
      phone: '0300-1234567',
      email: 'usman.ali@example.com',
      city: 'Lahore',
      address: 'House 24-B, Block G, Johar Town',
      notes: 'Please call before delivery.',
      paymentMethod: 'COD',
      paymentStatus: 'Pending',
      status: 'Delivered',
      couponCode: 'MOBILE10',
      subtotal: 15998,
      discount: 1600,
      shipping: 0,
      total: 14398,
      items: [
        {
          productId: 'prod-1',
          name: 'Pro Bass ANC Wireless Headphones',
          image: '/assets/images/black-headpone.webp',
          variant: 'Matte Black',
          price: 6499,
          qty: 1
        },
        {
          productId: 'prod-2',
          name: 'Series 10 AMOLED Smart Watch',
          image: '/assets/images/apple-watch-1.webp',
          variant: 'Midnight Black',
          price: 9499,
          qty: 1
        }
      ],
      adminNote: 'Dispatched via TCS. Delivered & cash collected.',
      createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
      updatedAt: new Date(Date.now() - 86400000 * 1).toISOString()
    },
    {
      id: 'ord-1002',
      orderNumber: 'RBZ-1002',
      customerName: 'Ayesha Khan',
      phone: '0321-7654321',
      email: 'ayesha.k@example.com',
      city: 'Karachi',
      address: 'Flat 12, Clifton Block 5',
      notes: 'Gift wrap if available.',
      paymentMethod: 'JazzCash',
      paymentStatus: 'Paid',
      status: 'Shipped',
      couponCode: '',
      subtotal: 8249,
      discount: 0,
      shipping: 0,
      total: 8249,
      items: [
        {
          productId: 'prod-13',
          name: 'AirFit Wireless Earbuds Pro (ANC)',
          image: '/assets/images/deep-white-headset.webp',
          variant: 'Pearl White',
          price: 4499,
          qty: 1
        },
        {
          productId: 'prod-5',
          name: '65W GaN Triple-Port Fast Charger',
          image: '/assets/images/apple-watchglobal.webp',
          variant: 'Arctic White',
          price: 3750,
          qty: 1
        }
      ],
      adminNote: 'Tracking #LCS-498212',
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 12).toISOString()
    },
    {
      id: 'ord-1003',
      orderNumber: 'RBZ-1003',
      customerName: 'Hamza Tariq',
      phone: '0333-5559876',
      email: 'hamza.t@example.com',
      city: 'Islamabad',
      address: 'Street 9, Sector F-10/2',
      notes: '',
      paymentMethod: 'COD',
      paymentStatus: 'Pending',
      status: 'Confirmed',
      couponCode: '',
      subtotal: 3299,
      discount: 0,
      shipping: 250,
      total: 3549,
      items: [
        {
          productId: 'prod-4',
          name: 'Havit RGB Mobile Gaming Headset',
          image: '/assets/images/gaming-headset.png',
          variant: 'Phantom Black',
          price: 3299,
          qty: 1
        }
      ],
      adminNote: 'Confirmed on call.',
      createdAt: new Date(Date.now() - 3600000 * 18).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 8).toISOString()
    },
    {
      id: 'ord-1004',
      orderNumber: 'RBZ-1004',
      customerName: 'Bilal Ahmed',
      phone: '0345-2223344',
      email: 'bilal.a@example.com',
      city: 'Faisalabad',
      address: 'Shop 7, Susan Road',
      notes: 'Urgent order',
      paymentMethod: 'COD',
      paymentStatus: 'Pending',
      status: 'Pending',
      couponCode: '',
      subtotal: 3598,
      discount: 0,
      shipping: 250,
      total: 3848,
      items: [
        {
          productId: 'prod-6',
          name: 'Titanium Armor MagSafe Case (S26 / iPhone 17)',
          image: '/assets/images/galaxy-ultra-5g.webp',
          variant: 'iPhone 17 Pro Max',
          price: 1799,
          qty: 2
        }
      ],
      adminNote: '',
      createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 2).toISOString()
    }
  ];

  const settings = {
    storeName: 'Algofort',
    tagline: 'Premium Mobile Accessories',
    announcementText: 'Free Nationwide Delivery above Rs. 5,000 • Use code MOBILE10 for 10% OFF!',
    currency: 'Rs.',
    phone: '+92 300 1234567',
    whatsapp: '923001234567',
    email: 'support@algofort.store',
    address: 'Hall Road Tech Plaza, Lahore, Pakistan',
    freeShippingThreshold: 5000,
    flatShippingFee: 250,
    coupons: [
      { code: 'MOBILE10', type: 'percent', value: 10, minSubtotal: 1000, active: true },
      { code: 'SAVE500', type: 'fixed', value: 500, minSubtotal: 3000, active: true },
      { code: 'FREESHIP', type: 'shipping', value: 0, minSubtotal: 0, active: true }
    ]
  };

  const admin = {
    username: 'admin',
    name: 'Store Admin',
    passwordHash: hashPassword('admin123')
  };

  return {
    meta: { nextOrderSeq: 1005, version: 1 },
    admin,
    settings,
    categories,
    products,
    orders
  };
}

let dbCache = null;

function loadDB() {
  ensureDirs();
  if (dbCache) return dbCache;
  // Prefer runtime DB_FILE (local data/ or Vercel /tmp/), fall back to bundled SEED_FILE
  const readTarget = fs.existsSync(DB_FILE) ? DB_FILE : (fs.existsSync(SEED_FILE) ? SEED_FILE : null);
  if (!readTarget) {
    dbCache = createSeedData();
    saveDB(dbCache);
    return dbCache;
  }
  try {
    const raw = fs.readFileSync(readTarget, 'utf8');
    dbCache = JSON.parse(raw);
    if (!dbCache.products || !dbCache.categories || !dbCache.orders || !dbCache.settings || !dbCache.admin) {
      dbCache = createSeedData();
      saveDB(dbCache);
    }
    return dbCache;
  } catch (err) {
    console.error('Failed to read store.json, recreating seed:', err);
    dbCache = createSeedData();
    saveDB(dbCache);
    return dbCache;
  }
}

function saveDB(data) {
  ensureDirs();
  const target = data || dbCache;
  dbCache = target;
  try {
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(target, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.warn('Could not persist store.json to disk (kept in memory):', err.message);
  }
}

async function ensureDB() {
  if (supabase.isConfigured()) {
    try {
      const remote = await supabase.fetchStoreState();
      if (remote && remote.products && remote.categories && remote.orders && remote.settings && remote.admin) {
        dbCache = remote;
        return dbCache;
      }
      // First-time seed into Supabase from bundled data/store.json
      const seed = loadDB();
      await supabase.saveStoreState(seed);
      return seed;
    } catch (err) {
      console.error('Supabase load error (falling back to local seed):', err.message);
      return loadDB();
    }
  }
  return loadDB();
}

async function persistDB(data) {
  const target = data || dbCache;
  dbCache = target;
  saveDB(target);
  if (supabase.isConfigured()) {
    try {
      await supabase.saveStoreState(target);
    } catch (err) {
      console.error('Supabase save error:', err.message);
      throw err;
    }
  }
}

module.exports = {
  DATA_DIR,
  UPLOADS_DIR,
  DB_FILE,
  loadDB,
  saveDB,
  ensureDB,
  persistDB,
  slugify,
  hashPassword,
  verifyPassword
};
