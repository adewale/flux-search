/**
 * Corpus chunk and section verification.
 *
 * Processes every raw HTML file through the full pipeline (HTML → markdown →
 * normalize → parse sections → chunk) and verifies:
 * - Every chunk has a valid ChunkLabel
 * - Every parsed section has a valid DisplaySection type
 * - No chunk label leaks past the toDisplaySection boundary
 * - Section structure is consistent across all issues
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { htmlToSimpleMarkdown } from '../src/crawler/crawl-client';
import { normalizePage } from '../src/lib/normalizer';
import { parseSections, DISPLAY_SECTIONS, CHUNK_LABELS, toDisplaySection } from '../src/lib/sections';
import { chunkIssue } from '../src/lib/chunker';

const RAW_DIR = join(__dirname, '..', 'data', 'raw');
const displaySet = new Set<string>(DISPLAY_SECTIONS);
const chunkSet = new Set<string>(CHUNK_LABELS);

describe('corpus chunk and section verification', () => {
  let files: string[];

  try {
    files = readdirSync(RAW_DIR).filter(f => f.endsWith('.html')).sort();
  } catch {
    files = [];
  }

  if (files.length === 0) {
    // data/raw/ is checked in: an empty or missing corpus means a broken
    // checkout, and skipping here would turn every corpus check green.
    it('finds the checked-in raw corpus in data/raw/', () => {
      expect.fail(`no .html files in ${RAW_DIR}`);
    });
    return;
  }

  // Normalize and chunk each input once. Keep assertions and timing per file
  // so one slow or malformed issue can be identified without rerunning all 234.
  it.each(files)('%s has valid sections, chunk labels and text', (file) => {
    const html = readFileSync(join(RAW_DIR, file), 'utf-8');
    const result = normalizePage({
      url: `https://read.fluxcollective.org/p/${file.replace('.html', '')}`,
      markdown: htmlToSimpleMarkdown(html),
      metadata: {},
    }, 'run-1');
    if (result.contentType !== 'issue') return;

    const issue = result.issue;
    for (const section of parseSections(issue.full_text_markdown)) {
      expect(displaySet).toContain(section.type);
    }

    const chunks = chunkIssue(issue.id, issue.title, issue.summary, issue.full_text_markdown);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0].section_label).toBe('title_summary');
    for (const [index, chunk] of chunks.entries()) {
      expect(chunkSet).toContain(chunk.section_label);
      expect(displaySet).toContain(toDisplaySection(chunk.section_label));
      const minLen = chunk.section_label === 'title_summary' ? 3 : 10;
      expect(chunk.chunk_text.trim().length, `chunk ${index}`).toBeGreaterThanOrEqual(minLen);
    }
  });
});
