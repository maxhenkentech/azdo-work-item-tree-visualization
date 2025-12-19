/**
 * Work item node interface for tree visualization
 */
export interface WorkItemNode {
  /**
   * Work item ID
   */
  id: number;

  /**
   * Work item title
   */
  title: string;

  /**
   * Work item type (e.g., "Epic", "Feature", "User Story", "Task", "Bug")
   */
  type: string;

  /**
   * Work item state (e.g., "New", "Active", "Resolved", "Closed")
   */
  state: string;

  /**
   * Assigned to (user display name)
   */
  assignedTo?: string;

  /**
   * Child work items
   */
  children: WorkItemNode[];

  /**
   * Parent work item (for reference, not serialized in JSON)
   */
  parent?: WorkItemNode;

  /**
   * Current depth level in the tree (0 = root)
   */
  level: number;

  /**
   * Work item URL for opening in Azure DevOps
   */
  url: string;

  /**
   * Additional field values for callout display
   */
  fields?: Record<string, any>;

  /**
   * Raw relation links from the API (for debugging)
   */
  _links?: any;
}

/**
 * Virtual root node for holding multiple root work items
 */
export interface VirtualRootNode extends WorkItemNode {
  id: -1;
  title: "All Items";
  type: "Virtual Root";
  isVirtual: true;
}
