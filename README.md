# Multi-LLM Workflow Engine -- MCP Server

## The Problem

Modern software development is increasingly relying on Large Language Models (LLMs) to accelerate coding workflows -- from understanding requirements, to planning architecture, to writing production code. However, developers face a critical limitation: **no single LLM excels at every stage of the development lifecycle.**

- **Gemini** is exceptional at rapid analysis, answering questions about code, and surfacing clarifying questions when requirements are vague -- but it is not specialised for writing large-scale implementation plans.
- **Claude Opus** excels at deep reasoning, architectural thinking, and producing structured implementation plans -- but it is not optimised for raw code generation at speed.
- **GPT Codex** is purpose-built for fast, high-quality code generation from a clear specification -- but it does not handle ambiguous or complex planning tasks as well.

When a developer works inside **Cursor** (or any AI-powered editor), they interact with a single model. This means:

1. **Ambiguous requirements go straight to code** -- no clarification step, no analysis. The model guesses, and the output is often wrong or incomplete.
2. **Complex tasks get shallow plans** -- a single model generates both the plan and the code, often sacrificing depth in one or both.
3. **No specialisation** -- the same model that explains code is also the one writing it, with no routing or handoff based on task complexity.
4. **Jira tickets and long-form requirements** are treated the same as a one-line prompt -- there is no awareness of complexity.

The result: **lower quality output, more hallucinations, and more manual rework**.

---

## How This MCP Server Solves It

This project is a **Model Context Protocol (MCP) server** that sits between Cursor (or any MCP-compatible client) and three specialised LLMs. It acts as an **intelligent routing engine** that analyses every incoming request and dispatches it to the right model -- or chains multiple models together -- based on the nature and complexity of the task.

### What is MCP?

The [Model Context Protocol](https://modelcontextprotocol.io/) is an open standard that allows AI editors like Cursor to discover and call external **tools** exposed by a server. Instead of hard-coding a single model behind the editor, MCP lets you wire up any number of specialised capabilities -- each exposed as a named tool with a defined input schema.

Cursor's built-in MCP client connects to this server, discovers its tools, and presents them to the developer as callable commands. When any tool is invoked, the request flows through the MCP server's routing logic, hits the right LLM(s), and returns a structured result back to Cursor.

### The Multi-LLM Pipeline

This server exposes **four tools** to Cursor. Three are single-model tools, and one is the full orchestration pipeline:

| Tool | Model(s) | What it does |
|---|---|---|
| `analyze_code` | Gemini | Analyses code or requirements and returns clarifying questions or an explanation. Use when the input is ambiguous or you need to understand existing code. |
| `generate_plan` | Claude Opus | Produces a structured, step-by-step implementation plan (as JSON). Use for complex tasks, architecture design, multi-file changes, or Jira tickets. |
| `implement_code` | GPT Codex | Generates production-ready code from a plan. Supply the plan output from `generate_plan` plus optional codebase context. |
| `full_flow` | Gemini then Claude Opus then GPT Codex | **Main entry point.** Orchestrates the full pipeline automatically -- analyses complexity, optionally clarifies with Gemini, plans with Opus, implements with Codex, and returns everything with a reasoning trace. |

### Intelligent Complexity-Based Routing

The core of the routing engine is a **heuristic complexity analyser** (`src/utils/complexity.ts`) that scores every incoming request on a 0-10 scale and sets routing flags:

```
analyzeComplexity(input)
  |
  +-- Baseline score: 2
  +-- Input length > 500 chars: +2  |  > 1000 chars: +3
  +-- Planning keywords (architecture, design, refactor, migration, ...): +1.5 each (max +4)
  +-- Jira ticket pattern (e.g. PROJ-123): +3
  +-- Clarification keywords (explain, what is, how does, ...): sets needsClarification flag
```

Based on these signals:

| Condition | Routing Decision |
|---|---|
| `needsClarification = true` | **Gemini** runs first to surface questions, then the pipeline continues |
| `score >= 5` or `isJiraTicket = true` | **Claude Opus** generates a full plan, then **GPT Codex** implements it |
| `score < 5` | A lightweight inline plan is created (no Opus call), then **GPT Codex** implements directly |

This means **simple tasks stay fast** (skip the planning model entirely), while **complex tasks automatically get the deep reasoning they need**.

### Workflow State and Reasoning Trace

Every `full_flow` invocation creates an in-memory workflow state that tracks the full lifecycle -- complexity score, clarifications, plan, and implementation. The final output includes a **reasoning trace** showing exactly which models were called, why, and what each produced. This gives the developer full visibility into the decision-making process.

---

## Architecture

```
+-----------------------------------------------------------+
|                     Cursor (IDE)                          |
|                                                           |
|   Developer types a prompt or invokes a tool              |
+-----------------------------+-----------------------------+
                              |  MCP protocol (stdio or SSE)
                              v
+-----------------------------------------------------------+
|               MCP Server (this repo)                      |
|                                                           |
|   +---------------------------------------------------+   |
|   |            Complexity Analyser                    |   |
|   |   * Scores input 0-10                             |   |
|   |   * Detects Jira tickets (PROJ-123 pattern)       |   |
|   |   * Sets needsClarification / needsPlanning flags |   |
|   +------------------------+--------------------------+   |
|                            |                              |
|   +------------------------v--------------------------+   |
|   |              Routing Engine                       |   |
|   |                                                   |   |
|   |   +-----------+  +-----------+  +-----------+     |   |
|   |   |  Gemini   |  |  Claude   |  |   GPT     |     |   |
|   |   | Analysis  |  |  Opus     |  |  Codex    |     |   |
|   |   |  & Q&A    |  | Planning  |  |  Code     |     |   |
|   |   +-----------+  +-----------+  +-----------+     |   |
|   +---------------------------------------------------+   |
|                                                           |
|   +---------------------------------------------------+   |
|   |          In-Memory State Manager                  |   |
|   |   Tracks workflow lifecycle per request            |   |
|   +---------------------------------------------------+   |
+-----------------------------------------------------------+
```

---

## Project Structure

```
src/
+-- server.ts                 # Entry point -- stdio or HTTP+SSE transport
+-- router/
|   +-- router.ts             # Routing engine -- dispatches to LLMs by complexity
+-- services/
|   +-- gemini.ts             # Google Generative AI SDK wrapper
|   +-- opus.ts               # Anthropic SDK wrapper (Claude Opus)
|   +-- codex.ts              # OpenAI SDK wrapper (GPT Codex)
+-- tools/
|   +-- analyze.ts            # analyze_code MCP tool --> Gemini
|   +-- plan.ts               # generate_plan MCP tool --> Claude Opus
|   +-- implement.ts          # implement_code MCP tool --> GPT Codex
|   +-- fullFlow.ts           # full_flow MCP tool --> full pipeline orchestration
+-- utils/
    +-- complexity.ts          # Heuristic complexity scorer (0-10 scale)
    +-- prompts.ts             # System prompts & prompt builder functions
    +-- stateManager.ts        # In-memory Map-backed workflow state
```

---

## How to Run

### Prerequisites

- **Node.js** >= 20
- API keys for all three LLM providers:
  - [Google AI Studio](https://aistudio.google.com/) -- Gemini API key
  - [Anthropic Console](https://console.anthropic.com/) -- Anthropic API key
  - [OpenAI Platform](https://platform.openai.com/) -- OpenAI API key

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in your API keys:

```env
# Required -- your LLM API keys
GEMINI_API_KEY=your_gemini_key_here
ANTHROPIC_API_KEY=your_anthropic_key_here
OPENAI_API_KEY=your_openai_key_here

# Optional -- override default model names
GEMINI_MODEL=gemini-2.0-flash-thinking-exp
ANTHROPIC_MODEL=claude-opus-4-6
OPENAI_MODEL=gpt-5.2-codex

# Optional -- transport config
MCP_TRANSPORT=stdio       # "stdio" (default, for Cursor) or "http" (for remote/testing)
PORT=3100                 # Only used when MCP_TRANSPORT=http
```

### 3. Build the project

```bash
npm run build
```

This compiles TypeScript to JavaScript in the `dist/` folder.

### 4. Start the server

**Option A -- stdio mode (for Cursor local integration):**

```bash
npm start
```

The server communicates over stdin/stdout using the MCP protocol. Cursor connects to it automatically.

**Option B -- HTTP + SSE mode (for remote access or testing):**

```bash
# Linux / macOS
MCP_TRANSPORT=http PORT=3100 npm start

# Windows (PowerShell)
$env:MCP_TRANSPORT="http"; $env:PORT="3100"; npm start

# Windows (CMD)
set MCP_TRANSPORT=http && set PORT=3100 && npm start
```

The server starts an Express HTTP server with:
- `GET /sse` -- SSE endpoint (Cursor connects here)
- `POST /messages?sessionId=<id>` -- message relay endpoint

### 5. Connect Cursor to the MCP server

#### Local (stdio) -- already configured

The file `.cursor/mcp.json` is included in this repo:

```json
{
  "mcpServers": {
    "multi-llm-workflow-engine": {
      "command": "node",
      "args": ["dist/server.js"],
      "cwd": "${workspaceFolder}",
      "env": {
        "MCP_TRANSPORT": "stdio"
      }
    }
  }
}
```

Open Cursor in this workspace directory. The server will be auto-detected.

To verify: open the Cursor command palette and run **MCP: List Tools** -- you should see:
- `analyze_code`
- `generate_plan`
- `implement_code`
- `full_flow`

#### Remote (HTTP + SSE)

Start the server in HTTP mode (see Option B above), then configure Cursor to point at the SSE endpoint:

```json
{
  "mcpServers": {
    "multi-llm-workflow-engine": {
      "url": "http://localhost:3100/sse"
    }
  }
}
```

### 6. Development mode

For live-reloading during development (no manual rebuild):

```bash
# stdio mode
npm run dev

# HTTP mode
npm run dev:http
```

---

## Usage Examples

### Full pipeline (recommended entry point)

In Cursor, invoke the `full_flow` tool:

```
/full_flow Implement user authentication with JWT for a Node.js Express API
```

What happens internally:

1. **Complexity analysis** -- score 7/10 (keywords: `architecture`, `integration`; long input) -- planning required
2. **Gemini** -- skipped (no clarification keywords detected)
3. **Claude Opus** -- generates a structured JSON plan with steps, files to modify, risks, and dependencies
4. **GPT Codex** -- receives the plan + context -- produces production-ready code
5. **Result** -- returns the implementation plus a full reasoning trace showing each step

### Analyse ambiguous code

```
/analyze_code What does this function do and what edge cases should I handle?
```

Routes directly to **Gemini**, which returns a detailed explanation and a list of potential edge cases.

### Generate a plan for a Jira ticket

```
/generate_plan PROJ-456 Migrate the user service from REST to GraphQL, keeping backward compatibility with existing mobile clients
```

The Jira pattern (`PROJ-456`) triggers a +3 complexity boost. Routes to **Claude Opus**, which returns:
- Step-by-step implementation plan
- Files to create/modify
- Risk assessment
- Migration strategy

### Implement from a plan

```
/implement_code {"steps":["Create auth middleware","Add JWT signing","Add token validation"],"files":["src/middleware/auth.ts","src/utils/jwt.ts"]}
```

Routes directly to **GPT Codex**, which generates the implementation matching the plan.

---

## Environment Variables Reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `GEMINI_API_KEY` | Yes | -- | Google AI Studio API key |
| `ANTHROPIC_API_KEY` | Yes | -- | Anthropic API key |
| `OPENAI_API_KEY` | Yes | -- | OpenAI API key |
| `GEMINI_MODEL` | No | `gemini-2.0-flash-thinking-exp` | Gemini model ID |
| `ANTHROPIC_MODEL` | No | `claude-opus-4-6` | Anthropic model ID |
| `OPENAI_MODEL` | No | `gpt-5.2-codex` | OpenAI model ID |
| `MCP_TRANSPORT` | No | `stdio` | Transport mode: `stdio` or `http` |
| `PORT` | No | `3100` | HTTP port (only when `MCP_TRANSPORT=http`) |

---

## Important Notes

- **stdio mode**: Never write to `stdout` -- it is reserved for the MCP protocol. All logs are written to `stderr`.
- **In-memory state**: Workflow state is stored in a `Map` and resets on server restart. There is no persistence layer.
- **Model names**: The values in `.env` must match the exact model IDs accepted by each provider's API.
- **Jira detection**: The server detects Jira ticket patterns (e.g. `PROJ-123`) to flag complexity -- it does **not** fetch ticket details from Jira.
