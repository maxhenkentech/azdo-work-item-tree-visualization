import { WorkItemApiClient } from "./api-client";
import { WorkItemNode } from "../models/work-item-node";
import type { WorkItem } from "./api-client";

/**
 * Service for work item operations and tree building
 */
export class WorkItemService {
  private apiClient: WorkItemApiClient;
  private cache: Map<number, WorkItem>;
  private cacheTimestamp: number;
  private cacheTTL: number = 300000; // 5 minutes

  private cacheHits: number = 0;
  private cacheMisses: number = 0;
  private fetches: number = 0;

  constructor(apiClient: WorkItemApiClient) {
    this.apiClient = apiClient;
    this.cache = new Map();
    this.cacheTimestamp = Date.now();
  }

  private isDebugEnabled(): boolean {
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
    if (this.isDebugEnabled()) {
      console.log("[WorkItemService][Debug]", ...args);
    }
  }

  private countNodes(root: WorkItemNode | null | undefined): number {
    if (!root) return 0;
    let count = 0;
    const stack: WorkItemNode[] = [root];
    while (stack.length > 0) {
      const node = stack.pop()!;
      count++;
      if (node.children && node.children.length) {
        for (const child of node.children) stack.push(child);
      }
    }
    return count;
  }

  /**
   * Get available work item types for the current project
   */
  async getAvailableWorkItemTypes(): Promise<string[]> {
    const types = await this.apiClient.getWorkItemTypes();
    return types.map(t => t.name).sort();
  }

  /**
   * Build work item tree from selected types
   * @param workItemTypes Array of work item types to include
   * @param maxDepth Maximum depth of the tree
   * @returns Array of root work item nodes
   */
  /**
   * Build work item tree from a shared query
   * @param queryId ID of the query to execute
   * @param maxDepth Maximum depth of the tree
   * @returns Array of root work item nodes
   */
  async buildWorkItemTreeByQuery(
    queryId: string,
    maxDepth: number
  ): Promise<WorkItemNode[]> {
    console.log('[WorkItemService] Building tree for query:', queryId, 'maxDepth:', maxDepth);

    // Get all work item IDs from the query
    console.log('[WorkItemService] Fetching query results...');
    const workItemIds = await this.apiClient.getQueryResults(queryId);
    console.log('[WorkItemService] Found', workItemIds.length, 'work items');

    if (workItemIds.length === 0) {
      console.log('[WorkItemService] No work items found, returning empty array');
      return [];
    }

    // Fetch work items with relations (Top 200 chunking handled by API client)
    console.log('[WorkItemService] Fetching work items with relations...');
    const workItems = await this.apiClient.getWorkItems(
      workItemIds,
      1 // WorkItemExpand.Relations
    );
    console.log('[WorkItemService] Fetched', workItems.length, 'work items with relations');

    // Build a map for quick lookup
    const workItemMap = new Map<number, WorkItem>();
    workItems.forEach(wi => workItemMap.set(wi.id!, wi));
    console.log('[WorkItemService] Built work item map with', workItemMap.size, 'items');

    // Identify root items (items with no parent or parent not in the result set)
    console.log('[WorkItemService] Identifying root items...');
    const rootItems: WorkItem[] = [];

    workItems.forEach(wi => {
      // Check if parent exists
      const parentRel = wi.relations?.find(rel =>
        rel.rel === "System.LinkTypes.Hierarchy-Reverse"
      );

      if (!parentRel) {
        // No parent, definitely a root
        rootItems.push(wi);
      } else {
        const parentId = this.extractIdFromUrl(parentRel.url!);

        // If parent is NOT in our map (i.e. not in the query result), treat this as a root
        if (!workItemMap.has(parentId)) {
          rootItems.push(wi);
        }
      }
    });

    console.log('[WorkItemService] Found', rootItems.length, 'root items');

    // Build tree for each root
    const visited = new Set<number>();
    console.log('[WorkItemService] Building trees recursively...');

    // For query-based trees, we generally want to show children that are ALSO in the query result (strict mode)
    // or we can allow fetching missing children.
    // Given the widget contract ("Visualization of work item hierarchies"), if a user queries "My Epics", 
    // they usually expect to see the full tree under those Epics even if the children aren't "Mine".
    // HOWEVER, `api-client` implementation of `getQueryResults` for Tree queries collects ALL nodes (source and target).
    // So if it's a Tree Query, we have all nodes.
    // If it's a Flat Query, we have only the matches.

    // Choice: We will allow fetching missing children to ensure the tree is complete up to maxDepth
    // This provides the best "Visualization" experience.

    const trees = await Promise.all(
      rootItems.map(root =>
        this.buildNodeRecursive(root, 0, maxDepth, workItemMap, visited, null)
      )
    );

    console.log('[WorkItemService] Built', trees.length, 'trees');
    const filteredTrees = trees.filter(Boolean) as WorkItemNode[];
    console.log('[WorkItemService] Returning', filteredTrees.length, 'filtered trees');
    return filteredTrees;
  }

  /**
   * Expand a specific work item as root and build its tree
   * @param workItemId Work item ID to use as root
   * @param maxDepth Maximum depth of the tree
   * @returns Work item node tree
   */
  async expandNode(
    workItemId: number,
    maxDepth: number,
    includedWorkItemTypes: string[] = [],
    calloutFields: string[] = [],
    nodeDisplayFields: string[] = []
  ): Promise<WorkItemNode> {
    const includeSet = (includedWorkItemTypes || []).length > 0
      ? new Set(includedWorkItemTypes)
      : null;

    this.debug("expandNode start", {
      workItemId,
      maxDepth,
      projectName: this.apiClient.getProjectName(),
      includedWorkItemTypes: includeSet ? Array.from(includeSet) : "ALL"
    });

    // Fetch the work item with relations
    const workItem = await this.getCachedWorkItem(workItemId);

    const rootType = workItem.fields?.["System.WorkItemType"];
    if (includeSet && typeof rootType === "string" && !includeSet.has(rootType)) {
      throw new Error(`Root work item type '${rootType}' is excluded by the filter`);
    }

    this.debug("expandNode root work item fetched", {
      id: workItem.id,
      title: workItem.fields?.["System.Title"],
      type: workItem.fields?.["System.WorkItemType"],
      state: workItem.fields?.["System.State"],
      relations: workItem.relations?.length ?? 0
    });

    // Build tree with this as root
    const visited = new Set<number>();
    // Combine callout and display fields to fetch all needed fields
    const allFields = [...new Set([...calloutFields, ...nodeDisplayFields])];
    const node = await this.buildNodeRecursive(
      workItem,
      0,
      maxDepth,
      new Map([[workItemId, workItem]]),
      visited,
      includeSet,
      allFields
    );

    const rootNode = node!;
    this.debug("expandNode built tree", {
      rootId: rootNode?.id,
      totalNodes: this.countNodes(rootNode),
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      fetches: this.fetches
    });

    return rootNode;
  }

  /**
   * Build node tree recursively
   */
  private async buildNodeRecursive(
    workItem: WorkItem,
    level: number,
    maxDepth: number,
    workItemMap: Map<number, WorkItem>,
    visited: Set<number>,
    includeSet: Set<string> | null,
    calloutFields: string[] = []
  ): Promise<WorkItemNode | null> {
    // Prevent circular references
    if (visited.has(workItem.id!)) {
      return null;
    }
    visited.add(workItem.id!);

    const currentType = workItem.fields?.["System.WorkItemType"];
    if (includeSet && typeof currentType === "string" && !includeSet.has(currentType)) {
      return null;
    }

    // Create node
    const node: WorkItemNode = {
      id: workItem.id!,
      title: workItem.fields!["System.Title"],
      type: workItem.fields!["System.WorkItemType"],
      state: workItem.fields!["System.State"],
      assignedTo: workItem.fields!["System.AssignedTo"]?.displayName,
      children: [],
      level: level,
      url: workItem._links?.html?.href || this.apiClient.getWorkItemHtmlUrl(workItem.id!),
      fields: calloutFields.reduce((acc, field) => {
        if (workItem.fields && workItem.fields[field] !== undefined) {
          acc[field] = workItem.fields[field];
        }
        return acc;
      }, {} as Record<string, any>)
    };

    // Stop at max depth
    if (level >= maxDepth) {
      return node;
    }

    // Find child relations (Hierarchy-Forward = children)
    const childRelations = workItem.relations?.filter(
      rel => rel.rel === "System.LinkTypes.Hierarchy-Forward"
    ) || [];

    if (childRelations.length === 0) {
      return node;
    }

    // Extract child IDs
    const childIds = childRelations.map(rel => this.extractIdFromUrl(rel.url!));

    // Fetch children (use cache and map)
    const children = await Promise.all(
      childIds.map(async id => {
        let child = workItemMap.get(id);
        if (!child) {
          child = await this.getCachedWorkItem(id);
          workItemMap.set(id, child);
        }
        return child;
      })
    );

    const filteredChildren = includeSet
      ? children.filter(c => {
        const t = c.fields?.["System.WorkItemType"];
        return typeof t === "string" && includeSet.has(t);
      })
      : children;

    // Recursively build child trees
    node.children = (await Promise.all(
      filteredChildren.map(child =>
        this.buildNodeRecursive(child, level + 1, maxDepth, workItemMap, visited, includeSet, calloutFields)
      )
    )).filter(Boolean) as WorkItemNode[];

    // Set parent pointers for upward navigation
    for (const childNode of node.children) {
      childNode.parent = node;
    }

    return node;
  }

  /**
   * Get work item from cache or fetch from API
   */
  private async getCachedWorkItem(id: number): Promise<WorkItem> {
    // Check cache expiration
    if (Date.now() - this.cacheTimestamp > this.cacheTTL) {
      this.cache.clear();
      this.cacheTimestamp = Date.now();
    }

    // Return cached if available
    if (this.cache.has(id)) {
      this.cacheHits++;
      return this.cache.get(id)!;
    }

    this.cacheMisses++;

    // Fetch from API
    this.fetches++;
    this.debug("Fetching work item from API", { id });
    const workItem = await this.apiClient.getWorkItemWithRelations(id);
    this.cache.set(id, workItem);
    return workItem;
  }

  /**
   * Extract work item ID from URL
   */
  private extractIdFromUrl(url: string): number {
    const match = url.match(/\/(\d+)$/);
    if (match) {
      return parseInt(match[1], 10);
    }
    // Fallback: try to find any number in the URL
    const numbers = url.match(/\d+/g);
    if (numbers && numbers.length > 0) {
      return parseInt(numbers[numbers.length - 1], 10);
    }
    throw new Error(`Could not extract work item ID from URL: ${url}`);
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
    this.cacheTimestamp = Date.now();
  }
}
