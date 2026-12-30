import exifr from "exifr";
import { assetUrl } from "../reel/fonts";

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

export async function decodeImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return image;
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

async function decode(file: File): Promise<{ image: HTMLImageElement; original: Blob }> {
  try {
    return { image: await decodeImage(file), original: file };
  } catch (error) {
    // Most browsers cannot open iPhone HEIC files, so load a converter only when needed.
    if (!/\.hei[cf]$/i.test(file.name) && !/hei[cf]/i.test(file.type)) throw error;
    const { heicTo } = await import("heic-to");
    const original = await heicTo({ blob: file, type: "image/jpeg", quality: 0.92 });
    return { image: await decodeImage(original), original };
  }
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Encoding failed"))), "image/jpeg", 0.88),
  );
}

/** Shrinks large phone photos so previewing and exporting stay fast. */
async function shrink(image: HTMLImageElement, maxSide: number): Promise<string> {
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await toJpeg(canvas);
  // Safari holds on to canvas memory until the canvas is emptied.
  canvas.width = 0;
  canvas.height = 0;
  return URL.createObjectURL(blob);
}

export function releasePhoto(photo: Photo): void {
  URL.revokeObjectURL(photo.src);
  if (photo.previewSrc) URL.revokeObjectURL(photo.previewSrc);
}

export async function loadPhoto(file: File): Promise<Photo> {
  const taken = await readTakenDate(file);
  const { image, original } = await decode(file);
  const hasMoreDetail = Math.max(image.naturalWidth, image.naturalHeight) > MAX_SIDE;
  let src: string;
  let previewSrc: string;
  try {
    src = await shrink(image, MAX_SIDE);
    previewSrc = await shrink(image, PREVIEW_SIDE);
  } finally {
    URL.revokeObjectURL(image.src);
  }
  return {
    id: crypto.randomUUID(),
    name: file.name,
    src,
    previewSrc,
    original: hasMoreDetail ? original : undefined,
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

export function getLabel(photos: Photo[], index: number): string {
  const photo = photos[index];
  if (photo.label !== null) return photo.label;
  if (photos.every((other) => other.month !== null)) return MONTHS[photo.month!];
  return photos.length === 12 ? MONTHS[index] : String(index + 1).padStart(2, "0");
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
