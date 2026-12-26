/**
 * Builds content/books-full/<id>.json from Project Gutenberg plain-text files.
 *
 * Usage: node scripts/build-full-books.mjs [cache-dir]
 *
 * The generated JSON is committed so the site never needs network access to
 * load a book. Re-run this only when refreshing the source texts.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "content", "books-full");
const cacheDir = process.argv[2] ?? path.join(root, ".book-cache");
fs.mkdirSync(outDir, { recursive: true });

const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100 };
function romanToNumber(value) {
  let total = 0;
  const chars = value.toUpperCase().split("");
  for (let i = 0; i < chars.length; i++) {
    const current = ROMAN[chars[i]] ?? 0;
    const next = ROMAN[chars[i + 1]] ?? 0;
    total += current < next ? -current : current;
  }
  return total;
}

const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "into", "nor", "of", "on", "or", "over", "the", "to", "up", "with"]);
function titleCase(input) {
  const words = input.toLowerCase().replace(/\s+/g, " ").trim().split(" ");
  return words
    .map((word, index) => {
      if (!word) return word;
      if (index > 0 && index < words.length - 1 && SMALL_WORDS.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}
function isShouting(text) {
  const letters = text.replace(/[^A-Za-z]/g, "");
  return letters.length > 2 && letters === letters.toUpperCase();
}
function cleanTitle(text) {
  const value = text.replace(/\s+/g, " ").replace(/[.\s]+$/, "").trim();
  if (!value) return "";
  return isShouting(value) ? titleCase(value.replace(/^THE ADVENTURE OF /, "")) : value;
}
function stripBoilerplate(raw) {
  const normalized = raw.replace(/\r\n?/g, "\n");
  const startMatch = normalized.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\n/);
  const start = startMatch ? (startMatch.index ?? 0) + startMatch[0].length : 0;
  const rest = normalized.slice(start);
  const endMatch = rest.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/);
  const body = endMatch ? rest.slice(0, endMatch.index) : rest;
  return body.split("\n");
}

function cleanParagraphs(lines) {
  let text = lines.join("\n");
  // Remove illustration captions and transcriber notes, which can span lines.
  text = text.replace(/\[Illustration[^\]]*\]/g, " ");
  text = text.replace(/\[Transcriber[^\]]*\]/g, " ");
  text = text.replace(/\[Footnote[^\]]*\]/g, " ");
  // Gutenberg uses underscores for italics. They are not part of the prose.
  text = text.replace(/_/g, "");
  const paragraphs = text
    .split(/\n\s*\n+/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return paragraphs.join("\n\n");
}

function findCandidates(lines, matchLine) {
  const candidates = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.length > 120) continue;
    const parsed = matchLine(line);
    if (parsed) candidates.push({ line: i, ...parsed });
  }
  return candidates;
}

/**
 * Gutenberg files usually list contents before the body. The contents entries
 * sit within a few lines of one another, then a large gap separates them from
 * the first real chapter heading.
 */
function bodyCandidates(candidates) {
  if (candidates.length === 0) return [];
  let k = 0;
  while (k + 1 < candidates.length && candidates[k + 1].line - candidates[k].line <= 4) k++;
  const hasToc = k >= 2 && k + 1 < candidates.length;
  return hasToc ? candidates.slice(k + 1) : candidates;
}

const chapterRoman = (line) => {
  const m = line.match(/^(?:CHAPTER|Chapter)\s+([IVXLCDM]+)\.?\]?(?:\s+(.*))?$/);
  if (!m || !/^[IVXLCDM]+$/.test(m[1])) return null;
  return { id: m[1], title: cleanTitle(m[2] ?? "") };
};
const frankenstein = (line) => {
  const m = line.match(/^(Letter|Chapter)\s+(\d+)$/);
  if (!m) return null;
  return { id: Number(m[2]), title: "", letter: m[1] === "Letter" };
};
const sherlock = (line) => {
  const m = line.match(/^([IVX]+)\.\s+(.+)$/);
  if (!m) return null;
  const title = cleanTitle(m[2]);
  if (title.length < 4) return null;
  return { id: romanToNumber(m[1]), title };
};
const moby = (line) => {
  if (/^ETYMOLOGY\.?$/i.test(line)) return { id: 0, title: "Etymology" };
  if (/^EXTRACTS\b/i.test(line)) return { id: 0.5, title: "Extracts" };
  if (/^Epilogue$/i.test(line)) return { id: 999, title: "Epilogue" };
  const m = line.match(/^CHAPTER\s+(\d+)\.\s*(.*)$/);
  if (!m) return null;
  return { id: Number(m[1]), title: cleanTitle(m[2] ?? "") };
};

const WALDEN_TITLES = [
  "Economy",
  "Where I Lived, and What I Lived For",
  "Reading",
  "Sounds",
  "Solitude",
  "Visitors",
  "The Bean-Field",
  "The Village",
  "The Ponds",
  "Baker Farm",
  "Higher Laws",
  "Brute Neighbors",
  "House-Warming",
  "Former Inhabitants and Winter Visitors",
  "Winter Animals",
  "The Pond in Winter",
  "Spring",
  "Conclusion",
];
const walden = (line) => {
  const index = WALDEN_TITLES.findIndex((title) => title.toLowerCase() === line.toLowerCase());
  if (index === -1) return null;
  return { id: index + 1, title: WALDEN_TITLES[index] };
};

const dragula = (line) => {
  const m = line.match(/^CHAPTER\s+([IVXLCDM]+)\.?\s*(.*)$/);
  if (!m || !/^[IVXLCDM]+$/.test(m[1])) return null;
  return { id: romanToNumber(m[1]), title: cleanTitle(m[2] ?? "") };
};

const CONFIG = [
  { id: "pride", gutenbergId: 1342, match: chapterRoman },
  { id: "frankenstein", gutenbergId: 84, match: frankenstein },
  { id: "moby-dick", gutenbergId: 2701, match: moby },
  { id: "alice", gutenbergId: 11, match: chapterRoman },
  { id: "sherlock", gutenbergId: 1661, match: sherlock },
  { id: "dorian", gutenbergId: 174, match: chapterRoman },
  { id: "dracula", gutenbergId: 345, match: dragula },
  { id: "secret-garden", gutenbergId: 17396, match: chapterRoman },
  { id: "walden", gutenbergId: 205, match: walden },
  { id: "call-of-the-wild", gutenbergId: 215, match: chapterRoman },
];

function chapterLabel(bookId, entry, chapterNumber) {
  const title = cleanTitle(entry.title ?? "");
  if (bookId === "moby-dick") {
    if (title === "Etymology" || title === "Extracts" || title === "Epilogue") return title;
    return title ? `Chapter ${entry.id} · ${title}` : `Chapter ${entry.id}`;
  }
  if (bookId === "frankenstein" && entry.letter) {
    return `Letter ${entry.id}`;
  }
  if (bookId === "walden") {
    return `Chapter ${chapterNumber} · ${title}`;
  }
  return title ? `Chapter ${chapterNumber} · ${title}` : `Chapter ${chapterNumber}`;
}

async function loadSource(book) {
  const cached = path.join(cacheDir, `${book.id}.txt`);
  if (fs.existsSync(cached) && fs.statSync(cached).size > 5000) return fs.readFileSync(cached, "utf8");
  const urls = [
    `https://www.gutenberg.org/cache/epub/${book.gutenbergId}/pg${book.gutenbergId}.txt`,
    `https://www.gutenberg.org/files/${book.gutenbergId}/${book.gutenbergId}-0.txt`,
  ];
  for (const url of urls) {
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      const text = await response.text();
      if (text.length < 5000) continue;
      fs.mkdirSync(cacheDir, { recursive: true });
      fs.writeFileSync(cached, text);
      return text;
    } catch {
      // Try the next mirror before giving up.
    }
  }
  throw new Error(`Could not download ${book.id} (Gutenberg #${book.gutenbergId})`);
}

async function buildBook(book) {
  const raw = await loadSource(book);
  const lines = stripBoilerplate(raw);
  const all = findCandidates(lines, book.match);
  const body = bodyCandidates(all);
  if (body.length < 2) throw new Error(`${book.id}: only ${body.length} chapter candidates found`);

  const chapters = [];
  for (let i = 0; i < body.length; i++) {
    const start = body[i].line + 1;
    const end = i + 1 < body.length ? body[i + 1].line : lines.length;
    let text = cleanParagraphs(lines.slice(start, end));
    if (book.id === "walden") {
      // This Gutenberg file appends Civil Disobedience after Walden. Stop at it.
      const appended = text.search(/\n\nON THE DUTY OF CIVIL DISOBEDIENCE\b/);
      if (appended !== -1) text = text.slice(0, appended).trim();
      const footer = text.search(/\n\nEnd of the Project Gutenberg/i);
      if (footer !== -1) text = text.slice(0, footer).trim();
    }
    if (book.id === "moby-dick" && body[i].title === "Epilogue") {
      text = text.replace(/\n\nEnd of the Project Gutenberg[\s\S]*$/i, "").trim();
    }
    if (text.length < 20) continue;
    const ordinal = chapters.length + 1;
    chapters.push({
      index: chapters.length,
      label: chapterLabel(book.id, body[i], ordinal, ordinal),
      text,
    });
  }
  if (chapters.length === 0) throw new Error(`${book.id}: no chapters produced`);
  // Walden's body is 18 chapters, but keep the count flexible for other texts.
  const result = {
    id: book.id,
    gutenbergId: book.gutenbergId,
    chapters,
  };
  fs.writeFileSync(path.join(outDir, `${book.id}.json`), JSON.stringify(result));
  return result;
}

const summary = [];
for (const book of CONFIG) {
  const result = await buildBook(book);
  const chars = result.chapters.reduce((sum, chapter) => sum + chapter.text.length, 0);
  const words = result.chapters.reduce((sum, chapter) => sum + chapter.text.split(/\s+/).length, 0);
  summary.push({ id: book.id, chapters: result.chapters.length, words, chars, first: result.chapters[0].label, last: result.chapters.at(-1).label });
  console.log(`${book.id}: ${result.chapters.length} chapters, ${words.toLocaleString()} words, ${(chars / 1024).toFixed(0)} KB — ${result.chapters[0].label} … ${result.chapters.at(-1).label}`);
}
fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(summary, null, 2));
