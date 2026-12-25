![TankCraft — build your aquarium in 3D](docs/banner.png)

# TankCraft

**Build your own 3D fish tank in the browser.** Pick a tank, lay out wood, rocks and plants, add fish, and watch the price update as you design. Print a quote for your customer, or send the scene to your own AI image model for a photo-real preview.

TankCraft is a browser app for aquascapers and aquarium shops. It is made for planning real planted tanks with real prices, not just for looking at a pretty picture.

## Live demo

There is no public hosted demo yet. To run it on your computer you need [Node.js](https://nodejs.org/) 20 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The app starts with a finished demo tank called “Riverbend Lounge” so you can see what it can do. Press **New tank** to start from empty glass.

To run the production build:

```bash
npm run build
npm run start:prod
```

This serves the app on [http://localhost:4173](http://localhost:4173). Set `PORT` to use a different port. The AI preview also works here, because the production server includes the same local AI proxy as the dev server.

> A plain static host can serve the tank builder, but it cannot run the local AI proxy. The AI preview and model detection need `npm run dev` or `npm run start:prod`.

## Features

- **Custom tanks.** Start from a preset (30 cm Nano to 120 cm Statement), or make any size from 20 to 200 cm long, 20 to 80 cm deep and 20 to 90 cm tall. Pick the glass, cabinet or stand, light, background and substrate — or remove the substrate for bare glass.
- **Hardscape, plants and decor.** Driftwood, branches, rocks, mountain sets, stone piles, stem plants, carpet plants, moss, ferns, floating plants, caves, vases and other ornaments. Click a card or drag it onto the tank. Move items on the tank floor, rotate them, scale them, duplicate them, and undo or redo your work.
- **Fish and clean-up crew.** Add schools of tetras, guppies, gouramis, angelfish, shrimp, snails and otocinclus. They swim in the 3D scene and go straight onto the price list.
- **Live cost and quote.** Every choice updates the cost breakdown. When the design is ready you can make a customer quote with the customer name, notes and a 3D snapshot, then print it or save it as a PDF.
- **Photo import.** Add your own photo of a piece of wood, a rock or an ornament. The app crops it, removes the background, saves it as a cutout and lets you place it in the tank like a normal piece. You can add a photo by file picker or by drag and drop.
- **Your own AI image model.** Connect OpenAI, OpenRouter or any OpenAI-compatible endpoint in **Settings → AI**. Paste your key, press **Detect models**, pick a model and press **Make it real** to turn a snapshot of your scene into a photo-real preview.
- **Projects and sharing.** Save several designs, reopen them later and make a share link that carries the design in the URL.
- **Phone and desktop.** The same app works as a three-panel studio on a desktop and as a tabbed builder on a phone.

## Screenshots

All screenshots below are real captures of the app.

### Desktop

| Full decorated tank | Empty builder |
| --- | --- |
| ![The Riverbend Lounge demo tank with plants, driftwood, rocks and fish](docs/screenshots/desktop-full-tank.png) | ![A new empty tank in the Tank builder](docs/screenshots/desktop-empty-builder.png) |

| Plant library | Hardscape library |
| --- | --- |
| ![Plant picker with stem plants, carpets, moss and ferns](docs/screenshots/desktop-plant-picker.png) | ![Hardscape picker with driftwood, branches and rocks](docs/screenshots/desktop-hardscape-picker.png) |

| Customer quote | AI preview settings |
| --- | --- |
| ![Customer quote with the 3D scene snapshot and itemised prices](docs/screenshots/desktop-quote.png) | ![AI settings with the provider preset, base URL, API key and model fields](docs/screenshots/desktop-ai-settings.png) |

### Phone

| Full tank | Plant library | Cost breakdown | Quote | AI settings |
| --- | --- | --- | --- | --- |
| ![Phone view of the Riverbend Lounge tank](docs/screenshots/mobile-full-tank.png) | ![Phone view of the plant library](docs/screenshots/mobile-plant-picker.png) | ![Phone view of the live cost breakdown](docs/screenshots/mobile-cost.png) | ![Phone view of the customer quote](docs/screenshots/mobile-quote.png) | ![Phone view of the AI settings](docs/screenshots/mobile-ai-settings.png) |

## How costs and the quote work

All prices live in the editable price list, which starts from the defaults in [`src/data/catalog.ts`](src/data/catalog.ts). The default currency is Singapore dollars (`S$`). Every number is demo data and can be changed in **Settings & price list** under Studio, Tank & fees, Substrate and Library.

The estimate is built from these rules:

| Part | How it is priced |
| --- | --- |
| Tank | Base price plus a price per litre of water (length × depth × height) |
| Glass, light, background | Fixed add-on price per option, or included |
| Cabinet or stand | Price per cm of tank length |
| Substrate | Price per m² of tank footprint, based on a 4 cm bed |
| Hardscape, plants, decor | Price per placed item |
| Fish and clean-up crew | Price per creature × quantity |
| Delivery and labour | Optional flat fees; each can be switched on or off in the breakdown |

The right-hand cost panel groups the lines and shows the estimated total. The quote uses the same numbers and adds a reference number, the date, the customer name, your notes and a snapshot of the current 3D scene. Use **Print / Save as PDF** to give the customer a clean sheet. The quote is an estimate only.

Prices, saved projects and designs stay in this browser's local storage. A share link sends the design, not your prices: the person who opens it sees their own price list.

## Your own photos

Built-in pieces are generated in code with three.js, so the repo ships no external 3D model files.

When you import a photo:

- Send a JPG, PNG or WebP file up to 15 MB, with **Add photo asset**, **Take photo** on a phone, or drag and drop it onto the drop zone.
- The import dialog lets you crop the photo, pick the subject and remove the background. You can reset and adjust it before you save.
- The cutout is stored in this browser as a compressed WebP (max 1024 px), together with its name and dimensions. It never leaves your device.
- Saved cutouts appear in the library under **Your photo assets** for hardscape, plants and decor. You can drag them into the tank, move, rotate, scale and duplicate them, set a price, rename them or delete them in **Settings → Library**.

A tank can hold up to 80 placed items. Each kind of fish or crew can go up to 30.

## Your own AI endpoint

TankCraft has no AI service of its own and ships without an API key. The AI preview is optional; everything else works without it.

Open **Settings → AI** (or the **AI** button in the header) and set up a provider:

| Preset | Base URL | Model |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-image-1` |
| OpenRouter | `https://openrouter.ai/api/v1` | `google/gemini-2.5-flash-image` |
| Custom | Any OpenAI-compatible base URL | Any image model from that provider |

1. Pick a preset, or type your own base URL and model.
2. Paste your API key. It is stored only in this browser.
3. Press **Detect models** to list the models your key can use. Models that can output images are marked.
4. Choose how the snapshot is sent: **Auto** is the recommended choice. **Edits** sends a picture of your scene; **Generations** builds the image from a text brief of the scene.
5. Close Settings and press **Make it real** in the header or in the cost panel.

Notes:

- Requests go through the local route `/api/ai/proxy` in the dev server and the production server. The browser sends the request to that local route, and the local route forwards it to your provider with your key in the `Authorization` header. This keeps your key out of page URLs and avoids browser cross-origin blocks. The key is never logged and is not written to any project file.
- If the provider rejects the key, returns a bad model name, or says it has no image models, the app shows the HTTP status and the provider's own message. Pick a provider that offers image models if you see a message like that.
- Nebius Token Factory no longer offers hosted image generation models, so the preset for it has been removed. Use OpenAI, OpenRouter or another provider with image models.
- With no key set, **Make it real** shows a mock placeholder. It is not an AI image.
- Image generation is a paid call on most providers. Check your provider's pricing before you use it.

## Tech stack

- [React 19](https://react.dev/) and TypeScript
- [Vite 6](https://vite.dev/) for the dev server and build
- [three.js](https://threejs.org/) with [React Three Fiber](https://docs.pmnd.rs/react-three-fiber) and [Drei](https://github.com/pmndrs/drei) for the 3D scene
- [Zustand](https://zustand.docs.pmnd.rs/) for state
- [lucide-react](https://lucide.dev/) for icons
- [Vitest](https://vitest.dev/) for tests

The 3D tank, plants, wood, rocks, fish and decor are built from code in `src/components/scene/`. The local AI proxy is in `server/aiProxy.mjs`, shared by the Vite dev and preview servers and by the production server in `server/start.mjs`.

```
src/        app source, 3D scene, stores, pricing, AI client and tests
server/     local AI proxy and production server
docs/       banner and README screenshots
```

### Run the checks

```bash
npm test          # unit tests, pricing and design store tests, local AI proxy tests
npm run typecheck
npm run build
```

The AI tests use a local fake provider that returns a real PNG image, so they do not call the internet or need an API key.

## Licence

MIT. See [LICENSE](LICENSE).
