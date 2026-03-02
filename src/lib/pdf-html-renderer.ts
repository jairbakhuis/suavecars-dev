import jsPDF from "jspdf";

interface RenderContext {
  pdf: jsPDF;
  y: number;
  margin: number;
  contentWidth: number;
  pageHeight?: number;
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
export function renderHtmlToPdf(ctx: RenderContext, html: string): number {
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

  blocks.forEach((block) => {
    const plainText = stripHtml(block.content).trim();
    if (!plainText && block.tag !== "li") {
      y += 3;
      return;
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
        const pWrapped = pdf.splitTextToSize(plainText, contentWidth);
        y = doPageBreak(pdf, y, pWrapped.length * 5 + 1, margin, pageHeight);
        renderInlineText(pdf, plainText, margin, y, contentWidth, block.content);
        y += pWrapped.length * 5 + 1;
        break;
      }
    }
  });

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
