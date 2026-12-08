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
