# Outfit Recap Reel Maker

A static website that turns photos into a 1080×1920 recap reel. Photos are processed and the video is rendered in the visitor's browser, so there is no server and photos are never uploaded.

## Run locally

```bash
npm install
npm run dev
```

`npm run build` writes the site to `dist/`.

## Deploy to GitHub Pages

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow in `.github/workflows/deploy.yml` builds and publishes the site.

## Where things live

- `src/reel/` holds the timing and motion of the animation. Defaults are in `src/reel/config.ts`. Its `.tsx` files are a fallback preview for browsers without WebGL 2.
- `src/render/` draws the animation with WebGL for both the preview and the export.
- `src/app/` is the page: photo handling, preview and export.
- `public/samples/` holds the placeholder images shown before a visitor adds photos.

## Browser support

Exporting needs WebGL 2 and WebCodecs with H.264: a recent Chrome, Edge, Firefox or Safari 16.4+. Other browsers can still preview the reel.

The preview is fixed at 360×640 and 24 fps on phones and 540×960 and 30 fps on computers. Change this in `src/app/Preview.tsx`.

Export quality is automatic by default: 1080p at 30 fps, dropping to 720p and then 24 fps on slower devices. Visitors can pick anything from 720p to 4K and 24 to 60 fps under **Video settings**. The options live in `src/app/exportSettings.ts`.

## License

The fallback preview is built with [Remotion](https://www.remotion.dev). It is free for individuals and teams of up to three people; larger teams need a company license. See the [Remotion license](https://www.remotion.dev/docs/license). Export uses [Mediabunny](https://mediabunny.dev) (MPL-2.0).

Asset credits are in `public/licenses/credits.txt`.
