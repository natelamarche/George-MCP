export const GEORGE_URL =
  process.env.GEORGE_URL ??
  "https://student.cs.uwaterloo.ca/~se212/george/ask-george/cgi-bin/george.cgi/check";

export const MAX_BYTES = 200 * 1024;
const TIMEOUT_MS = Number(process.env.GEORGE_TIMEOUT_MS ?? 120_000);
const PLACEHOLDER_USER = "nobody";

export function anonymize(source) {
  return source.replace(/^([ \t]*#u)[ \t]+.*$/gm, `$1 ${PLACEHOLDER_USER}`);
}

export function parseFeedback(text) {
  const lines = text.split(/\r?\n/);
  const version = lines.find((l) => l.startsWith("+-+-+"))?.replace(/^\+-\+-\+\s*/, "") ?? null;
  const syntaxError = /Input file had syntax errors/i.test(text);

  const parts = [];
  const messages = [];
  let current = null;
  // George wraps long errors over several lines; `last` is the list the wrapped lines belong to.
  let last = null;
  for (const line of lines) {
    const heading = line.match(/^#q\s+(\S+),\s*part\s+(\d+),\s*#check\s+(\S+)/);
    if (heading) {
      current = { question: heading[1], part: Number(heading[2]), check: heading[3], errors: [], comments: [] };
      parts.push(current);
      last = null;
    } else if (current && line.startsWith("-- Error")) {
      current.errors.push(line.replace(/^-- Error:?\s*/, "").trimEnd());
      last = current.errors;
    } else if (current && line.startsWith("++ Comment")) {
      current.comments.push(line.replace(/^\+\+ Comment:?\s*/, "").trimEnd());
      last = current.comments;
    } else if (!line.trim() || line.startsWith("+-+-+")) {
      continue;
    } else if (!current) {
      messages.push(line.trim().replace(/^-- Error:?\s*/, ""));
    } else if (last) {
      last[last.length - 1] += `\n${line.trim()}`;
    }
  }

  const errorCount = lines.filter((l) => l.startsWith("-- Error")).length;
  return {
    version,
    passed: !syntaxError && errorCount === 0 && parts.length > 0,
    syntaxError,
    errorCount,
    messages,
    parts: parts.map((p) => ({ ...p, passed: p.errors.length === 0 })),
  };
}

export async function check(source, { keepUser = false, fetchImpl = fetch } = {}) {
  // George crashes on a byte-order mark, which Windows editors add to UTF-8 files.
  const text = source.replace(/^\uFEFF/, "");
  const body = keepUser ? text : anonymize(text);
  if (Buffer.byteLength(body, "utf8") > MAX_BYTES) {
    throw new Error(`Input is larger than George's ${MAX_BYTES / 1024} KB limit`);
  }

  const res = await fetchImpl(GEORGE_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const feedback = await res.text();
  if (!res.ok) {
    throw new Error(`George returned HTTP ${res.status}: ${feedback.slice(0, 300)}`);
  }
  if (/^\s*Oops! Something went wrong/.test(feedback)) {
    throw new Error(`George crashed on this input instead of checking it: ${feedback.trim().replace(/\s*\n\s*/g, " ").slice(0, 300)}`);
  }
  return { feedback, summary: parseFeedback(feedback) };
}

export function formatResult({ feedback, summary }) {
  const verdict = summary.syntaxError
    ? "SYNTAX ERROR: George could not parse the input"
    : summary.passed
      ? `PASSED: ${summary.parts.length} part(s) checked, no errors`
      : summary.parts.length === 0
        ? "NOTHING CHECKED: George reported no checked parts"
        : `FAILED: ${summary.errorCount} error(s) in ${summary.parts.filter((p) => !p.passed).length} of ${summary.parts.length} part(s)`;
  return `${verdict}\n\n${feedback.trim()}`;
}
