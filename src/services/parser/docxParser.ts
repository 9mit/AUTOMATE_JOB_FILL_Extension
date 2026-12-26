import mammoth from 'mammoth';

/**
 * Extracts text from a DOCX file ArrayBuffer using mammoth.
 * Preserves embedded hyperlinks in anchor text (e.g. "Chrome Web Store (https://...)").
 */
export async function parseDocx(arrayBuffer: ArrayBuffer): Promise<string> {
  try {
    // 1. Convert to Markdown so that embedded hyperlinks are preserved in [Anchor Text](URL) format
    const mdResult = await (mammoth as any).convertToMarkdown({ arrayBuffer });
    if (mdResult && typeof mdResult.value === 'string' && mdResult.value.trim().length > 0) {
      // Normalize markdown links [Anchor Text](URL) to Anchor Text (URL)
      // so that both the anchor text and the embedded URL are preserved in the text stream
      const normalized = mdResult.value.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)');
      return normalized;
    }
  } catch {
    // Fall back to extractRawText if markdown conversion encountered an issue
  }

  try {
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value || '';
  } catch (err: any) {
    throw new Error(`Failed to parse DOCX file: ${err?.message || err}`);
  }
}

