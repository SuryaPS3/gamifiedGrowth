const MAX_INPUT_BYTES = 10 * 1024 * 1024;
const TARGET_DIMENSION = 192;
const MAX_DATA_URL_LENGTH = 150_000;

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read image file."));
      }
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Invalid or corrupted image file."));
    img.src = src;
  });
}

export async function processDesktopAvatarFile(file: File): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error("Please choose a PNG, JPEG, WebP, or GIF image.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("Please choose an image smaller than 10 MB.");
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const canvas = document.createElement("canvas");
  canvas.width = TARGET_DIMENSION;
  canvas.height = TARGET_DIMENSION;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize image processor.");
  }

  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

  ctx.drawImage(img, sx, sy, side, side, 0, 0, TARGET_DIMENSION, TARGET_DIMENSION);

  const formats = ["image/webp", "image/jpeg"];
  const qualities = [0.85, 0.72, 0.58];

  for (const mime of formats) {
    for (const quality of qualities) {
      const candidate = canvas.toDataURL(mime, quality);
      if (
        candidate.startsWith(`data:${mime};base64,`) &&
        candidate.length <= MAX_DATA_URL_LENGTH
      ) {
        return candidate;
      }
    }
  }

  throw new Error("Processed image is still too large. Please try another photo.");
}
