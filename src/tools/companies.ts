import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type HubSpotClient, type HSObject, type HSPaginatedResponse, type HSSearchBody } from "../hubspot.js";
import { asError, asText, fmtDate } from "../format.js";

const COMPANY_PROPERTIES = [
  "name",
  "domain",
  "industry",
  "city",
  "state",
  "country",
  "numberofemployees",
  "annualrevenue",
  "lifecyclestage",
  "hubspot_owner_id",
  "createdate",
  "hs_lastmodifieddate",
];

function formatCompany(c: HSObject) {
  const p = c.properties;
  return {
    id: c.id,
    name: p.name ?? null,
    domain: p.domain ?? null,
    industry: p.industry ?? null,
    location: [p.city, p.state, p.country].filter(Boolean).join(", ") || null,
    employees: p.numberofemployees ?? null,
    annual_revenue: p.annualrevenue ?? null,
    lifecyclestage: p.lifecyclestage ?? null,
    owner_id: p.hubspot_owner_id ?? null,
    updated: fmtDate(p.hs_lastmodifieddate),
  };
}

export function registerCompanyTools(server: McpServer, hs: HubSpotClient) {
  server.tool(
    "search_companies",
    "Search HubSpot companies by name or domain.",
    {
      query: z.string().optional(),
      domain: z.string().optional().describe("Exact domain match, e.g. 'acme.com'"),
      limit: z.number().int().min(1).max(100).default(10),
    },
    async ({ query, domain, limit }) => {
      try {
        const body: HSSearchBody = { query, properties: COMPANY_PROPERTIES, limit };
        if (domain) {
          body.filterGroups = [
            { filters: [{ propertyName: "domain", operator: "EQ", value: domain }] },
          ];
        }
        const res = await hs.post<HSPaginatedResponse<HSObject>>("/crm/v3/objects/companies/search", body);
        return asText({
          total: res.total,
          returned: res.results.length,
          companies: res.results.map(formatCompany),
        });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );

  server.tool(
    "get_company",
    "Fetch a single company by HubSpot ID, with all properties.",
    {
      id: z.string(),
      properties: z.array(z.string()).optional(),
    },
    async ({ id, properties }) => {
      try {
        const res = await hs.get<HSObject>(`/crm/v3/objects/companies/${encodeURIComponent(id)}`, {
          properties: [...COMPANY_PROPERTIES, ...(properties ?? [])].join(","),
        });
        return asText({ summary: formatCompany(res), all_properties: res.properties });
      } catch (err) {
        return asError(err instanceof Error ? err.message : String(err));
      }
    }
  );
}
