import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type HubSpotClient } from "../hubspot.js";
import { asError, asText, fmtDate } from "../format.js";

// Marketing email statistics (requires Marketing Hub Pro+). Falls back gracefully.
type EmailStat = {
  id: string;
  name?: string;
  subject?: string;
  publishDate?: string;
  stats?: {
    counters?: {
      sent?: number;
      delivered?: number;
      open?: number;
      click?: number;
      reply?: number;
      bounce?: number;
      unsubscribed?: number;
    };
    ratios?: {
      openratio?: number;
      clickratio?: number;
      clickthroughratio?: number;
    };
  };
};

export function registerCampaignTools(server: McpServer, hs: HubSpotClient) {
  server.tool(
    "list_email_campaigns",
    "List recent marketing email campaigns with open / click / reply counts. Requires HubSpot Marketing Hub Pro+ — returns a clear error otherwise.",
    {
      limit: z.number().int().min(1).max(50).default(10),
    },
    async ({ limit }) => {
      try {
        const res = await hs.get<{ results: EmailStat[] }>("/marketing/v3/emails/statistics/list", {
          limit,
        });
        const rows = res.results.map((e) => ({
          id: e.id,
          name: e.name ?? e.subject ?? null,
          subject: e.subject ?? null,
          published: fmtDate(e.publishDate ?? null),
          sent: e.stats?.counters?.sent ?? null,
          delivered: e.stats?.counters?.delivered ?? null,
          open: e.stats?.counters?.open ?? null,
          click: e.stats?.counters?.click ?? null,
          reply: e.stats?.counters?.reply ?? null,
          open_rate: e.stats?.ratios?.openratio ?? null,
          click_rate: e.stats?.ratios?.clickratio ?? null,
        }));
        return asText({ returned: rows.length, campaigns: rows });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("403") || msg.toLowerCase().includes("scope")) {
          return asError(
            "Marketing Email statistics requires HubSpot Marketing Hub Pro+ and the 'marketing-email' scope. " +
              "Add it to your private app or skip this tool."
          );
        }
        return asError(msg);
      }
    }
  );
}
