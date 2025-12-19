declare const VSS: any;
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { WorkItemApiClient } from "../services/api-client";
import { WorkItemService } from "../services/work-item-service";
import { TreeVisualizerReact } from "./tree-visualizer-react";
import { WidgetSettings, defaultSettings } from "../models/widget-settings";
import { WorkItemNode } from "../models/work-item-node";
import "./widget.scss";

// Initialize legacy VSS SDK (vss-web-extension-sdk)
VSS.init({
  explicitNotifyLoaded: true,
  usePlatformStyles: true
});

/**
 * Work Item Tree Widget with React Flow
 */
class WorkItemTreeWidget {
  private root: Root | null = null;
  private apiClient: WorkItemApiClient | null = null;
  private workItemService: WorkItemService | null = null;
  private currentSettings: WidgetSettings = defaultSettings;
  private currentData: WorkItemNode[] = [];
  private debugEnabled: boolean = false;
  private widgetHelpers: any;
  private typeColors: Map<string, string> | null = null;
  private stateColors: Map<string, string> | null = null;

  constructor(widgetHelpers: any) {
    this.widgetHelpers = widgetHelpers;
  }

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
      console.log("[Widget][Debug]", ...args);
    }
  }

  private debugGroup(title: string, fn: () => void): void {
    if (!this.debugEnabled) return;
    console.groupCollapsed(title);
    try {
      fn();
    } finally {
      console.groupEnd();
    }
  }

  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
    let timeoutHandle: number | undefined;
    const timeoutPromise = new Promise<T>((_, reject) => {
      timeoutHandle = window.setTimeout(() => {
        reject(new Error(`${label} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      if (timeoutHandle !== undefined) {
        window.clearTimeout(timeoutHandle);
      }
    }
  }

  /**
   * Initialize and load the widget
   */
  async load(widgetSettings: any): Promise<any> {
    try {
      // Keep version log in sync with manifest for troubleshooting
      console.log('[Widget] Work Item Tree Visualization v1.0.63 (React Flow)');
      console.log('[Widget] Starting load...', widgetSettings);

      this.debugEnabled = this.computeDebugEnabled();
      if (this.debugEnabled) {
        console.log("[Widget][Debug] Debug logging enabled (witree.debug=1 or ?debug=1)");
      }

      // Parse settings
      this.currentSettings = this.parseSettings(widgetSettings);
      console.log('[Widget] Settings parsed:', this.currentSettings);
      this.debugGroup("[Widget][Debug] Settings raw", () => {
        this.debug("widgetSettings.customSettings.data:", widgetSettings?.customSettings?.data);
      });

      // Show loading state
      this.showLoading();

      // Initialize API client
      console.log('[Widget] Initializing API client...');
      this.apiClient = new WorkItemApiClient();
      console.time("[Widget] apiClient.initialize");
      await this.apiClient.initialize();
      console.timeEnd("[Widget] apiClient.initialize");
      console.log('[Widget] API client initialized');
      this.debug("Project context:", {
        name: this.apiClient.getProjectName(),
        id: this.apiClient.getProjectId()
      });

      // Initialize work item service
      this.workItemService = new WorkItemService(this.apiClient);
      console.log('[Widget] Work item service initialized');

      // Load dynamic colors from Azure DevOps
      console.log('[Widget] Loading dynamic colors...');
      await this.loadDynamicColors();
      console.log('[Widget] Dynamic colors loaded');

      // Initialize React root
      const container = document.getElementById("tree-visualization");
      if (!container) {
        throw new Error("Tree visualization container not found");
      }

      if (!this.root) {
        this.root = createRoot(container);
      }

      console.log('[Widget] React root initialized');
      this.debug("React container:", {
        id: container.id,
        clientWidth: container.clientWidth,
        clientHeight: container.clientHeight
      });

      // Fetch and render tree
      console.log('[Widget] Loading and rendering tree...');
      console.time("[Widget] loadAndRenderTree");
      await this.loadAndRenderTree();
      console.timeEnd("[Widget] loadAndRenderTree");
      console.log('[Widget] Tree loaded and rendered');

      // Setup resize handler
      window.addEventListener("resize", () => this.handleResize());

      this.hideLoading();

      console.log('[Widget] Load complete!');

      // Return success status (expected by dashboards host)
      return this.widgetHelpers?.WidgetStatusHelper?.Success
        ? this.widgetHelpers.WidgetStatusHelper.Success()
        : { success: true };

    } catch (error) {
      console.error("[Widget] LOAD ERROR:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to load widget";
      this.showError(errorMessage);
      return this.widgetHelpers?.WidgetStatusHelper?.Failure
        ? this.widgetHelpers.WidgetStatusHelper.Failure(errorMessage)
        : { success: false, message: errorMessage };
    }
  }

  /**
   * Reload the widget with new settings
   */
  async reload(widgetSettings: any): Promise<any> {
    try {
      this.currentSettings = this.parseSettings(widgetSettings);
      this.showLoading();

      // If services aren't initialized, fall back to full load
      if (!this.apiClient || !this.workItemService || !this.root) {
        return this.load(widgetSettings);
      }

      // Clear cache to ensure fresh data
      this.workItemService.clearCache();

      // Reload tree
      await this.loadAndRenderTree();

      this.hideLoading();

      return this.widgetHelpers?.WidgetStatusHelper?.Success
        ? this.widgetHelpers.WidgetStatusHelper.Success()
        : { success: true };
    } catch (error) {
      console.error("Widget reload error:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to reload widget";
      this.showError(errorMessage);
      return this.widgetHelpers?.WidgetStatusHelper?.Failure
        ? this.widgetHelpers.WidgetStatusHelper.Failure(errorMessage)
        : { success: false, message: errorMessage };
    }
  }

  /**
   * Render the React component
   */
  private renderReactComponent(): void {
    if (!this.root) return;

    this.root.render(
      <TreeVisualizerReact
        data={this.currentData}
        onNodeClick={(node) => this.handleNodeClick(node)}
        onTitleClick={(node) => this.handleTitleClick(node)}
        orientation={this.currentSettings.treeOrientation}
        calloutFields={this.currentSettings.calloutFields}
        nodeDisplayFields={this.currentSettings.nodeDisplayFields}
        highlightNonClosed={this.currentSettings.highlightNonClosed}
        canvasBackgroundColor={this.currentSettings.canvasBackgroundColor}
        typeColors={this.typeColors || undefined}
        stateColors={this.stateColors || undefined}
      />
    );
  }

  /**
   * Load and render the work item tree
   */
  private async loadAndRenderTree(): Promise<void> {
    if (!this.workItemService) {
      throw new Error("Services not initialized");
    }

    const { workItemId, maxDepth, includedWorkItemTypes } = this.currentSettings;
    console.log('[Widget] loadAndRenderTree - workItemId:', workItemId, 'maxDepth:', maxDepth);

    if (!workItemId || workItemId === 0) {
      console.log('[Widget] No work item ID provided, rendering empty tree');
      this.currentData = [];
      this.renderReactComponent();
      return;
    }

    // Fetch work item tree starting from the specified work item
    console.log('[Widget] Calling expandNode...');
    console.time("[Widget] workItemService.expandNode");

    const startedAt = Date.now();
    const waitLogHandle = window.setInterval(() => {
      const elapsedMs = Date.now() - startedAt;
      console.warn(`[Widget] expandNode still waiting... ${elapsedMs}ms elapsed (workItemId=${workItemId})`);
    }, 3000);

    let rootNode: WorkItemNode;
    try {
      rootNode = await this.withTimeout(
        this.workItemService.expandNode(workItemId, maxDepth, includedWorkItemTypes, this.currentSettings.calloutFields, this.currentSettings.nodeDisplayFields),
        20000,
        "expandNode"
      );
    } finally {
      window.clearInterval(waitLogHandle);
      console.timeEnd("[Widget] workItemService.expandNode");
    }

    console.log('[Widget] Got root node:', rootNode ? rootNode.id : 'null');

    this.debugGroup("[Widget][Debug] Root node summary", () => {
      if (!rootNode) {
        this.debug("rootNode is null/undefined");
        return;
      }
      this.debug({
        id: rootNode.id,
        type: rootNode.type,
        state: rootNode.state,
        title: rootNode.title,
        directChildren: rootNode.children?.length ?? 0
      });
    });

    // Update data and render
    console.log('[Widget] Calling React render...');
    this.currentData = rootNode ? [rootNode] : [];
    this.debug("Rendering tree roots:", this.currentData.map(n => ({ id: n.id, children: n.children?.length ?? 0 })));
    this.renderReactComponent();
    console.log('[Widget] React render complete');
  }

  /**
   * Handle node click (recenter)
   */
  private async handleNodeClick(node: WorkItemNode): Promise<void> {
    try {
      this.showLoading();

      if (!this.workItemService) {
        throw new Error("Services not initialized");
      }

      const includedWorkItemTypes = this.currentSettings.includedWorkItemTypes || [];

      // Expand node and focus on it
      const focusedTree = await this.workItemService.expandNode(
        node.id,
        this.currentSettings.maxDepth,
        includedWorkItemTypes,
        this.currentSettings.calloutFields,
        this.currentSettings.nodeDisplayFields
      );

      // Always keep parent visible (if any) so the user can navigate back up
      const parent = node.parent;
      if (parent) {
        const parentWrapper: WorkItemNode = {
          ...parent,
          parent: parent.parent,
          children: [focusedTree],
          level: 0
        };
        focusedTree.parent = parentWrapper;
        this.rebaseLevels(focusedTree, 1);
        this.currentData = [parentWrapper];
      } else {
        this.currentData = [focusedTree];
      }

      this.renderReactComponent();
      this.hideLoading();
    } catch (error) {
      console.error("Error recentering tree:", error);
      this.showError("Failed to recenter tree");
      this.hideLoading();
    }
  }

  private rebaseLevels(root: WorkItemNode, startLevel: number): void {
    const stack: Array<{ node: WorkItemNode; level: number }> = [{ node: root, level: startLevel }];
    while (stack.length) {
      const { node, level } = stack.pop()!;
      node.level = level;
      if (node.children && node.children.length) {
        for (const child of node.children) {
          stack.push({ node: child, level: level + 1 });
        }
      }
    }
  }

  /**
   * Handle title click (open work item)
   */
  private async handleTitleClick(node: WorkItemNode): Promise<void> {
    const url = node.url || (this.apiClient ? this.apiClient.getWorkItemHtmlUrl(node.id) : "");
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  /**
   * Handle resize
   */
  private handleResize(): void {
    // React Flow handles resize automatically
    console.log('[Widget] Window resized');
  }

  /**
   * Parse widget settings
   */
  private parseSettings(widgetSettings: any): WidgetSettings {
    try {
      const customSettings = widgetSettings?.customSettings?.data;
      if (customSettings) {
        const parsed = JSON.parse(customSettings);
        return {
          workItemId: parsed.workItemId || 0,
          maxDepth: parsed.maxDepth || 3,
          includedWorkItemTypes: Array.isArray(parsed.includedWorkItemTypes)
            ? parsed.includedWorkItemTypes.filter((x: any) => typeof x === "string")
            : [],
          treeOrientation: parsed.treeOrientation === 'horizontal' ? 'horizontal' : 'vertical',
          calloutFields: Array.isArray(parsed.calloutFields)
            ? parsed.calloutFields.filter((x: any) => typeof x === "string").slice(0, 5)
            : [],
          nodeDisplayFields: Array.isArray(parsed.nodeDisplayFields)
            ? parsed.nodeDisplayFields.filter((x: any) => typeof x === "string").slice(0, 3)
            : defaultSettings.nodeDisplayFields,
          highlightNonClosed: !!parsed.highlightNonClosed,
          canvasBackgroundColor: typeof parsed.canvasBackgroundColor === 'string' && parsed.canvasBackgroundColor.match(/^#[0-9A-Fa-f]{6}$/)
            ? parsed.canvasBackgroundColor
            : defaultSettings.canvasBackgroundColor
        };
      }
    } catch (error) {
      console.warn("[Widget] Failed to parse settings, using defaults:", error);
    }
    return { ...defaultSettings };
  }

  /**
   * Load dynamic colors from Azure DevOps configuration
   */
  private async loadDynamicColors(): Promise<void> {
    if (!this.apiClient) {
      console.warn('[Widget] API client not initialized, skipping color load');
      return;
    }

    try {
      // Load colors in parallel
      const [typeColors, stateColors] = await Promise.all([
        this.apiClient.getWorkItemTypeColors().catch(err => {
          console.warn('[Widget] Failed to load type colors:', err);
          return new Map<string, string>();
        }),
        this.apiClient.getAllStateColors().catch(err => {
          console.warn('[Widget] Failed to load state colors:', err);
          return new Map<string, string>();
        })
      ]);

      this.typeColors = typeColors;
      this.stateColors = stateColors;

      this.debug('Loaded dynamic colors', {
        typeColorCount: typeColors.size,
        stateColorCount: stateColors.size
      });
    } catch (error) {
      console.warn('[Widget] Error loading dynamic colors:', error);
      // Continue with default colors
    }
  }

  /**
   * Show loading indicator
   */
  private showLoading(): void {
    const loading = document.getElementById("loading");
    const tree = document.getElementById("tree-visualization");
    const error = document.getElementById("error");

    if (loading) loading.style.display = "flex";
    if (tree) tree.style.display = "none";
    if (error) error.style.display = "none";
  }

  /**
   * Hide loading indicator
   */
  private hideLoading(): void {
    const loading = document.getElementById("loading");
    const tree = document.getElementById("tree-visualization");

    if (loading) loading.style.display = "none";
    if (tree) tree.style.display = "block";
  }

  /**
   * Show error message
   */
  private showError(message: string): void {
    const error = document.getElementById("error");
    const errorText = document.getElementById("error-text");
    const loading = document.getElementById("loading");
    const tree = document.getElementById("tree-visualization");

    if (error) error.style.display = "flex";
    if (errorText) errorText.textContent = message;
    if (loading) loading.style.display = "none";
    if (tree) tree.style.display = "none";
  }
}

// Register widget using legacy WidgetHelpers pattern
VSS.require(["TFS/Dashboards/WidgetHelpers"], (WidgetHelpers: any) => {
  try {
    const widget = new WorkItemTreeWidget(WidgetHelpers);

    VSS.register("work-item-tree-widget", () => {
      return {
        load: (widgetSettings: any) => widget.load(widgetSettings),
        reload: (widgetSettings: any) => widget.reload(widgetSettings)
      };
    });

    VSS.notifyLoadSucceeded();
  } catch (e) {
    console.error("[Widget] Failed to register widget", e);
    const safeErr = e instanceof Error ? e : new Error(String(e));
    VSS.notifyLoadFailed(safeErr);
  }
});
