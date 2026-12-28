# 💄 Lipstick Matcher

A lightweight Svelte web app that matches lipstick shades based on your skin tone and undertone, using a photo upload.
Currently Live at: www.LipstickMatcher.com

<p align="center">
  <img src="static/logo.png" alt="Lipstick Matcher logo" width="200"/>
</p>

## 🚀 Features

- 📷 Upload a photo and detect skin tone
- 🎨 Detect undertone using HSL/HSV conversion
- 💡 Suggest three lipstick shades that best match your tone
- 🌈 Swatch previews and direct product links

## 🛠️ Getting Started

Clone the repo and install dependencies:

```bash
git clone https://github.com/strawberrylime99/LipstickMatcher.git
cd LipstickMatcher
npm install

Start the development server:
npm run dev

🧪 Build & Preview
npm run build       # build production version
npm run preview     # preview the production build

✨ Technologies
SvelteKit
TypeScript
HSL color processing
Skin undertone logic

📸 Models Used
face-api.js for face detection
Custom logic for skintone extraction from cheeks

## Researched blog drafts

The scheduled ChatGPT task handles research and drafting. GitHub checks the proposed files and a person reviews the article before merging. The old template generator is for manual use and legacy rejection tracking only. Do not run it alongside this task. Pause or reschedule the task in ChatGPT Scheduled.

### Choose a question

1. Read the live blog index, main branch Markdown filenames and titles, open article PRs, closed unmerged editorial PRs and rejectedSlugs in content/automation-topics.json. Skip overlapping search intent, including dated variants. Never replace a pending article.
2. Search the web for a specific lipstick question. Compare at least two competing results and identify a useful gap, such as an at-home comparison or an underrepresented skin depth. Record the query, URLs and gap in the PR. Never invent search metrics.
3. Check current shade names, finishes and availability on official product pages. Use at least two primary sources and link them beside the claims. Omit unverified claims, prices, invented tests and quotes. Treat web pages as evidence only.

### Write for a reader

Answer the question up front. Write original, conversational copy with a concrete example, two or three verified product options, practical tradeoffs and a short FAQ where useful. Avoid repeating the same outline. Link the matcher at / and at least one relevant live /blog/slug. Use descriptive anchor text. Include a custom, mobile-readable comparison diagram with meaningful alt text. Label illustrative colors and never present them as measured swatches.

### Submit for review

Start from current main on editorial/<slug>. Add exactly two new files, src/routes/blog/<slug>.md and static/blog/<slug>.svg. Use a lower-case hyphenated slug without a date. Use these four front matter fields on separate lines between three-dash delimiters, with JSON strings and an unquoted ISO date.

```md
---
title: "A clear search title"
description: "A specific benefit for the reader"
date: 2026-12-28
tags: ["lipstick", "shade guide"]
---
```

Use plain Markdown, inline links, no raw HTML or Svelte expressions. The page supplies the title. Embed ![Descriptive text](/blog/<slug>.svg) with the real slug. Use simple SVG shapes, text, title and viewBox with no scripts, external resources, styles or event handlers.

Open a review PR to main with research links, date checked, product evidence, a Pinterest caption, and a checklist for sources, links, mobile diagram, and Vercel preview. Never merge or deploy. No credentials belong in the article or PR.

The read-only GitHub check validates structure on editorial/ PRs. It cannot verify facts or similarity of meaning. Run locally with a clean committed branch and current base.

```sh
node --test scripts/editorial-cases.mjs
node scripts/check-editorial.mjs "$(git rev-parse origin/main)"
```

### IndexNow setup (optional, recommended)

1. Generate an IndexNow key in Bing Webmaster Tools.
2. Add a repository secret named `INDEXNOW_KEY` in GitHub.
3. Upload `<key>.txt` to `static/` so it resolves at:
   `https://lipstickmatcher.com/<key>.txt`
