// Cart page: draws the cart from localStorage and starts Stripe Checkout.
(function () {
  'use strict';

  var products = window.__PRODUCTS__ || {};
  var currency = String(window.__CURRENCY__ || 'usd').toUpperCase();
  var money = new Intl.NumberFormat('en-US', { style: 'currency', currency: currency });
  var MAX_QTY = window.CART_MAX_QTY;
  var clampQty = window.clampQty;

  var appEl = document.getElementById('cart-app');
  var emptyEl = document.getElementById('cart-empty');
  var itemsEl = document.getElementById('cart-items');
  var totalEl = document.getElementById('cart-total');
  var shipNote = document.getElementById('cart-ship-note');
  var checkoutBtn = document.getElementById('checkout-btn');
  var errorEl = document.getElementById('checkout-error');
  var cancelNotice = document.getElementById('cancel-notice');

  if (window.__CANCELED__) cancelNotice.hidden = false;

  function format(cents) {
    return money.format(cents / 100);
  }

  // Keep only items that still exist in the shop.
  function cleanCart() {
    return readCart().filter(function (line) { return products[line.id]; });
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setQty(id, qty) {
    var cart = cleanCart();
    if (qty <= 0) {
      cart = cart.filter(function (line) { return line.id !== id; });
    } else {
      cart.forEach(function (line) {
        if (line.id === id) line.qty = clampQty(qty);
      });
    }
    writeCart(cart);
    errorEl.hidden = true;
    render();
  }

  function render() {
    var cart = cleanCart();
    writeCart(cart);
    itemsEl.textContent = '';

    if (!cart.length) {
      appEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    appEl.hidden = false;
    emptyEl.hidden = true;

    var total = 0;
    var hasPhysical = false;

    cart.forEach(function (line) {
      var product = products[line.id];
      var lineTotal = product.priceCents * line.qty;
      total += lineTotal;
      if (product.type === 'physical') hasPhysical = true;

      var li = el('li', 'cart-item');

      var img = document.createElement('img');
      img.className = 'cart-item-photo';
      img.src = product.image;
      img.alt = '';
      img.width = 72;
      img.height = 72;
      li.appendChild(img);

      var main = el('div', 'cart-item-main');
      var nameLink = el('a', 'cart-item-name', product.name);
      nameLink.href = '/product/' + encodeURIComponent(product.id);
      main.appendChild(nameLink);
      main.appendChild(el(
        'span',
        'cart-item-meta',
        (product.type === 'digital' ? 'Digital file' : 'Physical print') + ' - ' + format(product.priceCents) + ' each'
      ));

      var qty = el('div', 'qty');
      var minus = el('button', null, '\u2212');
      minus.type = 'button';
      minus.setAttribute('aria-label', 'One less ' + product.name);
      minus.addEventListener('click', function () { setQty(product.id, line.qty - 1); });

      var count = el('span', null, String(line.qty));

      var plus = el('button', null, '+');
      plus.type = 'button';
      plus.setAttribute('aria-label', 'One more ' + product.name);
      plus.disabled = line.qty >= MAX_QTY;
      plus.addEventListener('click', function () { setQty(product.id, line.qty + 1); });

      qty.appendChild(minus);
      qty.appendChild(count);
      qty.appendChild(plus);
      main.appendChild(qty);
      li.appendChild(main);

      var side = el('div', 'cart-item-side');
      side.appendChild(el('span', 'cart-item-total', format(lineTotal)));
      var remove = el('button', 'remove-btn', 'Remove');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Remove ' + product.name + ' from cart');
      remove.addEventListener('click', function () { setQty(product.id, 0); });
      side.appendChild(remove);
      li.appendChild(side);

      itemsEl.appendChild(li);
    });

    totalEl.textContent = format(total);
    shipNote.hidden = !hasPhysical;
  }

  checkoutBtn.addEventListener('click', async function () {
    var cart = cleanCart();
    if (!cart.length) return;

    errorEl.hidden = true;
    var oldLabel = checkoutBtn.textContent;
    checkoutBtn.disabled = true;
    checkoutBtn.textContent = 'Starting secure checkout...';

    try {
      var res = await fetch('/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: cart })
      });
      var data = await res.json().catch(function () { return {}; });
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      errorEl.textContent = data.error || 'Checkout is not available right now. Please try again.';
    } catch (err) {
      errorEl.textContent = 'Checkout is not available right now. Check your internet connection and try again.';
    }

    errorEl.hidden = false;
    checkoutBtn.disabled = false;
    checkoutBtn.textContent = oldLabel;
  });

  render();
})();
