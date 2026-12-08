import { test } from "node:test";
import assert from "node:assert/strict";
import { anonymize, parseFeedback, check, formatResult, MAX_BYTES } from "../src/george.js";

const PASS = `+-+-+ George Version 2026-09-28

#q 01, part 1, #check ND
++ Comment: Typechecking passed
++ Comment: ND rules checked
`;

const FAIL = `+-+-+ George Version 2026-09-28

#q 01, part 1, #check ND
++ Comment: Typechecking passed
-- Error: Line 2 does not follow by and_e
#q 02, part 1, #check PROP
++ Comment: Syntax checked
`;

test("anonymize replaces every #u line and nothing else", () => {
  const out = anonymize("#u jsmith abc123\n#a 01\n// #u in a comment stays\n  #u other\n");
  assert.equal(out, "#u nobody\n#a 01\n// #u in a comment stays\n  #u nobody\n");
});

test("parseFeedback reports a clean pass", () => {
  const s = parseFeedback(PASS);
  assert.equal(s.passed, true);
  assert.equal(s.version, "George Version 2026-09-28");
  assert.deepEqual(s.parts.map((p) => [p.question, p.part, p.check, p.passed]), [["01", 1, "ND", true]]);
});

test("parseFeedback attributes errors to the right part", () => {
  const s = parseFeedback(FAIL);
  assert.equal(s.passed, false);
  assert.equal(s.errorCount, 1);
  assert.deepEqual(s.parts.map((p) => p.passed), [false, true]);
  assert.match(s.parts[0].errors[0], /and_e/);
});

test("parseFeedback flags syntax errors and empty output as not passed", () => {
  assert.equal(parseFeedback("Input file had syntax errors and may not have been parsed\nline 3:1 x").syntaxError, true);
  assert.equal(parseFeedback("+-+-+ George Version x\n").passed, false);
});

test("parseFeedback keeps what George prints outside any part", () => {
  const s = parseFeedback(
    "+-+-+ George Version x\nInput file had syntax errors and may not have been parsed\nline 8:4 extraneous input '&'\n",
  );
  assert.deepEqual(s.messages, ["Input file had syntax errors and may not have been parsed", "line 8:4 extraneous input '&'"]);
  assert.deepEqual(parseFeedback(PASS).messages, []);
});

test("check posts anonymized plain text and summarizes the reply", async () => {
  let seen;
  const fetchImpl = async (url, init) => {
    seen = init;
    return new Response(PASS, { status: 200 });
  };
  const result = await check("#u jsmith\n#a 01\n", { fetchImpl });
  assert.equal(seen.method, "POST");
  assert.equal(seen.headers["Content-Type"], "text/plain");
  assert.equal(seen.body, "#u nobody\n#a 01\n");
  assert.match(formatResult(result), /^PASSED/);
});

test("check keeps the user id when asked, and rejects bad responses and oversized input", async () => {
  let body;
  await check("#u jsmith\n", { keepUser: true, fetchImpl: async (_, i) => ((body = i.body), new Response(PASS)) });
  assert.equal(body, "#u jsmith\n");
  await assert.rejects(check("x", { fetchImpl: async () => new Response("boom", { status: 500 }) }), /HTTP 500/);
  await assert.rejects(check("a".repeat(MAX_BYTES + 1), { fetchImpl: async () => new Response("") }), /limit/);
});

test("parseFeedback joins wrapped error lines and strips the prefix outside parts", () => {
  const s = parseFeedback(
    "+-+-+ George Version x\n\n#q 06, part 1, #check PRED\n++ Comment: Syntax checked\n-- Error: line 8: Type error: for `P(x, x)`, \n cannot match use of `P` \n with its expected type\n\n#q 07, part 1, #check PROP\n++ Comment: Syntax checked\n",
  );
  assert.deepEqual(s.parts[0].errors, ["line 8: Type error: for `P(x, x)`,\ncannot match use of `P`\nwith its expected type"]);
  assert.deepEqual(s.parts[1].comments, ["Syntax checked"]);
  assert.equal(s.errorCount, 1);
  assert.deepEqual(parseFeedback("+-+-+ George Version x\n-- Error: No questions in file\n").messages, ["No questions in file"]);
});

test("check strips a byte-order mark and reports a George crash as an error", async () => {
  let body;
  await check("\uFEFF#u jsmith\n#a 01\n", { fetchImpl: async (_, i) => ((body = i.body), new Response(PASS)) });
  assert.equal(body, "#u nobody\n#a 01\n");
  await assert.rejects(
    check("x", { fetchImpl: async () => new Response("Oops! Something went wrong.\n\nmodule 'george.ex' has no attribute 'traceback'\n") }),
    /George crashed.*traceback/,
  );
});
