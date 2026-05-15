import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  type HubSpotClient,
  type HSObject,
  type HSPaginatedResponse,
  type HSSearchBody,
  type HSSearchFilter,
} from "../hubspot.js";
import { asError, asText, fmtDate, fmtUsd } from "../format.js";

const DEAL_PROPERTIES = [
  "dealname",
  "dealstage",
  "pipeline",
  "amount",
  "closedate",
  "hubspot_owner_id",
  "hs_deal_stage_probability",
  "createdate",
  "hs_lastmodifieddate",
];

function formatDeal(d: HSObject) {
  const p = d.properties;
  return {
    id: d.id,
    name: p.dealname ?? null,
    stage: p.dealstage ?? null,
    pipeline: p.pipeline ?? null,
    amount: fmtUsd(p.amount),
    raw_amount: p.amount ?? null,
    probability: p.hs_deal_stage_probability ?? null,
    close_date: fmtDate(p.closedate),
    owner_id: p.hubspot_owner_id ?? null,
  };
}

export function registerDealTools(server: McpServer, hs: HubSpotClient) {
  server.tool(
    "list_deals",
    "List deals with optional filters by stage, owner, amount range, or close date range.",
    {
      stage: z.string().optional().describe("Deal stage internal name (e.g. 'qualifiedtobuy', 'closedwon')"),
      pipeline: z.string().optional().describe("Pipeline ID (defaults to all)"),
      owner_id: z.string().optional(),
      min_amount: z.number().optional(),
      max_amount: z.number().optional(),
      closing_after: z.string().optional().describe("ISO date — only deals closing on/after this date"),
      closing_before: z.string().optional().describe("ISO date — only deals closing on/before this date"),
      limit: z.number().int().min(1).max(100).default(25),
      sort_by: z
        .enum(["amount", "closedate", "createdate"])
        .default("closedate"),
      sort_direction: z.enum(["ASCENDING", "DESCENDING"]).default("DESCENDING"),
    },
    async (args) => {
      try {
        const filters: HSSearchFilter[] = [];
        if (args.stage) filters.push({ propertyName: "dealstage", operator: "EQ", value: args.stage });
        if (args.pipeline) filters.push({ propertyName: "pipeline", operator: "EQ", value: args.pipeline });
        if (args.owner_id) filters.push({ propertyName: "hubspot_owner_id", operator: "EQ", value: args.owner_id });
        if (args.min_amount !== undefined)
          filters.push({ propertyName: "amount", operator: "GTE", value: args.min_amount });
        if (args.max_amount !== undefined)
          filters.push({ propertyName: "amount", operator: "LTE", value: args.max_amount });
        if (args.closing_after)
          filters.push({ propertyName: "closedate", operator: "GTE", value: args.closing_after });
        if (args.closing_before)
          filters.push({ propertyName: "closedate", operator: "LTE", value: args.closing_before });

        const body: HSSearchBody = {
          filterGroups: filters.length ? [{ filters }] : undefined,
          properties: DEAL_PROPERTIES,
          limit: args.limit,
          sorts: [{ propertyName: args.sort_by, direction: args.sort_direction }],
        };

        const res = await hs.post<HSPaginatedResponse<HSObject>>("/crm/v3/objects/deals/search", body);
        return asText({
          total: res.total,
          returned: res.results.length,
          deals: res.results.map(formatDeal),
        });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );

  server.tool(
    "get_deal",
    "Fetch a single deal by HubSpot ID with full properties.",
    {
      id: z.string().describe("HubSpot deal ID"),
      properties: z.array(z.string()).optional(),
    },
    async ({ id, properties }) => {
      try {
        const res = await hs.get<HSObject>(`/crm/v3/objects/deals/${encodeURIComponent(id)}`, {
          properties: [...DEAL_PROPERTIES, ...(properties ?? [])].join(","),
        });
        return asText({ summary: formatDeal(res), all_properties: res.properties });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );
}
