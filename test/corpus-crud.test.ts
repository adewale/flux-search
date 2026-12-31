import { describe, it, expect } from 'vitest';
import { normalizePage } from '../src/lib/normalizer';
import { htmlToSimpleMarkdown, extractMetadata } from '../src/crawler/crawl-client';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

const RAW_DIR = join(__dirname, '..', 'data', 'raw');

// Substack crud patterns that should never appear in cleaned output
const CRUD_PATTERNS = [
  { name: 'Collection notice', pattern: /Collection notice/i },
  { name: 'Start your Substack', pattern: /Start your Substack/i },
  { name: 'Get the app', pattern: /\bGet the app\b/i },
  { name: 'Substack is the home', pattern: /Substack is the home/i },
  { name: 'enable-javascript', pattern: /enable-javascript\.com/i },
  { name: 'ReplyShare', pattern: /ReplyShare/i },
  { name: 'TopLatestDiscussions', pattern: /TopLatest/i },
  { name: 'NShare (inline)', pattern: /\d{2,}Share/i },
  { name: 'Subscribe (standalone)', pattern: /^\s*Subscribe\*?\s*$/m },
  { name: 'Available at read.fluxcollective', pattern: /Available at\s+\[?read\.fluxcollective/i },
  { name: 'ragtag band', pattern: /ragtag band/i },
  { name: 'Contributors to this issue', pattern: /Contributors?\s+to\s+this\s+issue/i },
  { name: 'Additional insights from', pattern: /Additional\s+insights?\s+from/i },
  { name: 'substack.com/profile/', pattern: /substack\.com\/profile\//i },
  { name: 'open.substack.com', pattern: /open\.substack\.com/i },
  { name: 'N more comments', pattern: /\d+\s+more\s+comments?/i },
  { name: 'Liked by', pattern: /Liked by\s+\w/i },
  { name: 'Empty heading', pattern: /^#{1,6}\s*$/m },
  { name: 'Episode N dateline', pattern: /^Episode\s+\d+\s*[-–—]/m },
  { name: 'FLUX Review site header', pattern: /^The FLUX Review$/m },
  { name: 'FLUX Review Ep. line', pattern: /The FLUX Review,?\s*Ep\.\s*\d+/i },
  { name: 'Photo credit', pattern: /\/\/\s*Photo:/i },
  { name: 'FCP image prompt', pattern: /FCP-\d+/i },
  { name: 'Byline orphan commas', pattern: /^[,\s]+and\s+\d+\s+others/m },
  { name: 'Standalone date heading', pattern: /^(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}\s*$/m },
  { name: 'Image caption with brackets', pattern: /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+\d{1,2},?\s*\[.*?\]/m },
];

describe('corpus crud validation', () => {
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

  it.each(files)('%s has clean plain text and markdown', (file) => {
    const html = readFileSync(join(RAW_DIR, file), 'utf-8');
    const result = normalizePage({
      url: `https://read.fluxcollective.org/p/${file}`,
      markdown: htmlToSimpleMarkdown(html),
      metadata: extractMetadata(html),
    }, 'run-1');
    if (result.contentType !== 'issue') return;

    const { full_text_plain, full_text_markdown } = result.issue;
    const failures: string[] = [];
    for (const { name, pattern } of CRUD_PATTERNS) {
      for (const [format, text] of [['plain text', full_text_plain], ['markdown', full_text_markdown]]) {
        const match = text.match(pattern);
        if (match) failures.push(`${name} in ${format}: ${match[0].slice(0, 60)}`);
      }
    }
    expect(failures).toEqual([]);
  });
});
