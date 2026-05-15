import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type HubSpotClient, type HSObject, type HSPaginatedResponse, type HSSearchBody } from "../hubspot.js";
import { asError, asText, fmtDate } from "../format.js";

const DEFAULT_PROPERTIES = [
  "firstname",
  "lastname",
  "email",
  "phone",
  "company",
  "jobtitle",
  "lifecyclestage",
  "hs_lead_status",
  "hubspot_owner_id",
  "createdate",
  "lastmodifieddate",
];

function formatContact(c: HSObject): Record<string, unknown> {
  const p = c.properties;
  return {
    id: c.id,
    name: [p.firstname, p.lastname].filter(Boolean).join(" ") || null,
    email: p.email ?? null,
    company: p.company ?? null,
    jobtitle: p.jobtitle ?? null,
    lifecyclestage: p.lifecyclestage ?? null,
    lead_status: p.hs_lead_status ?? null,
    owner_id: p.hubspot_owner_id ?? null,
    phone: p.phone ?? null,
    created: fmtDate(p.createdate),
    updated: fmtDate(p.lastmodifieddate),
  };
}

export function registerContactTools(server: McpServer, hs: HubSpotClient) {
  server.tool(
    "search_contacts",
    "Search HubSpot contacts by free-text query (name, email, company) or property filter. Returns up to `limit` matches.",
    {
      query: z.string().optional().describe("Free-text search across name, email, company"),
      lifecyclestage: z
        .string()
        .optional()
        .describe("Exact match on lifecyclestage (e.g. 'lead', 'marketingqualifiedlead', 'customer')"),
      owner_id: z.string().optional().describe("HubSpot owner ID to filter by"),
      limit: z.number().int().min(1).max(100).default(10),
    },
    async ({ query, lifecyclestage, owner_id, limit }) => {
      try {
        const body: HSSearchBody = {
          query,
          properties: DEFAULT_PROPERTIES,
          limit,
        };
        const filters = [];
        if (lifecyclestage) filters.push({ propertyName: "lifecyclestage", operator: "EQ" as const, value: lifecyclestage });
        if (owner_id) filters.push({ propertyName: "hubspot_owner_id", operator: "EQ" as const, value: owner_id });
        if (filters.length) body.filterGroups = [{ filters }];

        const res = await hs.post<HSPaginatedResponse<HSObject>>(
          "/crm/v3/objects/contacts/search",
          body
        );
        return asText({
          total: res.total,
          returned: res.results.length,
          contacts: res.results.map(formatContact),
        });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );

  server.tool(
    "get_contact",
    "Fetch a single contact by HubSpot ID or email. Returns full property set plus a compact summary.",
    {
      id_or_email: z.string().describe("Either the numeric HubSpot contact ID or the contact's email address"),
      properties: z
        .array(z.string())
        .optional()
        .describe("Extra property names to retrieve beyond the defaults"),
    },
    async ({ id_or_email, properties }) => {
      try {
        const isEmail = id_or_email.includes("@");
        const path = isEmail
          ? `/crm/v3/objects/contacts/${encodeURIComponent(id_or_email)}`
          : `/crm/v3/objects/contacts/${encodeURIComponent(id_or_email)}`;
        const query: Record<string, string> = {
          properties: [...DEFAULT_PROPERTIES, ...(properties ?? [])].join(","),
        };
        if (isEmail) query.idProperty = "email";
        const res = await hs.get<HSObject>(path, query);
        return asText({ summary: formatContact(res), all_properties: res.properties });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );
}
