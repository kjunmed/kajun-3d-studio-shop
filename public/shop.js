// Shared cart helpers. The cart lives in the visitor's browser (localStorage).
(function () {
  'use strict';

  var CART_KEY = 'kajun3d-cart';
  var MAX_QTY = 20;

  function clampQty(qty) {
    return Math.min(MAX_QTY, Math.max(1, Math.floor(Number(qty)) || 1));
  }

  function readCart() {
    try {
      var raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw
        .filter(function (line) { return line && typeof line.id === 'string'; })
        .map(function (line) { return { id: line.id, qty: clampQty(line.qty) }; });
    } catch (err) {
      return [];
    }
  }

  function writeCart(cart) {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch (err) {
      // Example: private browsing. The cart still works on this page only.
    }
    updateBadge();
  }

  // Add one item to the cart.
  function addToCart(id) {
    var cart = readCart();
    var line = null;
    for (var i = 0; i < cart.length; i++) {
      if (cart[i].id === id) { line = cart[i]; break; }
    }
    if (line) {
      line.qty = clampQty(line.qty + 1);
    } else {
      cart.push({ id: id, qty: 1 });
    }
    writeCart(cart);
  }

  function updateBadge() {
    var badge = document.getElementById('cart-count');
    if (!badge) return;
    var count = readCart().reduce(function (sum, line) { return sum + line.qty; }, 0);
    badge.textContent = String(count);
    badge.hidden = count === 0;
  }

  window.CART_MAX_QTY = MAX_QTY;
  window.clampQty = clampQty;
  window.readCart = readCart;
  window.writeCart = writeCart;
  window.addToCart = addToCart;

  updateBadge();
})();
