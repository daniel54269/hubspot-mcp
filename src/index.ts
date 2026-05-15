#!/usr/bin/env node
// hubspot-mcp — Model Context Protocol server for HubSpot CRM + Marketing Hub.
// Reads HUBSPOT_PRIVATE_APP_TOKEN from env; write tools gated by HUBSPOT_MCP_ALLOW_WRITES.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { HubSpotClient } from "./hubspot.js";
import { registerContactTools } from "./tools/contacts.js";
import { registerDealTools } from "./tools/deals.js";
import { registerPipelineTools } from "./tools/pipeline.js";
import { registerCompanyTools } from "./tools/companies.js";
import { registerEngagementTools } from "./tools/engagements.js";
import { registerOwnerTools } from "./tools/owners.js";
import { registerCampaignTools } from "./tools/campaigns.js";
import { registerWriteTools } from "./tools/writes.js";

async function main() {
  const token = process.env.HUBSPOT_PRIVATE_APP_TOKEN;
  if (!token) {
    process.stderr.write(
      "hubspot-mcp: HUBSPOT_PRIVATE_APP_TOKEN env var is required. " +
        "Create a HubSpot private app at https://app.hubspot.com/private-apps and paste its access token.\n"
    );
    process.exit(1);
  }

  const allowWrites = (process.env.HUBSPOT_MCP_ALLOW_WRITES ?? "").toLowerCase() === "true";
  const hs = new HubSpotClient(token);

  const server = new McpServer({
    name: "hubspot-mcp",
    version: "0.1.0",
  });

  // Read tools — always on.
  registerContactTools(server, hs);
  registerDealTools(server, hs);
  registerPipelineTools(server, hs);
  registerCompanyTools(server, hs);
  registerEngagementTools(server, hs);
  registerOwnerTools(server, hs);
  registerCampaignTools(server, hs);

  // Write tools — opt-in.
  if (allowWrites) {
    registerWriteTools(server, hs);
    process.stderr.write("hubspot-mcp: write tools enabled (update_contact, create_note)\n");
  } else {
    process.stderr.write(
      "hubspot-mcp: write tools disabled. Set HUBSPOT_MCP_ALLOW_WRITES=true to enable.\n"
    );
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("hubspot-mcp: ready on stdio\n");
}

main().catch((err) => {
  process.stderr.write(`hubspot-mcp: fatal: ${err instanceof Error ? err.stack : String(err)}\n`);
  process.exit(1);
});
