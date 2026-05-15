import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type HubSpotClient, type HSObject, type HSPaginatedResponse } from "../hubspot.js";
import { asError, asText, fmtUsd } from "../format.js";

type Stage = { id: string; label: string; displayOrder: number; metadata?: { probability?: string } };
type Pipeline = { id: string; label: string; stages: Stage[] };

export function registerPipelineTools(server: McpServer, hs: HubSpotClient) {
  server.tool(
    "list_pipelines",
    "List all deal pipelines with their stages. Useful before calling pipeline_summary so you know stage IDs.",
    {},
    async () => {
      try {
        const res = await hs.get<{ results: Pipeline[] }>("/crm/v3/pipelines/deals");
        const pipelines = res.results.map((p) => ({
          id: p.id,
          label: p.label,
          stages: p.stages
            .sort((a, b) => a.displayOrder - b.displayOrder)
            .map((s) => ({ id: s.id, label: s.label, probability: s.metadata?.probability ?? null })),
        }));
        return asText({ pipelines });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );

  server.tool(
    "pipeline_summary",
    "Summarize a deal pipeline: count and total amount per stage. Returns one row per stage.",
    {
      pipeline_id: z.string().default("default").describe("Pipeline ID — use 'default' for the standard sales pipeline"),
    },
    async ({ pipeline_id }) => {
      try {
        // Get stages.
        const pipelinesRes = await hs.get<{ results: Pipeline[] }>("/crm/v3/pipelines/deals");
        const pipeline = pipelinesRes.results.find((p) => p.id === pipeline_id);
        if (!pipeline) return asError(`Pipeline not found: ${pipeline_id}. Use list_pipelines.`);

        // For each stage, search for deals and accumulate.
        const rows = await Promise.all(
          pipeline.stages
            .sort((a, b) => a.displayOrder - b.displayOrder)
            .map(async (stage) => {
              // Pull a page of deals at this stage (cap at 100 for summary — enough for typical pipelines).
              const res = await hs.post<HSPaginatedResponse<HSObject>>("/crm/v3/objects/deals/search", {
                filterGroups: [
                  {
                    filters: [
                      { propertyName: "pipeline", operator: "EQ", value: pipeline_id },
                      { propertyName: "dealstage", operator: "EQ", value: stage.id },
                    ],
                  },
                ],
                properties: ["amount", "dealname"],
                limit: 100,
              });
              const total = res.results.reduce((sum, d) => sum + Number(d.properties.amount ?? 0), 0);
              return {
                stage: stage.label,
                stage_id: stage.id,
                count: res.total ?? res.results.length,
                amount_total: fmtUsd(total),
                raw_amount_total: total,
              };
            })
        );

        const grand = rows.reduce((s, r) => s + r.raw_amount_total, 0);
        return asText({
          pipeline: pipeline.label,
          pipeline_id,
          stages: rows,
          grand_total: fmtUsd(grand),
        });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );
}
