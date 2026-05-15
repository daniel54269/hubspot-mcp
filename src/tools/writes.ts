// Write tools — gated behind HUBSPOT_MCP_ALLOW_WRITES=true.
// Default OFF so accidentally pointing Claude at a HubSpot org can't mutate anything.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type HubSpotClient, type HSObject } from "../hubspot.js";
import { asError, asText } from "../format.js";

export function registerWriteTools(server: McpServer, hs: HubSpotClient) {
  server.tool(
    "update_contact",
    "Update one or more properties on a HubSpot contact. Returns the updated contact. WRITE OPERATION — requires HUBSPOT_MCP_ALLOW_WRITES=true.",
    {
      id_or_email: z.string().describe("HubSpot contact ID or email address"),
      properties: z
        .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
        .describe("Map of HubSpot property internal names to new values, e.g. { lifecyclestage: 'customer' }"),
    },
    async ({ id_or_email, properties }) => {
      try {
        const isEmail = id_or_email.includes("@");
        const path = `/crm/v3/objects/contacts/${encodeURIComponent(id_or_email)}`;
        const query = isEmail ? { idProperty: "email" } : undefined;
        // Coerce values to strings as HubSpot API expects strings for most properties.
        const payload: Record<string, string> = {};
        for (const [k, v] of Object.entries(properties)) {
          payload[k] = v === null ? "" : String(v);
        }
        const url = query ? `${path}?idProperty=email` : path;
        const res = await hs.patch<HSObject>(url, { properties: payload });
        return asText({ updated: { id: res.id, properties: res.properties } });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );

  server.tool(
    "create_note",
    "Create a Note engagement and associate it with a contact, deal, or company. WRITE OPERATION — requires HUBSPOT_MCP_ALLOW_WRITES=true.",
    {
      body: z.string().describe("Note body text. Plain text or HTML."),
      contact_id: z.string().optional(),
      deal_id: z.string().optional(),
      company_id: z.string().optional(),
    },
    async ({ body, contact_id, deal_id, company_id }) => {
      try {
        if (!contact_id && !deal_id && !company_id) {
          return asError("At least one of contact_id, deal_id, or company_id must be provided.");
        }
        const associations: { to: { id: string }; types: { associationCategory: string; associationTypeId: number }[] }[] = [];
        if (contact_id) {
          associations.push({
            to: { id: contact_id },
            types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: 202 }],
          });
        }
        if (deal_id) {
          associations.push({
            to: { id: deal_id },
            types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: 214 }],
          });
        }
        if (company_id) {
          associations.push({
            to: { id: company_id },
            types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: 190 }],
          });
        }
        const res = await hs.post<HSObject>("/crm/v3/objects/notes", {
          properties: {
            hs_note_body: body,
            hs_timestamp: new Date().toISOString(),
          },
          associations,
        });
        return asText({ created_note_id: res.id, body_preview: body.slice(0, 200) });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );
}
