# Setting up your link helper (about 10 minutes, free)

“Get recipe from link” needs a small helper on the internet. The app sends it a
recipe link, and it reads that page and sends back just the recipe. It runs on a
free Cloudflare account, and only your app uses it.

**Free limit:** Cloudflare's free plan allows about 100,000 uses a day.

The easy way is to **connect Cloudflare to this GitHub repository**. Cloudflare
then reads the helper from GitHub, so you never copy code, and any future
improvement installs itself. It works on a phone too.

The settings Cloudflare needs are in `wrangler.jsonc` at the top of this
repository. They name the helper **recpie-helper** and lock it to the app at
`https://rkarcz37.github.io`.

## Way 1: Connect the helper you already made

Use this if you already created a Worker named **recpie-helper**.

1. Go to **dash.cloudflare.com** → **Workers & Pages** (sometimes under
   **Compute**) → click **recpie-helper**.
2. Open **Settings** → find **Builds** → click **Connect**.
3. Choose **GitHub**. If asked, sign in to GitHub and allow Cloudflare to see
   your repositories (you can allow just `recipe-box`).
4. Pick the repository **recipe-box** and the branch **main**. Leave the other
   boxes as they are (build command empty, deploy command `npx wrangler deploy`,
   root directory `/`).
5. Click **Connect** (or **Save**). Cloudflare installs the helper from GitHub.
   Watch the **Deployments** tab until it says **Success** (1–2 minutes).

## Way 2: Start fresh from GitHub

Use this if you haven't made a helper yet, or deleted it.

1. Go to **dash.cloudflare.com** → **Workers & Pages** → **Create**.
2. Choose **Import a repository** (or **Continue with GitHub**).
3. Sign in to GitHub and allow Cloudflare to see **recipe-box**.
4. Pick **recipe-box**. Set the project name to exactly **recpie-helper**
   (same spelling as in `wrangler.jsonc`). Leave the other settings as they are.
5. Click **Create and deploy**. Wait for **Success** (1–2 minutes).

## Check it works

1. Find your helper's address on its page in Cloudflare. It looks like
   `https://recpie-helper.YOUR-NAME.workers.dev`.
2. Open it in your browser. You should see
   `{"ok":true,"message":"Recipe Box helper is running."}`
3. In Recipe Box, scroll to the bottom of the main screen, paste the address
   into **Link helper** and tap **Save & test**. You should see
   **✓ Your link helper is working.**

## If something goes wrong

- **Build failed, with a message about the name:** the helper's name in Cloudflare
  must be exactly `recpie-helper`. Either rename it in Cloudflare, or ask Claude
  to change the name in `wrangler.jsonc` to match.
- **“This helper only works for its own Recipe Box app”** in the app: your app
  isn't opened from `https://rkarcz37.github.io`. Ask Claude to change the
  `ALLOWED_ORIGIN` line in `wrangler.jsonc` to your app's address.
- **“Couldn’t reach your link helper”:** the address in the app is mistyped.
  Copy it again from Cloudflare.

## The copy-and-paste way (no GitHub connection)

On a computer you can instead open the helper in Cloudflare → **Edit code**,
replace everything with the contents of `helper/worker.js`, and click **Deploy**.
If you do it this way, also add a variable under **Settings → Variables and
Secrets**: name `ALLOWED_ORIGIN`, value `https://rkarcz37.github.io`.

## What works and what doesn't

- **Works:** most recipe websites and food blogs (Allrecipes, Food Network,
  BBC Good Food, most WordPress food blogs). They include organized recipe info
  for Google, and that's what the helper reads.
- **Doesn't work:** Facebook, Instagram, TikTok and Pinterest posts. Those sites
  hide posts from anything that isn't logged in. Copy the post's text and use
  **Fill from pasted text** in the app instead.
- Some sites block automatic readers. The app will tell you. Use pasted text then too.
