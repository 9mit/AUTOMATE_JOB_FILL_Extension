// Defensive ECMAScript Iterator prototype polyfill for Chromium / pdfjs-dist
if (typeof (globalThis as any).Iterator === 'undefined') {
  (globalThis as any).Iterator = function () {};
  (globalThis as any).Iterator.prototype = {};
} else if (!(globalThis as any).Iterator.prototype) {
  (globalThis as any).Iterator.prototype = {};
}
if (typeof (globalThis as any).Iterator.prototype.join !== 'function') {
  (globalThis as any).Iterator.prototype.join = function (sep?: string) {
    return Array.from(this as any).join(sep);
  };
}

interface PdfItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasEOL?: boolean;
  linkUrl?: string;
}

interface VisualLine {
  y: number;
  minX: number;
  maxX: number;
  items: PdfItem[];
  text: string;
}

/**
 * Assembles items belonging to a single visual line into a coherent text string.
 * Preserves horizontal gap spacing (including tabular gaps between title and date),
 * and surfaces embedded hyperlinks next to their anchor words: e.g. "Anchor Text (https://...)".
 */
function assembleLineText(items: PdfItem[]): string {
  if (items.length === 0) return '';
  const sorted = [...items].sort((a, b) => a.x - b.x);

  let assembled = '';
  let activeLinkUrl: string | null = null;

  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];
    const prev = i > 0 ? sorted[i - 1] : null;

    // If previous link ended, close it with parenthesized URL
    if (activeLinkUrl && cur.linkUrl !== activeLinkUrl) {
      if (!assembled.includes(activeLinkUrl)) {
        assembled += ` (${activeLinkUrl})`;
      }
      activeLinkUrl = null;
    }

    if (cur.linkUrl && !activeLinkUrl) {
      activeLinkUrl = cur.linkUrl;
    }

    if (i === 0) {
      assembled = cur.str;
    } else {
      const gap = cur.x - (prev!.x + prev!.width);

      // Large visual gap on the same line (e.g. left-aligned title/company and right-aligned date/location)
      if (
        gap >= 28 &&
        !prev!.str.trim().endsWith('|') &&
        !cur.str.trim().startsWith('|') &&
        !prev!.str.trim().endsWith('-') &&
        !cur.str.trim().startsWith('-')
      ) {
        assembled += ' | ' + cur.str;
      } else if (gap > 1.8 && !prev!.str.endsWith(' ') && !cur.str.startsWith(' ')) {
        assembled += ' ' + cur.str;
      } else {
        assembled += cur.str;
      }
    }
  }

  // If a link was active on the last item of the line, close it
  if (activeLinkUrl && !assembled.includes(activeLinkUrl)) {
    assembled += ` (${activeLinkUrl})`;
  }

  return assembled.trim();
}

/**
 * Groups PDF text items on the page into visual lines by Y coordinate baseline clustering
 */
function groupItemsIntoVisualLines(items: PdfItem[]): VisualLine[] {
  if (items.length === 0) return [];

  // Sort items vertically: Y descending (top of page to bottom)
  const sorted = [...items].sort((a, b) => b.y - a.y);

  const lineBuckets: PdfItem[][] = [];
  let currentBucket: PdfItem[] = [];
  let currentBucketAvgY = sorted[0].y;

  for (const item of sorted) {
    if (Math.abs(item.y - currentBucketAvgY) <= 3.5) {
      currentBucket.push(item);
      currentBucketAvgY = currentBucket.reduce((sum, it) => sum + it.y, 0) / currentBucket.length;
    } else {
      if (currentBucket.length > 0) {
        lineBuckets.push(currentBucket);
      }
      currentBucket = [item];
      currentBucketAvgY = item.y;
    }
  }
  if (currentBucket.length > 0) {
    lineBuckets.push(currentBucket);
  }

  const visualLines: VisualLine[] = [];
  for (const bucket of lineBuckets) {
    const minX = Math.min(...bucket.map(i => i.x));
    const maxX = Math.max(...bucket.map(i => i.x + i.width));
    const text = assembleLineText(bucket);
    if (text.length > 0) {
      visualLines.push({
        y: bucket.reduce((sum, it) => sum + it.y, 0) / bucket.length,
        minX,
        maxX,
        items: bucket,
        text,
      });
    }
  }

  return visualLines;
}

/**
 * Extracts raw text from a PDF file ArrayBuffer page-by-page.
 * Accurately detects true 2-column resume sidebars without breaking standard 1-column resumes.
 */
export async function parsePdf(data: ArrayBuffer | Uint8Array): Promise<string> {
  try {
    const pdfjsLib = await import('pdfjs-dist');

    // Configure worker path if in extension context
    if (typeof window !== 'undefined' && typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
      try {
        pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('assets/pdf.worker.mjs');
      } catch {
        // Fallback if chrome.runtime is partially initialized
      }
    }

    const loadingTask = pdfjsLib.getDocument({
      data,
      useWorkerFetch: false,
      useSystemFonts: true,
    });

    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;
    const fullTextLines: string[] = [];

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();

      // Read link annotations on this page to capture embedded hyperlinks
      let linkAnnotations: Array<{ url: string; minX: number; maxX: number; minY: number; maxY: number }> = [];
      try {
        const annotations = await page.getAnnotations();
        if (Array.isArray(annotations)) {
          linkAnnotations = annotations
            .filter((a: any) => a && a.subtype === 'Link' && (a.url || a.action?.URI || a.unsafeUrl))
            .map((a: any) => {
              const url = (a.url || a.action?.URI || a.unsafeUrl || '').trim();
              const rect = a.rect || [0, 0, 0, 0];
              return {
                url,
                minX: Math.min(rect[0], rect[2]) - 3,
                maxX: Math.max(rect[0], rect[2]) + 3,
                minY: Math.min(rect[1], rect[3]) - 4,
                maxY: Math.max(rect[1], rect[3]) + 4,
              };
            })
            .filter(l => l.url && (l.url.startsWith('http://') || l.url.startsWith('https://') || l.url.startsWith('mailto:')));
        }
      } catch {
        // Continue if getAnnotations fails on unusual PDFs
      }

      const rawItems: PdfItem[] = (textContent.items as any[])
        .filter(item => typeof item.str === 'string' && item.str.trim().length > 0)
        .map(item => {
          const x = item.transform[4] as number;
          const y = item.transform[5] as number;
          const width = (item.width || 0) as number;
          const height = (item.height || item.transform[0] || 10) as number;

          let linkUrl: string | undefined;
          if (linkAnnotations.length > 0) {
            const matched = linkAnnotations.find(
              l =>
                x < l.maxX &&
                x + width > l.minX &&
                y >= l.minY &&
                y <= l.maxY
            );
            if (matched) {
              linkUrl = matched.url;
            }
          }

          return {
            str: item.str,
            x,
            y,
            width,
            height,
            hasEOL: Boolean(item.hasEOL),
            linkUrl,
          };
        });

      if (rawItems.length === 0) continue;

      const pageMinX = Math.min(...rawItems.map(i => i.x));
      const pageMaxX = Math.max(...rawItems.map(i => i.x + i.width));
      const contentWidth = pageMaxX - pageMinX;
      const maxY = Math.max(...rawItems.map(i => i.y));
      const minY = Math.min(...rawItems.map(i => i.y));
      const pageHeight = maxY - minY;

      // Check whether this page has a genuine 2-column layout (sidebar)
      let splitX: number | null = null;
      let headerCutoffY = -Infinity;

      if (contentWidth > 220 && rawItems.length >= 10 && pageHeight > 80) {
        // A header line typically lives in the upper 35% of the page
        const headerRegionCutoff = maxY - pageHeight * 0.35;

        // Search for a vertical gutter between 25% and 75% of content width
        const startX = pageMinX + contentWidth * 0.25;
        const endX = pageMinX + contentWidth * 0.75;
        const step = 4;

        let bestGutterWidth = 0;
        let bestGutterMid = 0;
        let bestHeaderCutoff = maxY + 1;
        let currentGutterWidth = 0;
        let currentGutterStart = 0;
        let currentHeaderCutoff = maxY + 1;

        for (let x = startX; x <= endX; x += step) {
          // Items that cross this vertical position
          const crossing = rawItems.filter(i => i.x < x + 3 && (i.x + i.width) > x - 3);

          // If there are crossing items, can they only be header items at the top?
          const isGutterSlice = crossing.length === 0 || crossing.every(i => i.y >= headerRegionCutoff);

          if (isGutterSlice) {
            if (currentGutterWidth === 0) {
              currentGutterStart = x;
              currentHeaderCutoff = crossing.length > 0
                ? Math.min(...crossing.map(i => i.y)) - 2
                : maxY + 1;
            } else if (crossing.length > 0) {
              const lowestCrossingY = Math.min(...crossing.map(i => i.y)) - 2;
              currentHeaderCutoff = Math.min(currentHeaderCutoff, lowestCrossingY);
            }
            currentGutterWidth += step;
          } else {
            if (currentGutterWidth > bestGutterWidth) {
              bestGutterWidth = currentGutterWidth;
              bestGutterMid = currentGutterStart + currentGutterWidth / 2;
              bestHeaderCutoff = currentHeaderCutoff;
            }
            currentGutterWidth = 0;
            currentHeaderCutoff = maxY + 1;
          }
        }

        if (currentGutterWidth > bestGutterWidth) {
          bestGutterWidth = currentGutterWidth;
          bestGutterMid = currentGutterStart + currentGutterWidth / 2;
          bestHeaderCutoff = currentHeaderCutoff;
        }

        // A true 2-column sidebar needs a distinct gutter of >= 16pt
        // and substantial distinct lines on BOTH sides below headerCutoff
        if (bestGutterWidth >= 16) {
          const bodyLeft = rawItems.filter(i => i.y < bestHeaderCutoff && (i.x + i.width) <= bestGutterMid + 4);
          const bodyRight = rawItems.filter(i => i.y < bestHeaderCutoff && i.x >= bestGutterMid - 4);

          const leftLines = groupItemsIntoVisualLines(bodyLeft);
          const rightLines = groupItemsIntoVisualLines(bodyRight);

          if (leftLines.length >= 3 && rightLines.length >= 3) {
            splitX = bestGutterMid;
            headerCutoffY = bestHeaderCutoff;
          }
        }
      }

      if (splitX !== null) {
        // True two-column layout:
        // 1. Header items (spanning or at top of page)
        const headerItems = rawItems.filter(i => i.y >= headerCutoffY);
        const headerLines = groupItemsIntoVisualLines(headerItems);

        // 2. Left column items
        const leftItems = rawItems.filter(i => i.y < headerCutoffY && (i.x + i.width) <= splitX! + 4);
        const leftLines = groupItemsIntoVisualLines(leftItems);

        // 3. Right column items
        const rightItems = rawItems.filter(i => i.y < headerCutoffY && i.x >= splitX! - 4);
        const rightLines = groupItemsIntoVisualLines(rightItems);

        headerLines.forEach(l => fullTextLines.push(l.text));
        leftLines.forEach(l => fullTextLines.push(l.text));
        rightLines.forEach(l => fullTextLines.push(l.text));
      } else {
        // Single-column layout:
        // Group all items into visual lines and output in natural reading order
        const visualLines = groupItemsIntoVisualLines(rawItems);
        visualLines.forEach(l => fullTextLines.push(l.text));
      }

      // Check if any link annotations were not attached to line items
      if (linkAnnotations.length > 0) {
        const pageText = fullTextLines.join(' ');
        for (const link of linkAnnotations) {
          if (!pageText.includes(link.url)) {
            fullTextLines.push(`[Link: ${link.url}]`);
          }
        }
      }

      fullTextLines.push('\n'); // page separator
    }

    return fullTextLines.join('\n');
  } catch (err: any) {
    throw new Error(`Failed to parse PDF document: ${err?.message || err}`);
  }
}
