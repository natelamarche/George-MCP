import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, getTopic, TOPICS } from "../src/manual.js";

const PAGE = `<html><body><h1>george: User Manual</h1>
[ <a href="index.html">Introduction</a> ]
<h2>Natural Deduction (#check ND)</h2>
<p>Use <b>and_e</b> for
conjunction &amp; friends.
<pre>
1) a &amp; b premise
  2) a by and_e on 1
</pre>
<table border=1><th>Intro</th><th>Elim</th>
<tr><td>and_i</td><td>and_e</td></tr></table>
<ul><li>first item</li><li>second item</li></ul>
</body></html>`;

test("htmlToText drops the navigation and keeps structure", () => {
  const text = htmlToText(PAGE);
  assert.ok(text.startsWith("## Natural Deduction (#check ND)"));
  assert.ok(!text.includes("Introduction ]"));
  assert.match(text, /Use and_e for conjunction & friends\./);
  assert.match(text, /^    1\) a & b premise\n      2\) a by and_e on 1$/m);
  assert.match(text, /Intro \| Elim\n  and_i \| and_e/);
  assert.match(text, /- first item\n\n- second item/);
});

test("htmlToText keeps operators that look like tags", () => {
  const text = htmlToText(`<h2>TP</h2><p>a line that includes <->. Also a <=> b and x < y, y > z.
<pre>
!(p & q) <->  !p | !q
<b>p</b> <=> q
</pre>
<table><tr><td>p <=> q</td><td>iff</td></tr></table>`);
  assert.match(text, /a line that includes <->\. Also a <=> b and x < y, y > z\./);
  assert.match(text, /^    !\(p & q\) <->  !p \| !q\n    p <=> q$/m);
  assert.match(text, /p <=> q \| iff/);
});

test("htmlToText keeps code blocks inside tables and tolerates a missing <tr>", () => {
  const text = htmlToText(`<h2>PC</h2>
<table><tr><td><pre>
proc (args) {
   ...
}
</pre></td><td><pre>
fun (args) {
}
</pre></td></tr></table>
<table><tr><th>Syntax</th><th>Meaning</th></tr>
<th>!</th><td>operator not</td></tr>
<tr><th>&</th><td>operator and</td></tr></table>`);
  assert.ok(!text.includes("\u0000"));
  assert.match(text, /^    proc \(args\) {\n       \.\.\.\n    }\n\n    fun \(args\) {\n    }$/m);
  assert.match(text, /^  Syntax \| Meaning\n  ! \| operator not\n  & \| operator and$/m);
});

test("getTopic fetches the right page and appends its source", async () => {
  let seen;
  const fetchImpl = async (url) => ((seen = url), new Response(PAGE));
  const text = await getTopic("nd", { fetchImpl, useCache: false });
  assert.ok(seen.endsWith(`/${TOPICS.nd.page}`));
  assert.match(text, /Source: .*nd\.html$/);
});

test("getTopic rejects unknown topics and failed fetches", async () => {
  await assert.rejects(getTopic("nope"), /Unknown manual topic/);
  await assert.rejects(
    getTopic("nd", { useCache: false, fetchImpl: async () => new Response("", { status: 404 }) }),
    /HTTP 404/,
  );
});
