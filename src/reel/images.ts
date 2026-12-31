/**
 * Waits for the image to load without forcing a full-size decode up front.
 * `img.decode()` makes Safari unpack the whole photo at once, which can fail
 * or run out of memory with large phone photos.
 */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth > 0 && image.naturalHeight > 0) resolve(image);
      else reject(new Error("The image is empty"));
    };
    image.onerror = () => reject(new Error("The browser couldn't read this image"));
    image.src = src;
  });
}

/** Lets the browser drop the decoded pixels right away. */
export function releaseImage(image: HTMLImageElement): void {
  image.onload = null;
  image.onerror = null;
  image.removeAttribute("src");
}
