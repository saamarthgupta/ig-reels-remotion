export const TITLE_FONT = "'Reenie Beanie', cursive";
export const LABEL_FONT = "'Grape Nuts', cursive";

/** Resolves a file in public/ so it also works under a GitHub Pages sub-path. */
export function assetUrl(path: string): string {
  return new URL(path, document.baseURI).href;
}

async function loadFont(family: string, path: string): Promise<void> {
  const face = new FontFace(family, `url(${assetUrl(path)})`);
  try {
    document.fonts.add(await face.load());
  } catch (error) {
    console.warn(`Could not load font ${family}`, error);
  }
}

export const fontsReady = Promise.all([
  loadFont("Reenie Beanie", "fonts/ReenieBeanie-Regular.ttf"),
  loadFont("Grape Nuts", "fonts/GrapeNuts-Regular.ttf"),
]);
