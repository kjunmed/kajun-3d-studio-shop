require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const Stripe = require('stripe');

const productList = require('./data/products.json');

// ---------- Settings (change them in the .env file) ----------
const PORT = Number(process.env.PORT) || 3000;
const SHOP_NAME = process.env.SHOP_NAME || 'Kajun 3D Studio';
const CURRENCY = (process.env.CURRENCY || 'usd').trim().toLowerCase();
const PUBLIC_URL = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
const SHIPPING_COUNTRIES = (process.env.SHIPPING_COUNTRIES || 'US,CA,GB,AU,NZ,IE')
  .split(',')
  .map((code) => code.trim().toUpperCase())
  .filter(Boolean);

const FILES_DIR = path.join(__dirname, 'files');
const MAX_QTY = 20;

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;

// ---------- Products ----------
// Every item in data/products.json. Used for downloads, so a buyer can still
// download a file after the owner hides that item from the shop.
const allProductsById = new Map(productList.map((product) => [product.id, product]));

// Items shown in the shop, with the price in cents (the unit Stripe uses).
const shopProducts = productList
  .filter((product) => product.active !== false)
  .map((product) => ({ ...product, priceCents: Math.round(Number(product.price) * 100) }));
const shopById = new Map(shopProducts.map((product) => [product.id, product]));

// The short product list the cart page gives to the browser.
const cartProducts = Object.fromEntries(
  shopProducts.map((product) => [
    product.id,
    {
      id: product.id,
      name: product.name,
      type: product.type,
      priceCents: product.priceCents,
      image: product.image,
    },
  ])
);

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: CURRENCY.toUpperCase(),
});
const formatPrice = (cents) => money.format(cents / 100);
const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

// ---------- App ----------
const app = express();
app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '10kb' }));

app.use((req, res, next) => {
  res.locals.shopName = SHOP_NAME;
  res.locals.formatPrice = formatPrice;
  next();
});

function baseUrl(req) {
  return PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
}

// A simple page with a heading, a short text, and a link back to the shop.
function showMessage(res, status, heading, text) {
  return res.status(status).render('message', {
    title: `${heading} - ${SHOP_NAME}`,
    heading,
    text,
  });
}

// Digital item IDs saved in a Stripe order, for example "dragon-stl,planter-stl".
function getDigitalIds(session) {
  return String(session.metadata?.digital_ids || '').split(',').filter(Boolean);
}

// ---------- Shop ----------
app.get('/', (req, res) => {
  res.render('shop', { title: SHOP_NAME, products: shopProducts });
});

app.get('/product/:id', (req, res) => {
  const product = shopById.get(req.params.id);
  if (!product) {
    return showMessage(res, 404, 'Item not found', 'This item is not in the shop. It may have been removed.');
  }
  res.render('product', { title: `${product.name} - ${SHOP_NAME}`, product });
});

app.get('/cart', (req, res) => {
  res.render('cart', {
    title: `Your cart - ${SHOP_NAME}`,
    productsJson: safeJson(cartProducts),
    currencyJson: safeJson(CURRENCY),
    canceledJson: safeJson(req.query.canceled === '1'),
  });
});

// ---------- Stripe Checkout ----------
app.post('/checkout', async (req, res) => {
  const requested = Array.isArray(req.body?.items) ? req.body.items : [];
  const items = [];

  // The browser only sends item IDs and quantities. Prices come from data/products.json.
  for (const entry of requested) {
    const product = shopById.get(entry?.id);
    if (!product) continue;
    const qty = Math.min(MAX_QTY, Math.max(1, parseInt(entry.qty, 10) || 1));
    items.push({ product, qty });
  }

  if (items.length === 0) {
    return res.status(400).json({ error: 'Your cart is empty. Add an item before you check out.' });
  }

  if (!stripe) {
    return res.status(503).json({
      error: 'Card payment is not set up yet. Add your Stripe test key to the .env file and try again.',
    });
  }

  const hasPhysical = items.some((item) => item.product.type === 'physical');
  const digitalIds = items
    .filter((item) => item.product.type === 'digital')
    .map((item) => item.product.id);
  const origin = baseUrl(req);
  // Stripe can only show photos that are on a public https address.
  const useImages = origin.startsWith('https://');

  const lineItems = items.map(({ product, qty }) => ({
    quantity: qty,
    price_data: {
      currency: CURRENCY,
      unit_amount: product.priceCents,
      product_data: {
        name: product.name,
        description:
          product.type === 'digital'
            ? 'Digital file - download link after payment'
            : 'Physical print - ships to you',
        ...(useImages && product.image ? { images: [origin + product.image] } : {}),
      },
    },
  }));

  const sessionParams = {
    mode: 'payment',
    line_items: lineItems,
    // Show the shop name at the top of the Stripe checkout page.
    branding_settings: { display_name: SHOP_NAME },
    // Show the shop name in the payment details and on the Stripe receipt.
    payment_intent_data: { description: `${SHOP_NAME} order` },
    success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/cart?canceled=1`,
    metadata: { digital_ids: digitalIds.join(',') },
  };

  // Only physical orders need a shipping address.
  if (hasPhysical) {
    sessionParams.shipping_address_collection = { allowed_countries: SHIPPING_COUNTRIES };
  }

  try {
    const session = await stripe.checkout.sessions.create(sessionParams);
    res.json({ url: session.url });
  } catch (err) {
    console.error('Stripe checkout error:', err.message);
    res.status(500).json({ error: 'We could not start checkout. Please try again in a moment.' });
  }
});

// ---------- Order success + digital delivery ----------
app.get('/success', async (req, res) => {
  const sessionId = typeof req.query.session_id === 'string' ? req.query.session_id : '';
  if (!sessionId) {
    return showMessage(res, 400, 'Order not found', 'No order was found on this page. If you paid, check your email for the receipt from Stripe.');
  }
  if (!stripe) {
    return showMessage(res, 503, 'Order not found', 'Online payment is not set up yet, so this order cannot be checked.');
  }

  let session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['line_items'] });
  } catch (err) {
    console.error('Could not load checkout session:', err.message);
    return showMessage(res, 404, 'Order not found', 'We could not find this order. If you were charged, check your email for the receipt from Stripe.');
  }

  if (session.payment_status !== 'paid') {
    return showMessage(res, 200, 'Payment not complete yet', 'Stripe has not confirmed this payment. If you paid, refresh this page in a moment. Check your email for the receipt from Stripe.');
  }

  // Download links for the digital items in this paid order.
  const downloads = getDigitalIds(session)
    .map((id) => allProductsById.get(id))
    .filter((product) => product && product.type === 'digital')
    .map((product) => ({
      name: product.name,
      url: `/download/${encodeURIComponent(session.id)}/${encodeURIComponent(product.id)}`,
    }));

  // Shipping address (only collected when the order has a physical print).
  const details = session.collected_information?.shipping_details;
  const address = details?.address;
  const shipping = details
    ? [
        details.name,
        address?.line1,
        address?.line2,
        [address?.city, address?.state, address?.postal_code].filter(Boolean).join(', '),
        address?.country,
      ].filter(Boolean)
    : [];

  const items = (session.line_items?.data || []).map((line) => ({
    name: line.description || 'Item',
    qty: line.quantity || 1,
    amount: formatPrice(line.amount_total),
  }));

  res.render('success', {
    title: `Thank you - ${SHOP_NAME}`,
    downloads,
    shipping,
    email: session.customer_details?.email || null,
    items,
    total: formatPrice(session.amount_total || 0),
  });
});

// File download: only after Stripe confirms the payment, and only for items in that order.
app.get('/download/:sessionId/:productId', async (req, res) => {
  if (!stripe) {
    return showMessage(res, 503, 'Downloads not available', 'Online payment is not set up yet.');
  }

  let session;
  try {
    session = await stripe.checkout.sessions.retrieve(req.params.sessionId);
  } catch (err) {
    console.error('Download error:', err.message);
    return showMessage(res, 404, 'Order not found', 'We could not find this order. Go back to your order page and try the download link again.');
  }

  if (session.payment_status !== 'paid') {
    return showMessage(res, 403, 'Payment not complete yet', 'This payment is not complete yet. Pay for the order first, then use the download link on your order page.');
  }

  if (!getDigitalIds(session).includes(req.params.productId)) {
    return showMessage(res, 403, 'File not in this order', 'This file is not part of this order.');
  }

  const product = allProductsById.get(req.params.productId);
  if (!product || product.type !== 'digital' || !product.file) {
    return showMessage(res, 404, 'File not found', 'This item does not have a digital file.');
  }

  // path.basename keeps the download inside the files/ folder.
  const fileName = path.basename(product.file);
  const filePath = path.join(FILES_DIR, fileName);
  if (!fs.existsSync(filePath)) {
    console.error('Digital file is missing:', filePath);
    return showMessage(res, 404, 'File not ready yet', 'The file for this item is not in the shop folder yet. Please contact the shop owner.');
  }

  res.download(filePath, fileName);
});

// ---------- 404 + error handler ----------
app.use((req, res) => {
  showMessage(res, 404, 'Page not found', 'This page does not exist.');
});

app.use((err, req, res, next) => {
  console.error('Server error:', err.message);
  if (res.headersSent) return next(err);
  showMessage(res, 500, 'Something went wrong', 'Please go back and try again.');
});

app.listen(PORT, () => {
  console.log(`${SHOP_NAME} is running at http://localhost:${PORT}`);
  if (!stripe) {
    console.log('Stripe is not set up yet. The shop works, but checkout needs STRIPE_SECRET_KEY in .env');
  }
});
