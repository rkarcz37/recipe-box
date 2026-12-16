# Setting up your link helper (about 10 minutes, free)

“Get recipe from link” needs a small helper on the internet. The app sends it a
recipe link, and it reads that page and sends back just the recipe. You set it
up once on a free Cloudflare account. Only your app uses it.

**Free limit:** Cloudflare's free plan allows about 100,000 uses a day, far more
than you'll need.

## 1. Create the helper

1. Go to **dash.cloudflare.com** and sign up (free; no credit card needed).
2. In the left menu, open **Workers & Pages** (sometimes under **Compute**).
3. Click **Create**, then choose **Start with Hello World** (or **Create Worker**).
4. Name it `recipe-helper` and click **Deploy**.
5. Click **Edit code**. Delete everything in the code box, then paste in the
   whole contents of `helper/worker.js` from this repository.
6. Click **Deploy** again.
7. Copy the helper's address. It looks like
   `https://recipe-helper.YOUR-NAME.workers.dev`.

To check it works, open that address in your browser. You should see
`{"ok":true,"message":"Recipe Box helper is running."}`.

## 2. Connect the app

1. Open Recipe Box and scroll to the bottom of the main screen.
2. Paste the address into **Link helper** and tap **Save & test**.
3. You should see **✓ Your link helper is working.**

## 3. Lock it to your app (recommended)

This stops other websites from using your helper.

1. In Cloudflare, open your `recipe-helper` → **Settings** →
   **Variables and Secrets** → **Add**.
2. Name: `ALLOWED_ORIGIN`. Value: the start of the address you open Recipe Box
   from, with nothing after the domain name. For a GitHub Pages app that's
   `https://YOUR-GITHUB-NAME.github.io`.
3. Save and deploy, then tap **Save & test** in the app again to check.

## What works and what doesn't

- **Works:** most recipe websites and food blogs (AllRecipes, Food Network,
  NYT Cooking's free pages, BBC Good Food, most WordPress food blogs). They
  include organized recipe info for Google, and that's what the helper reads.
- **Doesn't work:** Facebook, Instagram, TikTok and Pinterest posts. Those sites
  hide posts from anything that isn't logged in. For these, copy the post's text
  and use **Fill from pasted text** in the app instead. No helper is needed for that.
- Some sites block automatic readers. The app will tell you. Use pasted text then too.

## Updating the helper later

If `helper/worker.js` changes, repeat step 1.5–1.6: open **Edit code**, paste the
new version and click **Deploy**.
