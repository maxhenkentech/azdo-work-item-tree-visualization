/**
 * Settings for the Work Item Tree widget
 */
export interface WidgetSettings {
  /**
   * The ID of the root work item to visualize
   */
  workItemId: number;

  /**
   * Maximum depth of the tree to display (1-5)
   */
  maxDepth: number;

  /**
   * If non-empty, only these work item types are included in the tree.
   */
  includedWorkItemTypes: string[];

  /**
   * Tree layout orientation: 'vertical' (top-to-bottom) or 'horizontal' (left-to-right)
   */
  treeOrientation: 'vertical' | 'horizontal';

  /**
   * Field reference names to display in hover callout (max 5)
   */
  calloutFields: string[];

  /**
   * Field reference names to display in the node itself (max 3)
   */
  nodeDisplayFields: string[];

  /**
   * If true, non-closed items are highlighted with dashed border/lines
   */
  highlightNonClosed: boolean;

  /**
   * Canvas background color (hex color)
   */
  canvasBackgroundColor: string;
}

/**
 * Default settings for the widget
 */
export const defaultSettings: WidgetSettings = {
  workItemId: 0,
  maxDepth: 3,
  includedWorkItemTypes: [],
  treeOrientation: 'vertical',
  calloutFields: [],
  nodeDisplayFields: ['System.State', 'System.AssignedTo'],
  highlightNonClosed: false,
  canvasBackgroundColor: '#ffffff'
};
