// Minimal HubSpot API client.
// Uses native fetch (Node 18+). Wraps auth + JSON + error handling.

const BASE_URL = "https://api.hubapi.com";

export class HubSpotError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown, message: string) {
    super(message);
    this.status = status;
    this.body = body;
    this.name = "HubSpotError";
  }
}

export class HubSpotClient {
  private token: string;

  constructor(token: string) {
    if (!token) throw new Error("HUBSPOT_PRIVATE_APP_TOKEN is required");
    this.token = token;
  }

  private async request<T>(
    method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
    path: string,
    body?: unknown,
    query?: Record<string, string | number | undefined>
  ): Promise<T> {
    const url = new URL(BASE_URL + path);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
      }
    }
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    if (!res.ok) {
      const message =
        (parsed && typeof parsed === "object" && "message" in parsed
          ? String((parsed as { message: unknown }).message)
          : `HubSpot API ${method} ${path} failed`) + ` (HTTP ${res.status})`;
      throw new HubSpotError(res.status, parsed, message);
    }
    return parsed as T;
  }

  get<T>(path: string, query?: Record<string, string | number | undefined>) {
    return this.request<T>("GET", path, undefined, query);
  }
  post<T>(path: string, body?: unknown, query?: Record<string, string | number | undefined>) {
    return this.request<T>("POST", path, body, query);
  }
  patch<T>(path: string, body?: unknown) {
    return this.request<T>("PATCH", path, body);
  }
}

// --- Shared HubSpot response shapes (just the fields we use) ---

export type HSObject = {
  id: string;
  properties: Record<string, string | null>;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
};

export type HSPaginatedResponse<T> = {
  results: T[];
  paging?: { next?: { after: string } };
  total?: number;
};

export type HSSearchFilter = {
  propertyName: string;
  operator:
    | "EQ"
    | "NEQ"
    | "LT"
    | "LTE"
    | "GT"
    | "GTE"
    | "BETWEEN"
    | "IN"
    | "NOT_IN"
    | "HAS_PROPERTY"
    | "NOT_HAS_PROPERTY"
    | "CONTAINS_TOKEN"
    | "NOT_CONTAINS_TOKEN";
  value?: string | number;
  values?: (string | number)[];
  highValue?: string | number;
};

export type HSSearchBody = {
  query?: string;
  filterGroups?: { filters: HSSearchFilter[] }[];
  properties?: string[];
  limit?: number;
  after?: string;
  sorts?: { propertyName: string; direction: "ASCENDING" | "DESCENDING" }[];
};
