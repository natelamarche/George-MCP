#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { check, formatResult } from "./george.js";
import { REFERENCE } from "./reference.js";
import { TOPICS, getManual, getTopic, topicList } from "./manual.js";

const server = new McpServer(
  { name: "george", version: "0.2.0" },
  {
    instructions:
      "George is the proof checker for SE212 at the University of Waterloo. Its syntax and rule names are specific to George, so before writing or fixing a .grg file read the relevant manual pages with george_manual (always `structure`, plus the page for the #check type in use, e.g. `nd` for natural deduction). Then check the file with george_check and fix what George reports; do not assume a proof is right until George passes it.",
  },
);

const keepUser = z
  .boolean()
  .optional()
  .describe("Send the #u line as written. By default the user id is replaced with a placeholder before the file leaves this machine.");

async function run(source, keep) {
  try {
    const result = await check(source, { keepUser: keep ?? false });
    return {
      content: [{ type: "text", text: formatResult(result) }],
      structuredContent: result.summary,
      isError: false,
    };
  } catch (err) {
    return { content: [{ type: "text", text: `George check failed: ${err.message}` }], isError: true };
  }
}

server.registerTool(
  "george_check",
  {
    title: "Check with George",
    description:
      "Submit the text of a George (.grg) file to the SE212 George checker and return its feedback. The file needs #u, #a, #q and #check lines; call george_reference for the format.",
    inputSchema: { source: z.string().min(1).describe("Full text of the .grg file"), keep_user: keepUser },
  },
  ({ source, keep_user }) => run(source, keep_user),
);

server.registerTool(
  "george_check_file",
  {
    title: "Check a file with George",
    description: "Read a .grg file from disk and submit it to the SE212 George checker.",
    inputSchema: { path: z.string().min(1).describe("Absolute path to the .grg file"), keep_user: keepUser },
  },
  async ({ path, keep_user }) => {
    let source;
    try {
      source = await readFile(path, "utf8");
    } catch (err) {
      return { content: [{ type: "text", text: `Could not read ${path}: ${err.message}` }], isError: true };
    }
    return run(source, keep_user);
  },
);

server.registerTool(
  "george_reference",
  {
    title: "George file format",
    description: "Return a one-screen cheat sheet for the George input format. For rule names and full syntax use george_manual.",
    inputSchema: {},
  },
  () => ({ content: [{ type: "text", text: REFERENCE }] }),
);

server.registerTool(
  "george_manual",
  {
    title: "George user manual",
    description: `Read the official George user manual. Pass one or more topics, or "all" for the whole manual. With no topics, lists what is available. Topics:\n${topicList()}`,
    inputSchema: {
      topics: z
        .array(z.enum(["all", ...Object.keys(TOPICS)]))
        .optional()
        .describe('Manual pages to return, e.g. ["structure", "nd"]'),
    },
  },
  async ({ topics }) => {
    if (!topics?.length) {
      return { content: [{ type: "text", text: `George manual topics:\n${topicList()}\n\nPass "all" for the whole manual.` }] };
    }
    const wanted = topics.includes("all") ? Object.keys(TOPICS) : [...new Set(topics)];
    try {
      return { content: [{ type: "text", text: await getManual(wanted) }] };
    } catch (err) {
      return { content: [{ type: "text", text: err.message }], isError: true };
    }
  },
);

for (const [topic, { title }] of Object.entries(TOPICS)) {
  const uri = `george://manual/${topic}`;
  server.registerResource(
    `manual-${topic}`,
    uri,
    { title: `George manual: ${title}`, mimeType: "text/plain" },
    async () => ({ contents: [{ uri, mimeType: "text/plain", text: await getTopic(topic) }] }),
  );
}

await server.connect(new StdioServerTransport());
