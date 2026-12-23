# hubspot-mcp

An [MCP](https://modelcontextprotocol.io) server for **HubSpot CRM + Marketing Hub**. Lets Claude (Desktop, Cursor, or any MCP-compatible client) read your pipeline, search contacts, summarize deals by stage, update lifecycle properties, and create notes — against your real HubSpot.

> "What's the total value in Sales Qualified this quarter? Who owns the largest deal?"
>
> — Claude, after you install this.

Built because almost every marketing team I've worked with has the same problem: the data lives in HubSpot, the decisions need it in chat. This closes the loop.

---

## What it gives Claude

**Read tools** (always on):

| Tool | What it does |
|---|---|
| `search_contacts` | Free-text + filter search across contacts. |
| `get_contact` | Full contact by ID or email. |
| `list_deals` | Filter deals by stage / owner / amount / close date. |
| `get_deal` | Full deal by ID. |
| `list_pipelines` | All deal pipelines + their stages (so Claude knows the IDs). |
| `pipeline_summary` | Count + total amount per stage in a pipeline. |
| `search_companies` | Search companies by name or domain. |
| `get_company` | Full company by ID. |
| `recent_engagements` | Recent notes, calls, meetings, emails, or tasks. |
| `list_owners` | CRM owners (so Claude can map owner IDs → names). |
| `list_email_campaigns` | Marketing Email open/click stats *(Marketing Hub Pro+)*. |

**Write tools** (opt-in via `HUBSPOT_MCP_ALLOW_WRITES=true`):

| Tool | What it does |
|---|---|
| `update_contact` | Patch one or more properties on a contact. |
| `create_note` | Add a note engagement, associate it with a contact / deal / company. |

---

## Install

Install from source. This project is not on npm, and the npm package named `hubspot-mcp` is a different project.

```bash
git clone https://github.com/daniel54269/hubspot-mcp
cd hubspot-mcp
npm install
npm run build
```

---

## Configure

1. **Create a HubSpot private app.** Go to *Settings → Integrations → Private Apps → Create private app*. Add the scopes you want — at minimum:
   - `crm.objects.contacts.read`
   - `crm.objects.deals.read`
   - `crm.objects.companies.read`
   - `crm.objects.owners.read`
   - `crm.schemas.contacts.read`
   - Plus the corresponding `*.write` scopes if you want write tools.
   - Plus `marketing-email` for `list_email_campaigns`.
2. **Copy the access token** (`pat-na1-…`).

---

## Use with Claude Desktop

Edit `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS — or the Windows equivalent at `%APPDATA%\Claude\claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "hubspot": {
      "command": "node",
      "args": ["/full/path/to/hubspot-mcp/dist/index.js"],
      "env": {
        "HUBSPOT_PRIVATE_APP_TOKEN": "pat-na1-xxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
        "HUBSPOT_MCP_ALLOW_WRITES": "false"
      }
    }
  }
}
```

Restart Claude Desktop. You should see `hubspot` in the connected-tools indicator.

## Use with Cursor

In `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "hubspot": {
      "command": "node",
      "args": ["/full/path/to/hubspot-mcp/dist/index.js"],
      "env": {
        "HUBSPOT_PRIVATE_APP_TOKEN": "pat-na1-..."
      }
    }
  }
}
```

---

## Things you can ask Claude once it's wired up

- *"Show me the pipeline summary for our main sales pipeline."*
- *"Find all contacts with lifecycle stage 'sales qualified lead' that haven't been touched in 30 days."*
- *"Which open deals are closing this month, sorted by amount?"*
- *"Pull the last 10 notes — who's been getting the most activity?"*
- *"What's the open rate trend on our last 5 newsletter sends?"*
- *(with writes on)* *"Add a note to John Smith: 'Followed up about renewal — sending proposal Friday.'"*
- *(with writes on)* *"Move John Smith to lifecycle stage 'customer'."*

---

## Safety

- **Writes are off by default.** Set `HUBSPOT_MCP_ALLOW_WRITES=true` only when you intentionally want Claude to modify your HubSpot.
- **Scope your private app** to read-only if you can — that's a stronger guarantee than the env flag.
- **Per-tool errors are returned to Claude as text**, not silently swallowed. If HubSpot returns 403 for a scope you didn't grant, the tool says so.

---

## Develop

```bash
npm run dev        # tsx watch on src/index.ts (stdio)
npm run build      # tsc -> dist/
npm run typecheck  # tsc --noEmit
```

Project layout:

```
src/
├── index.ts            MCP server entry, registers tools, wires stdio transport
├── hubspot.ts          Minimal typed HubSpot REST client (auth, JSON, errors)
├── format.ts           Output formatting helpers (USD, dates, MCP responses)
└── tools/
    ├── contacts.ts
    ├── deals.ts
    ├── pipeline.ts
    ├── companies.ts
    ├── engagements.ts
    ├── owners.ts
    ├── campaigns.ts
    └── writes.ts       Gated behind HUBSPOT_MCP_ALLOW_WRITES
```

Adding a tool: drop a `register…Tools(server, hs)` function in `src/tools/`, import it in `index.ts`, call it.

---

## Limitations

- HubSpot's CRM Search API caps results at 200 per page. `pipeline_summary` returns `count` from HubSpot's `total` field; for very large pipelines, the per-stage stats reflect the first page's amount sum unless paginated. Open an issue if you need full-pagination summaries.
- Marketing Hub APIs (`list_email_campaigns`) require Marketing Hub Pro+ on your portal — the tool returns a clear error message otherwise.
- No webhook / subscription support yet. This is a one-shot query server, not a streamer.

---

## License

MIT — see [LICENSE](./LICENSE).

---

## Author

Built by [Daniel Moran](https://www.linkedin.com/in/danieljosephmoran). Engineer turned marketer in Oceanside, CA. More at [danielmoran.dev](https://danielmoran.dev).

If this is useful, a star on GitHub is the only currency I'll take.
