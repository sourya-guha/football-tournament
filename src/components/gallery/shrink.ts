export interface ShrunkPicture {
  small: Blob;
  large: Blob;
  /** Of the large copy. */
  width: number;
  height: number;
}

/** `bytes` is the most one copy may weigh. SPEC.md aims for about 40 KB and 250 KB. */
const SMALL = { width: 480, height: 960, quality: 0.72, bytes: 60_000 };
const LARGE = { width: 1600, height: 1600, quality: 0.8, bytes: 330_000 };

type Source = HTMLCanvasElement | ImageBitmap;

function draw(source: Source, scale: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ffffff"; // JPEG has no see-through parts; they would turn black
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read that picture"))), "image/jpeg", quality));

/** Lowers the quality first, then the size, until the copy is light enough. */
async function fit(source: Source, { width, height, quality, bytes }: typeof SMALL) {
  let scale = Math.min(1, width / source.width, height / source.height);
  for (;;) {
    const canvas = draw(source, scale);
    for (let q = quality; q > 0.45; q -= 0.12) {
      const blob = await toJpeg(canvas, q);
      if (blob.size <= bytes) return { blob, canvas };
    }
    scale *= 0.8;
  }
}

/**
 * Two small JPEGs from one phone photo, turned the right way up. Redrawing also removes hidden data such as
 * where it was taken. Fails if the browser can't open the file as a picture.
 */
export async function shrinkPicture(file: Blob): Promise<ShrunkPicture> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const large = await fit(image, LARGE);
    const small = await fit(large.canvas, SMALL);
    return { small: small.blob, large: large.blob, width: large.canvas.width, height: large.canvas.height };
  } finally {
    image.close();
  }
}
