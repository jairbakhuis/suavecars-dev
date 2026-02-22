import jsPDF from "jspdf";

/**
 * Loads an image from a URL and returns it as a base64 data URL.
 * Uses Image element + canvas to avoid CORS fetch issues with public storage URLs.
 * Returns null if loading fails.
 */
export async function loadImageAsBase64(url: string): Promise<string | null> {
  try {
    // First try using Image element + canvas (avoids CORS issues with public buckets)
    return await new Promise<string | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext("2d");
          if (!ctx) { resolve(null); return; }
          ctx.drawImage(img, 0, 0);
          const dataUrl = canvas.toDataURL("image/png");
          resolve(dataUrl);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => {
        // Fallback to fetch
        fetch(url)
          .then((res) => {
            if (!res.ok) { resolve(null); return; }
            return res.blob();
          })
          .then((blob) => {
            if (!blob) { resolve(null); return; }
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
          })
          .catch(() => resolve(null));
      };
      img.src = url;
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

    doc.addImage(base64, "PNG", x, y, width, height);

    return height;
  } catch (e) {
    console.error("Failed to add logo to PDF:", e);
    return 0;
  }
}
