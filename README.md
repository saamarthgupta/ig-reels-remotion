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

- `src/reel/` is the animation. Timing and layout defaults are in `src/reel/config.ts`.
- `src/app/` is the page: photo handling, preview and export.
- `public/samples/` holds the placeholder images shown before a visitor adds photos.

## Browser support

Exporting needs WebCodecs with H.264: a recent Chrome, Edge, Firefox or Safari 26+. Other browsers can still preview the reel.

## License

Built with [Remotion](https://www.remotion.dev). It is free for individuals and teams of up to three people. If you need a company license, add a repository variable named `REMOTION_LICENSE_KEY`. Remotion receives a usage event for each exported video. See the [Remotion license](https://www.remotion.dev/docs/license).

Asset credits are in `public/licenses/credits.txt`.
