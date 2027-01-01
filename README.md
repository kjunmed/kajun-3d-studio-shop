# Kajun 3D Studio - Shop

A small shop for Kajun 3D Studio: 3D printed items and digital 3D files.

- **Physical prints**: the buyer pays, enters a shipping address in Stripe Checkout, and you ship the print.
- **Digital files**: the buyer pays and gets a download link on the "Thank you" page.

Payments go through **Stripe Checkout** (hosted by Stripe, works well on phones).

---

## 1. Run the shop on your computer

You need [Node.js](https://nodejs.org) version 20 or newer.

1. Open a terminal in this folder.
2. Run `npm install` (only the first time).
3. Copy `.env.example` to a new file named `.env`.
4. Run `npm start`.
5. Open <http://localhost:3000> in your browser.

Stop the shop with `Ctrl + C`.

The shop works without any Stripe key. You can browse items and use the cart.
The "Checkout with card" button shows a friendly message until you add your Stripe key (see step 5).

## 2. Add or change items

All items live in one file: **`data/products.json`**.

Each item looks like this:

```json
{
  "id": "articulated-dragon",
  "name": "Articulated Dragon",
  "type": "physical",
  "price": 24,
  "image": "/images/dragon-print.jpg",
  "description": "A short text about the item.",
  "active": true
}
```

| Field | What it means |
| --- | --- |
| `id` | Short name with no spaces. Must be unique. Used in the item link. |
| `name` | Item name shown in the shop and on the Stripe checkout page. |
| `type` | `"physical"` for a printed item you ship, `"digital"` for a file download. |
| `price` | Price in your shop currency (US dollars by default). Use a number, like `24` or `12.5`. |
| `image` | Path to the photo, for example `"/images/my-photo.jpg"`. |
| `description` | Short text for the item page. |
| `file` | **Digital items only.** File name inside the `files/` folder, for example `"my-model.stl"`. |
| `active` | Set to `false` to hide an item without deleting it. |

To add an item: copy one block, change the fields, and put a comma between blocks.
To change a price: change the `price` number.
Restart the shop after you edit the file (`Ctrl + C`, then `npm start`).

## 3. Put in your own photos

Put your photos in **`public/images/`**.

The shop comes with placeholder photos. Replace them with your own photos.
Keep the same file names, or update the `"image"` path in `data/products.json`.
See `public/images/PUT-YOUR-PHOTOS-HERE.md` for the list of names.

Square photos (about 1000 x 1000 pixels, under 1 MB) look best on phones.

## 4. Put in your own digital files

Put your real files in **`files/`** (not in `public/`).

This folder is private. A buyer gets a download link only after Stripe confirms the payment.
The shop comes with three small placeholder STL files. Replace them with your real files.
Keep the same file names, or update the `"file"` name in `data/products.json`.
See `files/PUT-YOUR-DIGITAL-FILES-HERE.md` for the list of names.

## 5. Stripe keys (card payments)

You need your own Stripe account: sign up free at <https://stripe.com>.

1. Open the Stripe Dashboard and go to **Developers → API keys**:
   <https://dashboard.stripe.com/test/apikeys>
2. Make sure **Test mode** is on (the switch at the top right of the Dashboard).
3. In the **Standard keys** list, find **Secret key** and click **Reveal test key**.
   It starts with `sk_test_`.
4. Open your `.env` file and paste the key after the equals sign:

   ```
   STRIPE_SECRET_KEY=sk_test_your_key_here
   ```

5. Restart the shop.

**Test a payment:** add an item to the cart, click "Checkout with card", and pay on the Stripe page with test card `4242 4242 4242 4242`, any future date (like `12/34`), any CVC (like `123`) and any ZIP code.
No real money moves in test mode. The "Thank you" page shows the download links for digital items.

**Go live later:** when the shop is ready, open <https://dashboard.stripe.com/apikeys> with Test mode **off**, reveal your **live** secret key (it starts with `sk_live_`), and replace the value in `.env` (or in your hosting settings). Also turn on your bank account and business details in Stripe.

Keep your secret key private. Do not put it in `data/products.json` and do not share it.

**Make Stripe show your shop name:** in the Stripe Dashboard, open **Settings → Business → Business details** and set **Business name** to `Kajun 3D Studio`. Stripe uses this name on receipts and in the emails it sends to buyers. The shop also sends `Kajun 3D Studio` as the display name of each checkout, so the buyer sees it at the top of the Stripe card page. The shop name comes from `SHOP_NAME` (in `.env`, or in the hosting settings). Do the business name setting once; it applies to test mode and live mode.

### See your paid orders

- In the Stripe Dashboard, open **Payments**. Each paid order shows the items, the buyer's email, and the shipping address for physical prints.
- Make sure your Stripe account sends receipts by email: **Settings → Billing → Customer emails → Successful payments**.
- Ship physical prints to the address Stripe shows for the order. Stripe collects that address only when the cart has a physical print.

## 6. Put the shop online for free (Render)

[Render](https://render.com) hosts this shop for free. The file `render.yaml` in this folder holds the settings for Render.

1. Put the shop on GitHub (Render deploys from GitHub). Do this step on a computer:
   - Make a free account at <https://github.com>.
   - Make a new empty repository, for example `kajun-3d-studio-shop`.
   - On the repository page, click **Add file → Upload files**, and upload these from the shop folder: `server.js`, `package.json`, `package-lock.json`, `data`, `files`, `public`, `views`, `README.md`, `render.yaml`, `.env.example`, `.gitignore`. Keep the folder structure. Do not upload `node_modules` or a `.env` file.
   - Click **Commit changes**.
2. Make a free account at <https://render.com> (no credit card needed).
3. In the Render Dashboard, click **New → Blueprint**, then **Connect** next to your repository.
4. Render shows one value to fill in: `STRIPE_SECRET_KEY`. Paste your Stripe secret key (`sk_test_...` first). Then click **Deploy Blueprint**.
5. In a few minutes your shop is online at `https://kajun-3d-studio.onrender.com` (if that name is taken, Render shows your address).

Notes:
- The free Render plan sleeps after about 15 minutes with no visitors. The first visit after that takes about a minute to wake up.
- After you edit files (items, photos, files), upload the changed file to GitHub again and Render updates the shop.
- To change your Stripe key later, edit `STRIPE_SECRET_KEY` in Render: **your service → Environment**.
- If you use your own web address later, add `PUBLIC_URL` (for example `https://shop.example.com`) in **your service → Environment**. The shop works without it.

## How the digital download works

- When a cart with a digital item is paid, Stripe redirects the buyer to `/success` with the order number.
- The shop asks Stripe if that order is paid. If yes, it shows a **Download** button for each digital file in the order.
- The download link is `/download/<order>/<item>`. The shop checks with Stripe again before it sends the file.
  A link only works for a paid order and only for files in that order.
- If a file is missing from the `files/` folder, the buyer sees a page with the heading "File not ready yet."

## Files in this project

| File or folder | What it is |
| --- | --- |
| `data/products.json` | Your items: name, price, type, photo, description, file. |
| `public/images/` | Your product photos. |
| `files/` | Your digital files (private, served only after payment). |
| `server.js` | The shop server: pages, cart checkout with Stripe, downloads. |
| `views/` | Page templates (shop, item, cart, thank you). |
| `public/style.css` | Styles (mobile-friendly). |
| `public/shop.js`, `public/cart.js` | Cart logic in the browser. |
| `.env.example` | Copy to `.env` and put your Stripe key there. |
| `render.yaml` | Free hosting setup for Render. |
