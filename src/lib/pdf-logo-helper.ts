import jsPDF from "jspdf";

/**
 * Loads an image from a URL and returns it as a base64 data URL.
 * Returns null if loading fails.
 */
export async function loadImageAsBase64(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Adds a logo to the PDF at the specified position.
 * Returns the height consumed by the logo (0 if no logo).
 * Logo is placed at top-left, title centered beside it.
 */
export async function addLogoToHeader(
  doc: jsPDF,
  logoUrl: string | undefined | null,
  x: number,
  y: number,
  maxHeight: number = 15,
  maxWidth: number = 40
): Promise<number> {
  if (!logoUrl) return 0;

  try {
    const base64 = await loadImageAsBase64(logoUrl);
    if (!base64) return 0;

    // Create a temporary image to get dimensions
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject();
      img.src = base64;
    });

    // Calculate scaled dimensions maintaining aspect ratio
    const aspectRatio = img.width / img.height;
    let width = maxWidth;
    let height = width / aspectRatio;

    if (height > maxHeight) {
      height = maxHeight;
      width = height * aspectRatio;
    }

    const format = base64.includes("image/png") ? "PNG" : "JPEG";
    doc.addImage(base64, format, x, y, width, height);

    return height;
  } catch (e) {
    console.error("Failed to add logo to PDF:", e);
    return 0;
  }
}
