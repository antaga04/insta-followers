# Follow Check

**See who doesn't follow you back on Instagram, using the data export Instagram gives you. Everything runs in your browser.**

- No login. You never type your Instagram password anywhere.
- No upload. Your file is opened in your browser tab and never leaves your device.
- No server. This is a static site: HTML, CSS and JavaScript files, nothing else.
- No tracking. No analytics, cookies, ads, or third-party scripts or fonts.

> Not affiliated with, endorsed by, or connected to Instagram or Meta.

---

## How to use it

### 1. Request your data from Instagram (about 2 minutes)

In the Instagram app:

1. **Profile** → **☰ menu** (top right) → **Accounts Center**
2. **Your information and permissions** → **Export your information**
   (on older versions this is called *Download your information*)
3. **Create export** → pick your profile → **Export to device**
4. **Customize information**: untick everything, then tick **Followers and following**.
   Optional: tick **Likes**, **Comments** and **Messages** too if you want to see who you actually interact with.
5. **Date range: All time** · **Format: JSON** (not HTML) → **Start export**

On a computer you can do the same at `accountscenter.instagram.com` → *Your information and permissions* → *Export your information*.

### 2. Download the .zip

Instagram sends you a notification and an email when it's ready, usually within minutes to a few hours.
Go back to **Export your information** and tap **Download**. You don't need to unzip it.

### 3. Drop it on the site

Open the site and drop the `.zip` onto the box, or tap **Choose .zip file**.
If your export came as several zips, select all of them at once. An unzipped folder works too.

The site also has an illustrated step-by-step guide, plus a **"Try it with sample data"** button so you can look around before your export arrives.

### What you get

| Tab | What's there |
|---|---|
| **Overview** | Followers, following, mutuals, fans, ratio, and follows gained per month |
| **Browse** | Every group (doesn't follow back, fans, mutuals, pending requests, close friends…), with filters, sorting, *Copy usernames* and *Download CSV* |
| **Candidates** | Everyone you follow, scored 0–100 by how safe they are to unfollow, with the reasons |
| **Cleaning** | A checklist: open a profile, unfollow it in the app, tick it here. Your progress is remembered |
| **Compare** | Compare with an older export or a saved snapshot to see who unfollowed you |

---

## Privacy: how you can check it yourself

The claims above are built to be verifiable, not just promised.

1. **Go offline.** Load the page, switch on airplane mode or turn off Wi-Fi, then drop your file. It still works, because nothing needs the network.
2. **Watch the network.** Open DevTools → **Network** and load your file. No requests go out.
3. **The browser blocks it anyway.** Every page carries a Content-Security-Policy with `connect-src 'none'`. That tells your browser to refuse any `fetch`, XHR, WebSocket or beacon from the page, so even a bug or a compromised dependency couldn't send your data anywhere. `img-src 'self' data:` and `form-action 'none'` close the other common ways data leaks out. You can see the policy in the page source (`<meta http-equiv="content-security-policy">`) and in the response headers (`vercel.json`).
4. **Read the code.** It's short:

| File | What it does |
|---|---|
| [`src/lib/zip.ts`](src/lib/zip.ts) | A ~150-line zip reader using the browser's built-in `DecompressionStream`. It reads the zip's table of contents and decompresses only the small `.json`/`.html` files. Photos and videos in the export are never read |
| [`src/lib/source.ts`](src/lib/source.ts) | Turns dropped files and folders into a list of readable paths |
| [`src/lib/insta.ts`](src/lib/insta.ts) | All the analysis: parsing, groups, filters, scoring, comparing. Pure functions |
| [`src/lib/store.ts`](src/lib/store.ts) | The **only** persistence: `localStorage` in your browser |
| [`src/components/app/`](src/components/app) | The React interface |
| [`astro.config.mjs`](astro.config.mjs), [`vercel.json`](vercel.json) | The Content-Security-Policy and security headers |

### What is stored, and where

Your export itself is **never** stored. Close or reload the tab and it's gone.

Two things are saved, and only if you use those features. Both live in your browser's `localStorage`, on your device:

- **Marks**: "unfollowed" / "keep" ticks, follower counts you type in yourself, and notes to self (key `insta-followers:notes:v1`).
- **Snapshots**: lists of usernames and follow dates, saved when you press *Save snapshot* (key `insta-followers:snapshots:v1`).

You can download both as files, and wipe both with **Forget everything** at the bottom of the page.

### What it never does

- Ask for your Instagram login
- Contact Instagram or look up any account, so there's nothing that could get your account flagged
- Follow or unfollow anyone. That's always your own click in the app

**Dependencies at runtime:** React and Astro's small island loader. No other runtime packages.

---

## Development

Requires Node 22.18+ (developed on Node 24).

```bash
npm install
npm run dev       # http://localhost:4321
npm test          # parser / filter / zip tests (node --test)
npm run build     # static site in dist/
npm run preview   # serve dist/ locally
```

Astro builds a fully static site (`output: 'static'`). There are no API routes and no server code.
The analyzer is a single React island loaded with `client:only`, so all of its code downloads when the page loads, which is why it keeps working offline afterwards.

### Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel, click **Add New → Project** and import the repo. The Astro preset is detected automatically (build `npm run build`, output `dist`).
3. Deploy. `vercel.json` adds the security headers.

Or from the terminal: `npx vercel` and then `npx vercel --prod`.

Don't turn on Vercel Web Analytics or Speed Insights. They would contradict the "no tracking" promise, and the `connect-src 'none'` policy blocks them anyway.

### Supported inputs

- The official export, JSON format, as a `.zip` (one or several parts, ZIP64 included) or as an unzipped folder
- The official export in HTML format, unzipped: usernames only, no dates
- `followers.html` / `following.html` saved from instagram.com's followers dialogs: usernames only
- Marks files (`.insta-notes.json`) and snapshot files from the earlier Python CLI version of this tool, imported from the Cleaning and Compare tabs

### Notes and limits

- Instagram only exports *your* actions, so interactions are one-way: your likes, comments, story likes and DMs towards others.
- DMs are counted from 1:1 threads only. Group chats are skipped.
- The export has no follower counts for other accounts. Any count shown is one you typed in.
