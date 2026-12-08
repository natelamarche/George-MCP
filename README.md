# george-mcp
An MCP server for [George](https://student.cs.uwaterloo.ca/~se212/george/ask-george/), the proof checker used in SE212 (Logic and Computation) at the University of Waterloo. It lets an MCP client submit `.grg` files and read George's feedback.

## Tools

| Tool | What it does |
| --- | --- |
| `george_check` | Submit the text of a `.grg` file and return George's feedback with a pass/fail summary |
| `george_check_file` | Same, reading the file from disk |
| `george_manual` | Read pages of the official George user manual (file structure, each `#check` type, arithmetic, sets, keywords) |
| `george_reference` | One-screen cheat sheet for directives, check types and operators |

The manual pages are also exposed as resources (`george://manual/<topic>`). They are fetched from the course site on first use and cached for a week in `~/.cache/george-mcp`; the manual text is not stored in this repository.

The `#u` user id is replaced with a placeholder before the file is sent. Pass `keep_user: true` to send it as written.

## Setup

```sh
npm install
npm test
```

Claude Code:

```sh
claude mcp add george -- node /absolute/path/to/george-mcp/src/server.js
```

Other clients:

```json
{ "mcpServers": { "george": { "command": "node", "args": ["/absolute/path/to/george-mcp/src/server.js"] } } }
```

## Configuration

| Variable | Default |
| --- | --- |
| `GEORGE_URL` | the SE212 `george.cgi/check` endpoint |
| `GEORGE_TIMEOUT_MS` | `120000` |
| `GEORGE_MANUAL_URL` | the SE212 George user manual |
| `GEORGE_CACHE_DIR` | `~/.cache/george-mcp` |

## Notes

George's check endpoint is the one the course web page uses. It is not a documented API and may change. Keep request volume low. George does not confirm that a solution is completely correct.
