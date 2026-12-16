/**
 * Client-side image attachment handling for the composer: validation,
 * canvas-based compression, and byte-size formatting. Keeping the compressed
 * payload small is a direct cost lever (both request bandwidth and the
 * vision model's per-image token cost), so every image is downscaled and
 * re-encoded before it ever reaches useAgent/send().
 */

/** Hard per-message cap, regardless of tier  -  must match MAX_IMAGES_PER_MESSAGE in api/chat.ts. */
export const MAX_IMAGES_PER_MESSAGE = 3;

/** Guard against hanging the main thread on a huge decode  -  well above any real photo. */
const MAX_SOURCE_FILE_BYTES = 25 * 1024 * 1024;

/** Longest side after downscale  -  enough detail for the model to read text/diagrams, small enough to keep cost low. */
const MAX_DIMENSION = 1024;

/** Soft output-size ceiling the quality loop iterates toward. */
const TARGET_BYTES = 300 * 1024;

const INITIAL_QUALITY = 0.75;
const QUALITY_STEP = 0.15;
const MIN_QUALITY = 0.35;
const MAX_COMPRESSION_ATTEMPTS = 4;

export interface PendingImage {
  id: string;
  name: string;
  mimeType: string;
  /** Bytes of the compressed data actually held in `dataUrl` (base64 decoded size). */
  size: number;
  /** Compressed image as a data URL  -  cached client-side only, see agentImageCache.ts. */
  dataUrl: string;
  /** Set for a page rasterized from a scanned PDF upload  -  see ImageAttachmentMeta.sourceFileName/Id in types/agent.ts. */
  sourceFileName?: string;
  sourceFileId?: string;
  /** The original PDF page number when this image came from a scanned PDF. */
  sourcePageNumber?: number;
}

export class ImageAttachmentError extends Error {
  code: "invalid_type" | "too_large" | "decode_failed";
  constructor(code: ImageAttachmentError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

/** Approximate decoded byte length of a base64 data URL, without allocating a Blob. */
export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIndex = dataUrl.indexOf(",");
  const base64Length = dataUrl.length - (commaIndex + 1);
  return Math.floor((base64Length * 3) / 4);
}

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image failed to decode."));
    img.src = objectUrl;
  });
}

/**
 * Re-encodes an already-sized canvas to JPEG, iterating quality down until
 * the result is under `TARGET_BYTES` (or the quality floor is hit). Shared by
 * both `compressImageFile` (source: an uploaded photo) and the PDF page
 * rasterizer in `extractPdf.ts` (source: a rendered PDF page)  -  same cost
 * lever, same target footprint, regardless of where the pixels came from.
 */
export function compressCanvasToJpeg(canvas: HTMLCanvasElement): {
  dataUrl: string;
  size: number;
} {
  let quality = INITIAL_QUALITY;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  for (
    let attempt = 1;
    attempt < MAX_COMPRESSION_ATTEMPTS && estimateDataUrlBytes(dataUrl) > TARGET_BYTES;
    attempt++
  ) {
    quality = Math.max(MIN_QUALITY, quality - QUALITY_STEP);
    dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (quality <= MIN_QUALITY) break;
  }
  return { dataUrl, size: estimateDataUrlBytes(dataUrl) };
}

/**
 * Draws `source` onto a new canvas downscaled so its longest side is at most
 * `MAX_DIMENSION`, flattening any transparency onto white first (photos/
 * screenshots rarely rely on alpha, and our JPEG output has none anyway).
 * Shared sizing step between an uploaded image and a rasterized PDF page.
 */
export function drawDownscaled(
  source: CanvasImageSource,
  naturalWidth: number,
  naturalHeight: number,
): HTMLCanvasElement {
  const scale = Math.min(1, MAX_DIMENSION / Math.max(naturalWidth, naturalHeight));
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageAttachmentError("decode_failed", "Canvas unavailable.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

/**
 * Downscales + re-encodes an image file to JPEG, iterating quality down until
 * the result is under `TARGET_BYTES` (or the quality floor is hit). Always
 * re-encodes (even small/already-small images) so EXIF/GPS metadata never
 * leaves the browser and every attachment has a predictable, small footprint.
 */
export async function compressImageFile(file: File): Promise<PendingImage> {
  if (!file.type.startsWith("image/")) {
    throw new ImageAttachmentError("invalid_type", "Not an image file.");
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new ImageAttachmentError("too_large", "Image file is too large.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl).catch(() => {
      throw new ImageAttachmentError("decode_failed", "Could not decode image.");
    });

    const canvas = drawDownscaled(img, img.naturalWidth, img.naturalHeight);
    const { dataUrl, size } = compressCanvasToJpeg(canvas);

    return {
      id: crypto.randomUUID(),
      name: file.name || "image.jpg",
      mimeType: "image/jpeg",
      size,
      dataUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
