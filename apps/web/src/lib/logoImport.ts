/** What a logo file may be. The same rules are shown next to the button. */
export const LOGO_RULES = [
  "Square, at least 128 × 128 pixels",
  "PNG, JPEG or WebP, up to 5 MB",
  "A transparent background works best",
] as const;

export const LOGO_FILE_TYPES = "image/png,image/jpeg,image/webp";
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MIN_SIDE = 128;
const MAX_SIDE = 6_000;
const SAVED_SIDE = 256;
/** A detailed picture is smaller as WebP, where the browser can write it. */
const MAX_PNG_CHARACTERS = 150_000;

/** A reason the person can act on. */
export class LogoError extends Error {}

/** The file's first bytes say what it is. Its name and reported type can be anything. */
export function isSupportedPicture(bytes: Uint8Array): boolean {
  const text = String.fromCharCode(...bytes.subarray(0, 12));
  return (
    text.startsWith("\x89PNG\r\n\x1a\n") ||
    text.startsWith("\xff\xd8\xff") ||
    (text.startsWith("RIFF") && text.slice(8) === "WEBP")
  );
}

/**
 * Checks a file and redraws it as a small square. Only the pixels are kept: location data, hidden
 * content and animation are all left behind. SVG is refused because it can contain scripts.
 */
export async function importLogo(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new LogoError("That file is larger than 5 MB.");
  const start = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!isSupportedPicture(start)) throw new LogoError("Use a PNG, JPEG or WebP picture.");

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new LogoError("That picture is damaged and can't be opened.");
    });
    const { naturalWidth: width, naturalHeight: height } = image;
    if (width !== height)
      throw new LogoError(`The logo must be square. This one is ${width} × ${height}.`);
    if (width < MIN_SIDE) throw new LogoError(`That picture is too small: ${width} × ${height}.`);
    if (width > MAX_SIDE) throw new LogoError(`That picture is too big: ${width} × ${height}.`);

    const canvas = document.createElement("canvas");
    canvas.width = SAVED_SIDE;
    canvas.height = SAVED_SIDE;
    const context = canvas.getContext("2d");
    if (!context) throw new LogoError("This browser couldn't process the picture.");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, SAVED_SIDE, SAVED_SIDE);
    const png = canvas.toDataURL("image/png");
    return png.length > MAX_PNG_CHARACTERS ? canvas.toDataURL("image/webp", 0.92) : png;
  } finally {
    URL.revokeObjectURL(url);
  }
}
