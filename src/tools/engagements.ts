import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type HubSpotClient, type HSObject, type HSPaginatedResponse } from "../hubspot.js";
import { asError, asText, fmtDate } from "../format.js";

type EngagementKind = "notes" | "calls" | "meetings" | "emails" | "tasks";

const KIND_PROPS: Record<EngagementKind, string[]> = {
  notes: ["hs_note_body", "hs_timestamp", "hubspot_owner_id", "hs_attachment_ids"],
  calls: ["hs_call_title", "hs_call_body", "hs_call_duration", "hs_timestamp", "hubspot_owner_id"],
  meetings: ["hs_meeting_title", "hs_meeting_body", "hs_meeting_start_time", "hs_meeting_end_time", "hubspot_owner_id"],
  emails: ["hs_email_subject", "hs_email_text", "hs_email_direction", "hs_timestamp", "hubspot_owner_id"],
  tasks: ["hs_task_subject", "hs_task_body", "hs_task_status", "hs_timestamp", "hubspot_owner_id"],
};

function summarize(kind: EngagementKind, e: HSObject) {
  const p = e.properties;
  const base = {
    id: e.id,
    kind,
    owner_id: p.hubspot_owner_id ?? null,
    when: fmtDate(p.hs_timestamp ?? p.hs_meeting_start_time ?? null),
  };
  switch (kind) {
    case "notes":
      return { ...base, body: (p.hs_note_body ?? "").slice(0, 240) };
    case "calls":
      return { ...base, title: p.hs_call_title, duration_ms: p.hs_call_duration, summary: (p.hs_call_body ?? "").slice(0, 200) };
    case "meetings":
      return { ...base, title: p.hs_meeting_title, start: p.hs_meeting_start_time, end: p.hs_meeting_end_time };
    case "emails":
      return { ...base, subject: p.hs_email_subject, direction: p.hs_email_direction, preview: (p.hs_email_text ?? "").slice(0, 200) };
    case "tasks":
      return { ...base, subject: p.hs_task_subject, status: p.hs_task_status, body: (p.hs_task_body ?? "").slice(0, 200) };
  }
}

export function registerEngagementTools(server: McpServer, hs: HubSpotClient) {
  server.tool(
    "recent_engagements",
    "List recent CRM activities (notes, calls, meetings, emails, tasks). Useful for 'what happened this week' queries.",
    {
      kind: z.enum(["notes", "calls", "meetings", "emails", "tasks"]).default("notes"),
      limit: z.number().int().min(1).max(100).default(20),
    },
    async ({ kind, limit }) => {
      try {
        const res = await hs.post<HSPaginatedResponse<HSObject>>(`/crm/v3/objects/${kind}/search`, {
          properties: KIND_PROPS[kind],
          limit,
          sorts: [{ propertyName: "hs_lastmodifieddate", direction: "DESCENDING" }],
        });
        return asText({
          kind,
          returned: res.results.length,
          activities: res.results.map((e) => summarize(kind, e)),
        });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );
}
