import exifr from "exifr";
import { assetUrl } from "../reel/fonts";
import { loadImage, releaseImage } from "../reel/images";

export const MIN_PHOTOS = 3;
export const MAX_PHOTOS = 24;
export const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const MAX_SIDE = 1100;
const PREVIEW_SIDE = 480;
const MONTH_PATTERN =
  /(^|[^a-z])(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)(?![a-z])/i;
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

export type Photo = {
  id: string;
  name: string;
  src: string;
  previewSrc?: string;
  /** The undecoded original, kept so high-resolution exports stay sharp. */
  original?: Blob;
  /** Caption typed by the user; null keeps the automatic one. */
  label: string | null;
  taken: number | null;
  month: number | null;
};

function monthFromName(name: string): number | null {
  const match = MONTH_PATTERN.exec(name.replace(/\.[^.]+$/, ""));
  return match ? MONTHS.indexOf(match[2].slice(0, 3).toLowerCase()) : null;
}

async function readTakenDate(file: File): Promise<Date | null> {
  try {
    const tags = await exifr.parse(file, ["DateTimeOriginal", "CreateDate"]);
    const taken = tags?.DateTimeOriginal ?? tags?.CreateDate;
    return taken instanceof Date && !Number.isNaN(taken.getTime()) ? taken : null;
  } catch {
    return null;
  }
}

const HEIC_BRANDS = /^(heic|heix|hevc|hevx|heim|heis|hevm|hevs|mif1|msf1)$/;

type Drawable = { source: CanvasImageSource; width: number; height: number; release: () => void };

export async function decodeImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await loadImage(url);
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function fromImage(image: HTMLImageElement): Drawable {
  const url = image.src;
  return {
    source: image,
    width: image.naturalWidth,
    height: image.naturalHeight,
    release: () => {
      releaseImage(image);
      URL.revokeObjectURL(url);
    },
  };
}

function fromBitmap(bitmap: ImageBitmap): Drawable {
  return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
}

async function openWithBrowser(file: Blob): Promise<Drawable> {
  try {
    return fromImage(await decodeImage(file));
  } catch (error) {
    // A second decoding path sometimes succeeds where the first one fails.
    try {
      return fromBitmap(await createImageBitmap(file));
    } catch {
      throw error;
    }
  }
}

/** Looks at the file's contents, because HEIC photos are sometimes named .jpg. */
async function looksLikeHeic(file: File): Promise<boolean> {
  if (/\.hei[cf]$/i.test(file.name) || /hei[cf]/i.test(file.type)) return true;
  try {
    const header = new TextDecoder("latin1").decode(await file.slice(0, 12).arrayBuffer());
    return header.slice(4, 8) === "ftyp" && HEIC_BRANDS.test(header.slice(8, 12));
  } catch {
    return false;
  }
}

async function open(file: File): Promise<{ image: Drawable; original: Blob }> {
  try {
    return { image: await openWithBrowser(file), original: file };
  } catch (error) {
    // Most browsers cannot open iPhone HEIC files, so load a converter only when needed.
    if (!(await looksLikeHeic(file))) throw error;
    const { heicTo } = await import("heic-to");
    const original = await heicTo({ blob: file, type: "image/jpeg", quality: 0.92 });
    return { image: await openWithBrowser(original), original };
  }
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The browser ran out of image memory"))), "image/jpeg", 0.88),
  );
}

function drawScaled(image: Drawable, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The browser ran out of image memory");
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image.source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Safari holds on to canvas memory until the canvas is emptied. */
function freeCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

/** Shrinks large phone photos so previewing and exporting stay fast. */
async function shrink(image: Drawable): Promise<{ src: string; previewSrc: string }> {
  let full: HTMLCanvasElement;
  try {
    full = drawScaled(image, MAX_SIDE);
  } finally {
    image.release();
  }
  let small: HTMLCanvasElement | null = null;
  try {
    small = drawScaled({ source: full, width: full.width, height: full.height, release: () => undefined }, PREVIEW_SIDE);
    const fullBlob = await toJpeg(full);
    const smallBlob = await toJpeg(small);
    return { src: URL.createObjectURL(fullBlob), previewSrc: URL.createObjectURL(smallBlob) };
  } finally {
    freeCanvas(full);
    if (small) freeCanvas(small);
  }
}

async function prepare(file: File) {
  const { image, original } = await open(file);
  const hasMoreDetail = Math.max(image.width, image.height) > MAX_SIDE;
  const copies = await shrink(image);
  return { ...copies, original: hasMoreDetail ? original : undefined };
}

async function prepareWithRetry(file: File) {
  try {
    return await prepare(file);
  } catch {
    // Phones sometimes refuse an image briefly while they free memory.
    await new Promise((resolve) => setTimeout(resolve, 300));
    return prepare(file);
  }
}

export function releasePhoto(photo: Photo): void {
  URL.revokeObjectURL(photo.src);
  if (photo.previewSrc) URL.revokeObjectURL(photo.previewSrc);
}

export async function loadPhoto(file: File): Promise<Photo> {
  const taken = await readTakenDate(file);
  const { src, previewSrc, original } = await prepareWithRetry(file);
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name: file.name,
    src,
    previewSrc,
    original,
    label: null,
    taken: taken?.getTime() ?? null,
    month: monthFromName(file.name) ?? taken?.getMonth() ?? null,
  };
}

export function sortPhotos(photos: Photo[]): Photo[] {
  const byName = (a: Photo, b: Photo) => collator.compare(a.name, b.name);
  const sorted = [...photos];
  if (photos.every((photo) => monthFromName(photo.name) !== null)) {
    return sorted.sort((a, b) => a.month! - b.month! || byName(a, b));
  }
  if (photos.every((photo) => photo.taken !== null)) {
    return sorted.sort((a, b) => a.taken! - b.taken! || byName(a, b));
  }
  return sorted.sort(byName);
}

/** The month each photo would ideally get: its own, or a guess from its place in the list. */
function getPreferredMonths(photos: Photo[]): number[] {
  const count = photos.length;
  return photos.map((photo, i) => {
    if (photo.month !== null) return photo.month;
    let before = i - 1;
    while (before >= 0 && photos[before].month === null) before--;
    let after = i + 1;
    while (after < count && photos[after].month === null) after++;
    const hasBefore = before >= 0;
    const hasAfter = after < count;
    if (!hasBefore && !hasAfter) return (i * 12) / count;
    const start = hasBefore ? photos[before].month! : -1;
    const end = hasAfter ? photos[after].month! : 12;
    return Math.min(11, Math.max(0, start + ((end - start) * (i - before)) / (after - before)));
  });
}

/**
 * Picks months in calendar order as close as possible to the preferred ones.
 * Up to 12 photos each get a different month; more than 12 cover every month.
 */
function fitMonths(preferred: number[]): number[] {
  const count = preferred.length;
  const coverAll = count > 12;
  const cost: number[][] = [];
  const from: number[][] = [];
  for (let i = 0; i < count; i++) {
    cost.push([]);
    from.push([]);
    for (let month = 0; month < 12; month++) {
      let best = Infinity;
      let previous = -1;
      if (i === 0) {
        if (!coverAll || month === 0) best = 0;
      } else {
        const lowest = coverAll ? Math.max(0, month - 1) : 0;
        const highest = coverAll ? month : month - 1;
        for (let earlier = highest; earlier >= lowest; earlier--) {
          if (cost[i - 1][earlier] < best) {
            best = cost[i - 1][earlier];
            previous = earlier;
          }
        }
      }
      cost[i].push(best + Math.abs(month - preferred[i]));
      from[i].push(previous);
    }
  }
  let month = 11;
  if (!coverAll) {
    for (let candidate = 11; candidate >= 0; candidate--) {
      if (cost[count - 1][candidate] < cost[count - 1][month]) month = candidate;
    }
  }
  const months: number[] = [];
  for (let i = count - 1; i >= 0; i--) {
    months[i] = month;
    month = from[i][month];
  }
  return months;
}

const assignedMonths = new WeakMap<Photo[], number[]>();

function assignMonths(photos: Photo[]): number[] {
  const cached = assignedMonths.get(photos);
  if (cached) return cached;
  const preferred = getPreferredMonths(photos);
  // Work in calendar order so moving a dated photo keeps its month.
  const order = photos.map((_, i) => i).sort((a, b) => preferred[a] - preferred[b] || a - b);
  const fitted = fitMonths(order.map((i) => preferred[i]));
  const months: number[] = [];
  order.forEach((photoIndex, i) => (months[photoIndex] = fitted[i]));
  assignedMonths.set(photos, months);
  return months;
}

export function getLabel(photos: Photo[], index: number): string {
  const photo = photos[index];
  if (photo.label !== null) return photo.label;
  return MONTHS[assignMonths(photos)[index]];
}

export function getSamplePhotos(): Photo[] {
  return MONTHS.map((month, i) => ({
    id: `sample-${month}`,
    name: month,
    src: assetUrl(`samples/${String(i + 1).padStart(2, "0")}.jpg`),
    label: month,
    taken: null,
    month: i,
  }));
}
