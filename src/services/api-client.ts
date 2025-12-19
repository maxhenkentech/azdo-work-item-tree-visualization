declare const VSS: any;

export interface WorkItemRelation {
  rel?: string;
  url?: string;
}

export interface WorkItemLinks {
  html?: { href?: string };
}

export interface WorkItem {
  id?: number;
  fields?: Record<string, any>;
  relations?: WorkItemRelation[];
  _links?: WorkItemLinks;
}

export interface WorkItemType {
  name: string;
  color?: string;
  icon?: {
    id?: string;
    url?: string;
  };
}

export interface WorkItemTypeState {
  name: string;
  color: string;
  category?: string;
}

export interface WorkItemTypeDetails {
  name: string;
  color?: string;
  states?: WorkItemTypeState[];
}

export interface QueryHierarchyItem {
  id?: string;
  name?: string;
  isFolder?: boolean;
  children?: QueryHierarchyItem[];
}

export enum QueryExpand {
  None = 0,
  Wiql = 1
}

/**
 * API client for Azure DevOps Work Item Tracking
 */
export class WorkItemApiClient {
  private projectName: string = "";
  private projectId: string = "";
  private collectionUri: string = "";
  private accessToken: string = "";
  private debugEnabled: boolean = false;

  private computeDebugEnabled(): boolean {
    try {
      const fromStorage = typeof window !== "undefined" && window.localStorage
        ? window.localStorage.getItem("witree.debug")
        : null;
      const fromQuery = typeof window !== "undefined" && window.location
        ? new URLSearchParams(window.location.search).get("debug")
        : null;
      return fromStorage === "1" || fromQuery === "1";
    } catch {
      return false;
    }
  }

  private debug(...args: any[]): void {
    if (this.debugEnabled) {
      console.log("[API Client][Debug]", ...args);
    }
  }

  /**
   * Initialize the API client
   */
  async initialize(): Promise<void> {
    console.log('[API Client] Starting initialization...');
    this.debugEnabled = this.computeDebugEnabled();
    this.debug("Debug logging enabled");
    await new Promise<void>((resolve) => VSS.ready(resolve));
    console.log('[API Client] VSS ready');

    const webContext = VSS.getWebContext();
    const project = webContext?.project;
    const collection = webContext?.collection;

    if (!project?.name) {
      throw new Error("Unable to get project context (missing project name)");
    }

    this.projectName = project.name;
    this.projectId = project.id || "";
    this.collectionUri = collection?.uri || "";

    // Access token (widget token) for REST calls
    const tokenObj = await new Promise<any>((resolve, reject) => {
      VSS.getAccessToken().then(resolve, reject);
    });
    this.accessToken = tokenObj?.token;

    if (!this.accessToken) {
      throw new Error("Unable to get access token");
    }

    console.log('[API Client] Project context set:', { id: this.projectId, name: this.projectName });
    this.debug("initialize complete", {
      projectName: this.projectName,
      projectId: this.projectId,
      collectionUri: this.collectionUri
    });
  }

  /**
   * Get work items by IDs
   * @param ids Array of work item IDs
   * @param expand Optional expand parameter (None, Relations, Fields, Links, All)
   * @returns Array of work items
   */
  async getWorkItems(
    ids: number[],
    expand?: any
  ): Promise<WorkItem[]> {
    if (!this.accessToken) {
      throw new Error("API client not initialized. Call initialize() first.");
    }

    if (ids.length === 0) {
      return [];
    }

    this.debug("getWorkItems", { idsCount: ids.length, expand, projectName: this.projectName });
    // Azure DevOps API supports up to 200 IDs per request
    const batchSize = 200;
    const batches: number[][] = [];

    for (let i = 0; i < ids.length; i += batchSize) {
      batches.push(ids.slice(i, i + batchSize));
    }

    const results = await Promise.all(
      batches.map(async (batch, idx) => {
        try {
          this.debug("getWorkItems batch", { idx, size: batch.length, first: batch[0], last: batch[batch.length - 1] });
          const includeRelations = expand === 1;
          const body: any = {
            ids: batch,
            $expand: includeRelations ? "relations" : "none"
          };

          // Some Azure DevOps environments reject `expand` + `fields` together.
          // Only filter fields when we are NOT expanding relations.
          if (!includeRelations) {
            body.fields = ["System.Title", "System.State", "System.WorkItemType", "System.AssignedTo"];
          }
          // Use batch API to avoid URL length issues
          const url = this.buildUrl(`/_apis/wit/workitemsbatch`, { "api-version": "7.1-preview.1" });
          const response = await this.fetchJson<{ value: WorkItem[] }>(url, {
            method: "POST",
            body: JSON.stringify(body)
          });
          return response.value || [];
        } catch (error) {
          console.error("[API Client] getWorkItems batch failed", { idx, size: batch.length, error });
          throw error;
        }
      })
    );

    return results.flat();
  }

  /**
   * Get a single work item with relations
   * @param id Work item ID
   * @returns Work item with relations
   */
  async getWorkItemWithRelations(id: number): Promise<WorkItem> {
    if (!this.accessToken) {
      throw new Error("API client not initialized. Call initialize() first.");
    }

    this.debug("getWorkItemWithRelations", { id, projectName: this.projectName });
    try {
      // Azure DevOps REST API does not allow combining `$expand` with `fields` on the single-item endpoint.
      // Use the batch API, which supports both.
      const url = this.buildUrl(`/_apis/wit/workitemsbatch`, { "api-version": "7.1-preview.1" });
      const body: any = {
        ids: [id],
        $expand: "relations"
      };
      const response = await this.fetchJson<{ value: WorkItem[] }>(url, {
        method: "POST",
        body: JSON.stringify(body)
      });
      const item = response.value?.[0];
      if (!item) {
        throw new Error(`Work item ${id} not found`);
      }
      return item;
    } catch (error) {
      console.error("[API Client] getWorkItemWithRelations failed", { id, projectName: this.projectName, error });
      throw error;
    }
  }

  /**
   * Get all work item types for the current project
   * @returns Array of work item types
   */
  async getWorkItemTypes(): Promise<WorkItemType[]> {
    if (!this.accessToken) {
      throw new Error("API client not initialized. Call initialize() first.");
    }

    const url = this.buildUrl(`/_apis/wit/workitemtypes`, { "api-version": "7.1-preview.2" });
    const response = await this.fetchJson<{ value: WorkItemType[] }>(url);
    return (response.value || []).slice().sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Get detailed information for a specific work item type, including states and colors
   * @param typeName Name of the work item type
   * @returns Work item type details including states with colors
   */
  async getWorkItemTypeDetails(typeName: string): Promise<WorkItemTypeDetails> {
    if (!this.accessToken) {
      throw new Error("API client not initialized. Call initialize() first.");
    }

    const encodedTypeName = encodeURIComponent(typeName);
    const url = this.buildUrl(`/_apis/wit/workitemtypes/${encodedTypeName}`, { "api-version": "7.1-preview.2" });
    const response = await this.fetchJson<WorkItemTypeDetails>(url);
    return response;
  }

  /**
   * Get all work item type colors as a map
   * @returns Map of work item type name to color (hex format)
   */
  async getWorkItemTypeColors(): Promise<Map<string, string>> {
    if (!this.accessToken) {
      throw new Error("API client not initialized. Call initialize() first.");
    }

    const types = await this.getWorkItemTypes();
    const colorMap = new Map<string, string>();

    for (const type of types) {
      if (type.color) {
        colorMap.set(type.name, type.color.startsWith('#') ? type.color : `#${type.color}`);
      }
    }

    return colorMap;
  }

  /**
   * Get all state colors for all work item types
   * @returns Map of "TypeName:StateName" to color (hex format)
   */
  async getAllStateColors(): Promise<Map<string, string>> {
    if (!this.accessToken) {
      throw new Error("API client not initialized. Call initialize() first.");
    }

    const types = await this.getWorkItemTypes();
    const stateColorMap = new Map<string, string>();

    // Fetch details for each type in parallel
    const details = await Promise.all(
      types.map(type => this.getWorkItemTypeDetails(type.name).catch(err => {
        console.warn(`[API Client] Failed to get details for type ${type.name}:`, err);
        return null;
      }))
    );

    details.forEach((detail, index) => {
      if (detail && detail.states) {
        const typeName = types[index].name;
        detail.states.forEach(state => {
          const key = `${typeName}:${state.name}`;
          const color = state.color?.startsWith('#') ? state.color : `#${state.color}`;
          stateColorMap.set(key, color);
        });
      }
    });

    return stateColorMap;
  }

  /**
   * Get all fields available for work items in the project
   * @returns Array of field definitions with name and referenceName
   */
  async getWorkItemFields(): Promise<Array<{ name: string; referenceName: string }>> {
    if (!this.accessToken) {
      throw new Error("API client not initialized. Call initialize() first.");
    }

    const url = this.buildUrl(`/_apis/wit/fields`, { "api-version": "7.1-preview.3" });
    const response = await this.fetchJson<{ value: Array<{ name: string; referenceName: string }> }>(url);
    return (response.value || [])
      .filter(f => f.name && f.referenceName)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Get shared queries for the project
   * @returns Array of query items
   */
  async getQueries(): Promise<QueryHierarchyItem[]> {
    if (!this.accessToken) {
      throw new Error("API client not initialized. Call initialize() first.");
    }

    console.log('[API Client] getQueries - starting');

    try {
      const url = this.buildUrl(`/_apis/wit/queries`, {
        "$depth": "2",
        "$expand": "wiql",
        "api-version": "7.1-preview.2"
      });
      const rootQueries = await this.fetchJson<QueryHierarchyItem[]>(url);
      console.log('[API Client] getQueries - got', rootQueries.length, 'root queries');

      const sharedQueriesFolder = rootQueries.find(q => q.name === "Shared Queries");
      console.log('[API Client] getQueries - sharedQueriesFolder:', sharedQueriesFolder ? 'found' : 'NOT FOUND');

      if (sharedQueriesFolder && sharedQueriesFolder.children) {
        const flattened = this.flattenQueries(sharedQueriesFolder.children);
        console.log('[API Client] getQueries - returning', flattened.length, 'queries');
        return flattened;
      }

      console.log('[API Client] getQueries - no shared queries found, returning empty array');
      return [];
    } catch (error) {
      console.error('[API Client] getQueries - ERROR:', error);
      throw error;
    }
  }

  /**
   * Flatten query hierarchy to list of executable queries
   */
  private flattenQueries(items: QueryHierarchyItem[]): QueryHierarchyItem[] {
    let result: QueryHierarchyItem[] = [];

    for (const item of items) {
      if (item.isFolder) {
        if (item.children) {
          result = result.concat(this.flattenQueries(item.children));
        }
      } else {
        result.push(item);
      }
    }

    return result;
  }

  /**
   * Execute a stored query and get Work Item IDs
   * @param queryId ID of the query to execute
   * @returns Array of work item IDs
   */
  async getQueryResults(queryId: string): Promise<number[]> {
    if (!this.accessToken) {
      throw new Error("API client not initialized. Call initialize() first.");
    }

    console.log('[API Client] Executing query:', queryId);

    try {
      const url = this.buildUrl(`/_apis/wit/wiql/${queryId}`, {
        "api-version": "7.1-preview.2"
      });
      const result = await this.fetchJson<any>(url);

      // Handle both flat and tree queries
      let ids: number[] = [];

      if (result.workItems) {
        // Flat query
        ids = result.workItems.map((wi: { id: number }) => wi.id);
      } else if (result.workItemRelations) {
        // Tree/One-hop query - collect all unique IDs (targets)
        // Note: For tree visualizations, we typically want the top-level items or all items
        // depending on how we reconstruct. For now, let's collect all unique IDs found.
        const idSet = new Set<number>();
        result.workItemRelations.forEach((rel: any) => {
          if (rel.target) idSet.add(rel.target.id);
          if (rel.source) idSet.add(rel.source.id);
        });
        ids = Array.from(idSet);
      }

      console.log('[API Client] Query returned', ids.length, 'items');
      return ids;
    } catch (error) {
      console.error('[API Client] Query execution failed:', error);
      throw error;
    }
  }

  /**
   * Get project name
   */
  getProjectName(): string {
    return this.projectName;
  }

  /**
   * Get project id (GUID)
   */
  getProjectId(): string {
    return this.projectId;
  }

  /**
   * Build a web URL to open a work item in Azure DevOps.
   */
  getWorkItemHtmlUrl(workItemId: number): string {
    return this.buildUrl(`/_workitems/edit/${workItemId}`);
  }

  private buildUrl(path: string, query: Record<string, string> = {}): string {
    // Prefer the collection uri from web context (works for both cloud and server)
    const base = this.collectionUri || "";
    if (!base) {
      throw new Error("Missing collection URI");
    }
    const normalizedBase = base.endsWith("/") ? base.slice(0, -1) : base;
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const projectSegment = encodeURIComponent(this.projectName);

    const url = new URL(`${normalizedBase}/${projectSegment}${normalizedPath}`);
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }
    return url.toString();
  }

  private async fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(url, {
      ...init,
      headers: {
        ...(init.headers || {}),
        "Authorization": `Bearer ${this.accessToken}`,
        "Content-Type": "application/json"
      }
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`HTTP ${response.status} ${response.statusText} for ${url}${text ? `\n${text}` : ""}`);
    }

    return await response.json();
  }
}
