import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type HubSpotClient } from "../hubspot.js";
import { asError, asText } from "../format.js";

type Owner = {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  userId?: number;
  teams?: { id: string; name: string }[];
};

export function registerOwnerTools(server: McpServer, hs: HubSpotClient) {
  server.tool(
    "list_owners",
    "List CRM owners (sales reps, marketers). Returns ID + email + name so you can map IDs returned by other tools.",
    {},
    async () => {
      try {
        const res = await hs.get<{ results: Owner[] }>("/crm/v3/owners");
        return asText({
          returned: res.results.length,
          owners: res.results.map((o) => ({
            id: o.id,
            email: o.email,
            name: [o.firstName, o.lastName].filter(Boolean).join(" ") || null,
            teams: (o.teams ?? []).map((t) => t.name),
          })),
        });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );
}
