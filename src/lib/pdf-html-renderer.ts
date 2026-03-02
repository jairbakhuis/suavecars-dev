import jsPDF from "jspdf";

interface RenderContext {
  pdf: jsPDF;
  y: number;
  margin: number;
  contentWidth: number;
  pageHeight?: number;
  signatureImageCache?: Map<string, string>;
}

/**
 * Strips HTML tags and returns plain text.
 */
function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
}

/**
 * Internal page break helper that works with the local y reference.
 */
function doPageBreak(pdf: jsPDF, y: number, needed: number, margin: number, pageHeight: number): number {
  if (y + needed > pageHeight - margin) {
    pdf.addPage();
    return margin;
  }
  return y;
}

/**
 * Renders HTML contract content to a jsPDF document.
 * Supports: <h1>, <h2>, <h3>, <p>, <strong>/<b>, <em>/<i>, <u>, <ul>, <ol>, <li>
 * Returns the new Y position after rendering.
 */
export async function renderHtmlToPdf(ctx: RenderContext, html: string): Promise<number> {
  const { pdf, margin, contentWidth } = ctx;
  const pageHeight = ctx.pageHeight || pdf.internal.pageSize.getHeight();
  let y = ctx.y;

  // If content has no HTML tags, fall back to plain text rendering
  if (!/<[a-z][\s\S]*>/i.test(html)) {
    return renderPlainText({ ...ctx, pageHeight }, html);
  }

  // Normalize: remove <ul>/<ol> wrappers but keep <li>
  let normalized = html
    .replace(/<\/?(ul|ol)[^>]*>/gi, "")
    .replace(/\n/g, "");

  // Split into blocks by closing tags
  const blocks: Array<{ tag: string; content: string }> = [];
  const blockSplitRegex = /<(h[1-3]|p|li)([^>]*)>([\s\S]*?)<\/\1>/gi;
  let match;

  while ((match = blockSplitRegex.exec(normalized)) !== null) {
    blocks.push({ tag: match[1].toLowerCase(), content: match[3] });
  }

  // If no blocks found, treat as plain text
  if (blocks.length === 0) {
    return renderPlainText({ ...ctx, pageHeight }, html);
  }

  let listCounter = 0;
  const isOrderedList = /<ol[\s>]/i.test(html);

  for (const block of blocks) {
    const plainText = stripHtml(block.content).trim();
    if (!plainText && block.tag !== "li") {
      y += 3;
      continue;
    }

    switch (block.tag) {
      case "h1":
        y = doPageBreak(pdf, y, 16, margin, pageHeight);
        y += 6;
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(14);
        pdf.text(plainText, margin, y);
        y += 8;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        break;

      case "h2":
        y = doPageBreak(pdf, y, 13, margin, pageHeight);
        y += 5;
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(12);
        pdf.text(plainText, margin, y);
        y += 7;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        break;

      case "h3":
        y = doPageBreak(pdf, y, 11, margin, pageHeight);
        y += 4;
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(11);
        pdf.text(plainText, margin, y);
        y += 6;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        break;

      case "li": {
        listCounter++;
        const bullet = isOrderedList ? `${listCounter}. ` : "• ";
        const liIndent = margin + 5;
        const liWidth = contentWidth - 5;
        pdf.setFontSize(10);
        const liWrapped = pdf.splitTextToSize(bullet + plainText, liWidth);
        y = doPageBreak(pdf, y, liWrapped.length * 5, margin, pageHeight);
        renderInlineText(pdf, bullet + plainText, liIndent, y, liWidth, block.content);
        y += liWrapped.length * 5;
        break;
      }

      default: { // p
        pdf.setFontSize(10);
        // Check for signature image marker
        if (plainText.includes("__COMPANY_SIG_IMG__")) {
          const sigMatch = block.content.match(/__COMPANY_SIG_IMG__(.*?)__END_SIG__/);
          if (sigMatch) {
            const sigUrl = sigMatch[1];
            // Render the text parts around the signature
            const textBefore = plainText.split("__COMPANY_SIG_IMG__")[0].trim();
            if (textBefore) {
              const beforeWrapped = pdf.splitTextToSize(textBefore, contentWidth);
              y = doPageBreak(pdf, y, beforeWrapped.length * 5, margin, pageHeight);
              pdf.setFont("helvetica", "normal");
              beforeWrapped.forEach((line: string, i: number) => {
                pdf.text(line, margin, y + i * 5);
              });
              y += beforeWrapped.length * 5;
            }
            // Embed the signature image
            try {
              let base64Data: string | null = null;
              if (ctx.signatureImageCache?.has(sigUrl)) {
                base64Data = ctx.signatureImageCache.get(sigUrl) || null;
              } else {
                const response = await fetch(sigUrl);
                if (response.ok) {
                  const arrayBuffer = await response.arrayBuffer();
                  const uint8Array = new Uint8Array(arrayBuffer);
                  let binary = "";
                  for (let i = 0; i < uint8Array.length; i++) {
                    binary += String.fromCharCode(uint8Array[i]);
                  }
                  const contentType = response.headers.get("content-type") || "image/png";
                  base64Data = `data:${contentType};base64,${btoa(binary)}`;
                  ctx.signatureImageCache?.set(sigUrl, base64Data);
                }
              }
              if (base64Data) {
                const sigHeight = 20;
                const sigWidth = 55;
                y = doPageBreak(pdf, y, sigHeight + 2, margin, pageHeight);
                const format = base64Data.includes("image/png") ? "PNG" : "JPEG";
                try {
                  const imgProps = pdf.getImageProperties(base64Data);
                  const aspectRatio = imgProps.width / imgProps.height;
                  let rw = sigWidth;
                  let rh = rw / aspectRatio;
                  if (rh > sigHeight) { rh = sigHeight; rw = rh * aspectRatio; }
                  pdf.addImage(base64Data, format, margin, y, rw, rh);
                  y += rh + 2;
                } catch {
                  pdf.addImage(base64Data, format, margin, y, sigWidth, sigHeight);
                  y += sigHeight + 2;
                }
              }
            } catch (e) {
              console.error("Failed to load signature image:", e);
            }
            // Text after the signature marker
            const afterParts = plainText.split("__END_SIG__");
            const textAfter = afterParts.length > 1 ? afterParts[afterParts.length - 1].trim() : "";
            if (textAfter) {
              const afterWrapped = pdf.splitTextToSize(textAfter, contentWidth);
              y = doPageBreak(pdf, y, afterWrapped.length * 5 + 1, margin, pageHeight);
              pdf.setFont("helvetica", "normal");
              afterWrapped.forEach((line: string, i: number) => {
                pdf.text(line, margin, y + i * 5);
              });
              y += afterWrapped.length * 5 + 1;
            }
          }
          break;
        }
        const pWrapped = pdf.splitTextToSize(plainText, contentWidth);
        y = doPageBreak(pdf, y, pWrapped.length * 5 + 1, margin, pageHeight);
        renderInlineText(pdf, plainText, margin, y, contentWidth, block.content);
        y += pWrapped.length * 5 + 1;
        break;
      }
    }
  }

  return y;
}

/**
 * Renders text with inline bold/italic detection.
 */
function renderInlineText(
  pdf: jsPDF,
  plainText: string,
  x: number,
  y: number,
  maxWidth: number,
  rawHtml: string
) {
  const isBold = /<(strong|b)>/i.test(rawHtml);
  const isItalic = /<(em|i)>/i.test(rawHtml);

  if (isBold && isItalic) {
    pdf.setFont("helvetica", "bolditalic");
  } else if (isBold) {
    pdf.setFont("helvetica", "bold");
  } else if (isItalic) {
    pdf.setFont("helvetica", "italic");
  } else {
    pdf.setFont("helvetica", "normal");
  }

  const wrapped = pdf.splitTextToSize(plainText, maxWidth);
  wrapped.forEach((line: string, i: number) => {
    pdf.text(line, x, y + i * 5);
  });

  pdf.setFont("helvetica", "normal");
}

/**
 * Fallback: render plain text (for templates without HTML tags).
 */
function renderPlainText(ctx: RenderContext & { pageHeight?: number }, text: string): number {
  const { pdf, margin, contentWidth } = ctx;
  const pageHeight = ctx.pageHeight || pdf.internal.pageSize.getHeight();
  let y = ctx.y;

  pdf.setFontSize(10);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(51, 51, 51);

  const lines = text.split("\n");
  lines.forEach((line) => {
    const isHeader = /^[A-Z][A-Z\s\/\&]+$/.test(line.trim()) && line.trim().length > 2;

    if (isHeader) {
      y = doPageBreak(pdf, y, 10, margin, pageHeight);
      y += 4;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.text(line.trim(), margin, y);
      y += 6;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(10);
    } else if (line.trim() === "") {
      y += 3;
    } else {
      const wrappedLines = pdf.splitTextToSize(line, contentWidth);
      wrappedLines.forEach((wLine: string) => {
        y = doPageBreak(pdf, y, 5, margin, pageHeight);
        pdf.text(wLine, margin, y);
        y += 5;
      });
    }
  });

  return y;
}
