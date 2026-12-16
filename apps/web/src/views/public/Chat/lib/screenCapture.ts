/**
 * Client-side screenshot capture for the composer: prompts the browser's
 * native screen/window/tab picker, grabs a single frame, and re-encodes it
 * through the same downscale/compress pipeline as an uploaded photo so the
 * result is a drop-in PendingImage.
 */

import { compressCanvasToJpeg, drawDownscaled, type PendingImage } from "./imageAttachment";

export class ScreenCaptureError extends Error {
  code: "unsupported" | "cancelled" | "capture_failed";
  constructor(code: ScreenCaptureError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

/** getDisplayMedia is unavailable on iOS (all browsers there are WebKit)  -  feature-detect rather than sniff UA. */
export function isScreenCaptureSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;
}

export async function captureScreenshot(): Promise<PendingImage> {
  if (!isScreenCaptureSupported()) {
    throw new ScreenCaptureError("unsupported", "Screen capture isn't supported on this device.");
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
  } catch (err) {
    if (err instanceof DOMException && err.name === "NotAllowedError") {
      throw new ScreenCaptureError("cancelled", "Screen capture was cancelled.");
    }
    throw new ScreenCaptureError("capture_failed", "Couldn't start screen capture.");
  }

  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Video failed to load."));
    });
    await video.play();
    // One frame ahead of loadedmetadata so the video element has decoded pixel data to draw.
    await new Promise((resolve) => requestAnimationFrame(resolve));

    const canvas = drawDownscaled(video, video.videoWidth, video.videoHeight);
    const { dataUrl, size } = compressCanvasToJpeg(canvas);

    return {
      id: crypto.randomUUID(),
      name: "screenshot.jpg",
      mimeType: "image/jpeg",
      size,
      dataUrl,
    };
  } catch {
    throw new ScreenCaptureError("capture_failed", "Couldn't capture the screenshot.");
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}
