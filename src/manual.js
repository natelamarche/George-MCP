import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export const MANUAL_URL =
  process.env.GEORGE_MANUAL_URL ?? "https://student.cs.uwaterloo.ca/~se212/george/george-docs-1/";
const CACHE_DIR = process.env.GEORGE_CACHE_DIR ?? join(homedir(), ".cache", "george-mcp");
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// Bump when htmlToText changes, so text cached by an older converter is refetched.
const CACHE_VERSION = 3;

export const TOPICS = {
  introduction: { page: "index.html", title: "Introduction" },
  structure: { page: "structure.html", title: "File structure and directives" },
  prop: { page: "prop.html", title: "#check PROP: propositional formulas" },
  pred: { page: "pred.html", title: "#check PRED: predicate formulas" },
  predtypes: { page: "predtypes.html", title: "#check PREDTYPES: typed predicate logic" },
  sem: { page: "ip.html", title: "#check SEM, SEM_F, SEM_T, SEM_CE: valuations and interpretations" },
  tp: { page: "tp.html", title: "#check TP: transformational proofs" },
  nd: { page: "nd.html", title: "#check ND: natural deduction" },
  st: { page: "st.html", title: "#check ST: semantic tableaux" },
  arithmetic: { page: "arithmetic.html", title: "Arithmetic" },
  sets: { page: "sets.html", title: "Sets" },
  z: { page: "z.html", title: "#check Z: Z specifications" },
  pc: { page: "pc.html", title: "#check PC: annotated programs" },
  keywords: { page: "keywords.html", title: "Keywords" },
};

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

// A tag starts with a letter, so George operators such as <-> and <=> are text.
const TAG = /<\/?[a-z][^>]*>/gi;

const inline = (s) => decodeEntities(s.replace(TAG, "")).replace(/\s+/g, " ").trim();

export function htmlToText(html) {
  // Every page repeats the site navigation before its first <h2>.
  const start = html.search(/<h2[\s>]/i);
  let s = start >= 0 ? html.slice(start) : html.replace(/^[\s\S]*<body[^>]*>/i, "");
  s = s.replace(/<\/body>[\s\S]*$/i, "").replace(/<!--[\s\S]*?-->/g, "");

  const blocks = [];
  const stash = (text) => `\u0000${blocks.push(text) - 1}\u0000`;

  s = s.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, body) => {
    const code = decodeEntities(body.replace(TAG, "")).replace(/^\n+|\s+$/g, "");
    return stash(`\n\n${code.split("\n").map((l) => `    ${l}`).join("\n")}\n\n`);
  });

  s = s.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_, body) => {
    const rows = body
      .split(/<\/?tr[^>]*>/i)
      .map((row) => [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)(?=<t[hd][\s>]|<\/tr>|$)/gi)].map((c) => inline(c[1])))
      .filter((cells) => cells.some(Boolean));
    // Code blocks do not fit on a row, so a table of them becomes a list of blocks.
    if (body.includes("\u0000")) return stash(`\n\n${rows.flat().join("\n\n")}\n\n`);
    return stash(`\n\n${rows.map((cells) => `  ${cells.join(" | ")}`).join("\n")}\n\n`);
  });

  s = s
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n\n${"#".repeat(Number(n))} ${inline(t)}\n\n`)
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<(p|br|div|ul|ol|\/ul|\/ol|\/div|\/li)[^>]*>/gi, "\n\n")
    .replace(TAG, "");

  s = decodeEntities(s)
    .split(/\n{2,}/)
    .map((para) => para.replace(/[ \t]*\n[ \t]*/g, " ").replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n\n")
    .replace(/^- *\n\n/gm, "- ");

  const restore = (t) => t.replace(/\u0000(\d+)\u0000/g, (_, i) => restore(blocks[Number(i)]));
  return restore(s).replace(/\n{3,}/g, "\n\n").trim();
}

async function readCache(topic) {
  try {
    const { version, fetchedAt, text } = JSON.parse(await readFile(join(CACHE_DIR, `${topic}.json`), "utf8"));
    if (version !== CACHE_VERSION) return null;
    return { text, fresh: Date.now() - fetchedAt < CACHE_TTL_MS };
  } catch {
    return null;
  }
}

export async function getTopic(topic, { fetchImpl = fetch, useCache = true } = {}) {
  const entry = TOPICS[topic];
  if (!entry) throw new Error(`Unknown manual topic "${topic}". Topics: ${Object.keys(TOPICS).join(", ")}`);

  const cached = useCache ? await readCache(topic) : null;
  if (cached?.fresh) return cached.text;

  const url = new URL(entry.page, MANUAL_URL).href;
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = new TextDecoder("latin1").decode(await res.arrayBuffer());
    const text = `${htmlToText(html)}\n\nSource: ${url}`;
    if (useCache) {
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(join(CACHE_DIR, `${topic}.json`), JSON.stringify({ version: CACHE_VERSION, fetchedAt: Date.now(), text }));
    }
    return text;
  } catch (err) {
    if (cached) return cached.text;
    throw new Error(`Could not fetch the George manual page ${url}: ${err.message}`);
  }
}

export async function getManual(topics, opts) {
  const pages = await Promise.all(topics.map((t) => getTopic(t, opts)));
  return pages.join("\n\n----------------------------------------\n\n");
}

export function topicList() {
  return Object.entries(TOPICS)
    .map(([key, { title }]) => `  ${key.padEnd(13)}${title}`)
    .join("\n");
}
