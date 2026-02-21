# Chrome Image Gate

**Browse without the bandwidth.** Images are replaced with lightweight placeholders — click any one to load just that image. Perfect for airplane wifi, tethering, or any slow connection where every kilobyte counts.

## What it does

When you visit any webpage, Image Gate swaps every image with a gray placeholder that preserves the page layout. Nothing downloads until you decide it should. Click a placeholder and that single image loads — everything else stays blocked.

Click the toolbar icon to toggle it off when you're back on real wifi.

## Install

This is a free, open-source Chrome extension. It's not on the Chrome Web Store (yet), so you install it directly:

1. **Download this repo** — click the green **Code** button above, then **Download ZIP**. Unzip it somewhere you'll keep it.
   *(Or if you use git: `git clone https://github.com/chadthornton/chrome-image-gate.git`)*

2. **Open Chrome's extension page** — type `chrome://extensions` in your address bar and hit Enter.

3. **Turn on Developer Mode** — flip the toggle in the top-right corner.

4. **Load the extension** — click **Load unpacked** and select the `click-to-load-extension` folder inside the repo you downloaded.

5. **Pin it** *(optional)* — click the puzzle piece icon in Chrome's toolbar and pin "Click to Load Images" so the icon is always visible.

That's it. Every page you visit will now hold images at the gate until you let them through.

## How to use

- **Images are blocked automatically.** You'll see gray placeholders where images would be. The page layout stays intact.
- **Click any placeholder to load that image.** Just that one loads — the rest stay blocked.
- **Click the toolbar icon to turn it off.** The icon shows "OFF" on the badge. Click again to re-enable. You'll need to refresh the page for blocking to take effect again.

## FAQ

### Does this work on all websites?

Most websites, yes. Some modern web apps (like Pinterest) use non-standard ways to load images that the extension can't intercept. On those sites, some or all images may still load. Standard websites, news sites, Wikipedia, Reddit, etc. all work well.

### Will this break page layouts?

It tries hard not to. The extension preserves image dimensions so the page doesn't jump around. Some sites may look a little different with placeholders, but text, links, and navigation should all work normally.

### Does this work on my phone?

No. Chrome extensions only work on desktop Chrome (Windows, Mac, Linux). There's no way to install extensions on Chrome for Android or iOS.

### Why not just use Chrome's built-in "don't load images" setting?

Chrome has a setting to block images (`chrome://settings/content/images`), but it completely removes images from the page — no placeholders, no layout preservation, and no way to selectively load one image you actually want to see. Image Gate gives you the control to choose.

### How do I update it?

If you used `git clone`, run `git pull` in the repo folder. If you downloaded the ZIP, download it again and replace the old folder. Then go to `chrome://extensions` and click the refresh icon on the Image Gate card.

### Does this collect any data?

No. Zero. The extension runs entirely on your machine. It makes no network requests of its own, stores no browsing data, and has no analytics. The complete source code is right here.

### Will this be on the Chrome Web Store?

Maybe eventually. For now, installing from source is simple and means you can inspect every line of code yourself.

## How it works

The extension uses two layers. A network-level rule blocks all image downloads before they start — so bytes are never transferred. At the same time, a content script watches the page and replaces each image element with a placeholder that keeps the same dimensions. When you click a placeholder, the extension creates an exception for that specific image URL and lets it load normally. It's like a bouncer at the door — everyone's held back until you wave them through.

## License

MIT — do whatever you want with it.
