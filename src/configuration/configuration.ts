import { WidgetSettings, defaultSettings } from "../models/widget-settings";
declare const VSS: any;
import "./configuration.scss";
import { WorkItemApiClient } from "../services/api-client";
import { WorkItemService } from "../services/work-item-service";

// Initialize legacy VSS SDK (vss-web-extension-sdk)
console.log("[Configuration] Initializing SDK");
VSS.init({
  explicitNotifyLoaded: true,
  usePlatformStyles: true
});

/**
 * Work Item Tree Widget Configuration
 */
class WorkItemTreeConfiguration {
  private widgetConfigurationContext: any = null;
  private workItemIdInput: HTMLInputElement | null = null;
  private maxDepthInput: HTMLInputElement | null = null;
  private workItemTypesSelect: HTMLSelectElement | null = null;
  private treeOrientationSelect: HTMLSelectElement | null = null;
  private calloutFieldsSelect: HTMLSelectElement | null = null;
  private nodeDisplayFieldsSelect: HTMLSelectElement | null = null;
  private canvasBackgroundColorInput: HTMLInputElement | null = null;
  private highlightNonClosedCheckbox: HTMLInputElement | null = null;
  private widgetHelpers: any;

  constructor(widgetHelpers: any) {
    this.widgetHelpers = widgetHelpers;
    console.log("[Configuration] Constructor");
  }

  /**
   * Called when the configuration is loaded
   */
  async load(
    widgetSettings: any,
    widgetConfigurationContext: any
  ): Promise<any> {
    console.log("[Configuration] load() called");
    try {
      this.widgetConfigurationContext = widgetConfigurationContext;

      // Get DOM elements
      this.workItemIdInput = document.getElementById("work-item-id") as HTMLInputElement;
      this.maxDepthInput = document.getElementById("max-depth") as HTMLInputElement;
      this.workItemTypesSelect = document.getElementById("work-item-types") as HTMLSelectElement;
      this.treeOrientationSelect = document.getElementById("tree-orientation") as HTMLSelectElement;
      this.calloutFieldsSelect = document.getElementById("callout-fields") as HTMLSelectElement;
      this.nodeDisplayFieldsSelect = document.getElementById("node-display-fields") as HTMLSelectElement;
      this.canvasBackgroundColorInput = document.getElementById("canvas-background-color") as HTMLInputElement;
      this.highlightNonClosedCheckbox = document.getElementById("highlight-non-closed") as HTMLInputElement;

      if (!this.workItemIdInput || !this.maxDepthInput || !this.workItemTypesSelect || !this.treeOrientationSelect || !this.calloutFieldsSelect || !this.nodeDisplayFieldsSelect || !this.canvasBackgroundColorInput || !this.highlightNonClosedCheckbox) {
        throw new Error("Configuration DOM not ready (missing inputs)");
      }

      // Set up change handlers
      this.workItemIdInput.addEventListener("input", () => this.onSettingsChanged());
      this.maxDepthInput.addEventListener("change", () => this.onSettingsChanged());
      this.workItemTypesSelect.addEventListener("change", () => this.onSettingsChanged());
      this.treeOrientationSelect.addEventListener("change", () => this.onSettingsChanged());
      this.calloutFieldsSelect.addEventListener("change", (e) => this.onCalloutFieldsChanged(e));
      this.nodeDisplayFieldsSelect.addEventListener("change", (e) => this.onNodeDisplayFieldsChanged(e));
      this.canvasBackgroundColorInput.addEventListener("change", () => this.onSettingsChanged());
      this.highlightNonClosedCheckbox.addEventListener("change", () => this.onSettingsChanged());

      // Parse and apply existing settings
      const settings = this.parseSettings(widgetSettings);
      console.log("[Configuration] Parsed settings:", settings);

      // Load available work item types for selection
      await this.populateWorkItemTypes(settings.includedWorkItemTypes);

      // Load available fields for callout selection
      await this.populateCalloutFields(settings.calloutFields);

      // Load available fields for node display selection
      await this.populateNodeDisplayFields(settings.nodeDisplayFields);

      // Ensure the configuration iframe grows to fit content (avoids nested scroll)
      this.resizeToFit();

      this.applySettings(settings);

      // Apply settings can change layout (selected options height, etc.)
      this.resizeToFit();

      // Notify initial validity so Save button state is correct
      this.onSettingsChanged();

      // Return current settings + validity so the host can enable Save immediately
      return {
        isValid: this.validateSettings(settings),
        customSettings: {
          data: JSON.stringify(settings)
        }
      };
    } catch (error) {
      console.error("[Configuration] load() error:", error);
      const settings = this.parseSettings(widgetSettings);
      return {
        isValid: false,
        customSettings: {
          data: JSON.stringify(settings)
        }
      };
    }
  }

  private resizeToFit(): void {
    try {
      // Defer measurement until after the browser has applied layout.
      requestAnimationFrame(() => {
        const container = document.querySelector(".config-container") as HTMLElement | null;
        const height = Math.ceil((container?.scrollHeight ?? document.body.scrollHeight ?? 0) + 20);
        const safeHeight = Math.max(300, Math.min(height, 2000));
        if (typeof VSS?.resize === "function") {
          VSS.resize(undefined, safeHeight);
        }
      });
    } catch (e) {
      console.warn("[Configuration] resizeToFit failed", e);
    }
  }

  /**
   * Parse widget settings from the configuration
   */
  private parseSettings(widgetSettings: any): WidgetSettings {
    let customSettings = { ...defaultSettings };

    if (widgetSettings?.customSettings?.data) {
      try {
        const data = JSON.parse(widgetSettings.customSettings.data);
        if (data) {
          customSettings = {
            workItemId: data.workItemId || 0,
            maxDepth: data.maxDepth || 3,
            includedWorkItemTypes: Array.isArray(data.includedWorkItemTypes)
              ? data.includedWorkItemTypes.filter((x: any) => typeof x === "string")
              : [],
            treeOrientation: data.treeOrientation === 'horizontal' ? 'horizontal' : 'vertical',
            calloutFields: Array.isArray(data.calloutFields)
              ? data.calloutFields.filter((x: any) => typeof x === "string").slice(0, 5)
              : [],
            nodeDisplayFields: Array.isArray(data.nodeDisplayFields)
              ? data.nodeDisplayFields.filter((x: any) => typeof x === "string").slice(0, 3)
              : defaultSettings.nodeDisplayFields,
            highlightNonClosed: !!data.highlightNonClosed,
            canvasBackgroundColor: typeof data.canvasBackgroundColor === 'string' && data.canvasBackgroundColor.match(/^#[0-9A-Fa-f]{6}$/)
              ? data.canvasBackgroundColor
              : defaultSettings.canvasBackgroundColor
          };
        }
      } catch (error) {
        console.error("[Configuration] Error parsing settings:", error);
      }
    }

    return customSettings;
  }

  /**
   * Apply settings to the UI
   */
  private applySettings(settings: WidgetSettings): void {
    if (this.workItemIdInput && settings.workItemId > 0) {
      this.workItemIdInput.value = settings.workItemId.toString();
    }
    if (this.maxDepthInput) {
      this.maxDepthInput.value = settings.maxDepth.toString();
    }
    if (this.workItemTypesSelect) {
      const selected = new Set(settings.includedWorkItemTypes || []);
      for (const option of Array.from(this.workItemTypesSelect.options)) {
        option.selected = selected.has(option.value);
      }
    }
    if (this.treeOrientationSelect) {
      this.treeOrientationSelect.value = settings.treeOrientation || 'vertical';
    }
    if (this.calloutFieldsSelect) {
      const selected = new Set(settings.calloutFields || []);
      for (const option of Array.from(this.calloutFieldsSelect.options)) {
        option.selected = selected.has(option.value);
      }
    }
    if (this.nodeDisplayFieldsSelect) {
      const selected = new Set(settings.nodeDisplayFields || []);
      for (const option of Array.from(this.nodeDisplayFieldsSelect.options)) {
        option.selected = selected.has(option.value);
      }
    }
    if (this.canvasBackgroundColorInput) {
      this.canvasBackgroundColorInput.value = settings.canvasBackgroundColor || '#ffffff';
    }
    if (this.highlightNonClosedCheckbox) {
      this.highlightNonClosedCheckbox.checked = !!settings.highlightNonClosed;
    }
  }

  /**
   * Get current settings from UI
   */
  private getSettings(): WidgetSettings {
    const workItemId = this.workItemIdInput ? parseInt(this.workItemIdInput.value) || 0 : 0;
    const maxDepth = this.maxDepthInput ? parseInt(this.maxDepthInput.value) || 3 : 3;
    const includedWorkItemTypes = this.workItemTypesSelect
      ? Array.from(this.workItemTypesSelect.selectedOptions).map(o => o.value)
      : [];
    const treeOrientation = (this.treeOrientationSelect?.value === 'horizontal' ? 'horizontal' : 'vertical') as 'vertical' | 'horizontal';
    const calloutFields = this.calloutFieldsSelect
      ? Array.from(this.calloutFieldsSelect.selectedOptions).map(o => o.value).slice(0, 5)
      : [];
    const nodeDisplayFields = this.nodeDisplayFieldsSelect
      ? Array.from(this.nodeDisplayFieldsSelect.selectedOptions).map(o => o.value).slice(0, 3)
      : defaultSettings.nodeDisplayFields;
    const canvasBackgroundColor = this.canvasBackgroundColorInput?.value || '#ffffff';
    const highlightNonClosed = this.highlightNonClosedCheckbox ? this.highlightNonClosedCheckbox.checked : false;

    return {
      workItemId,
      maxDepth,
      includedWorkItemTypes,
      treeOrientation,
      calloutFields,
      nodeDisplayFields,
      canvasBackgroundColor,
      highlightNonClosed
    };
  }

  /**
   * Validate current settings
   */
  private validateSettings(settings: WidgetSettings): boolean {
    return settings.workItemId > 0 && settings.maxDepth >= 1 && settings.maxDepth <= 5;
  }

  private async populateWorkItemTypes(selectedTypes: string[]): Promise<void> {
    if (!this.workItemTypesSelect) return;

    this.workItemTypesSelect.innerHTML = "";

    try {
      const apiClient = new WorkItemApiClient();
      await apiClient.initialize();
      const service = new WorkItemService(apiClient);
      const types = await service.getAvailableWorkItemTypes();

      const selected = new Set(selectedTypes || []);
      for (const type of types) {
        const option = document.createElement("option");
        option.value = type;
        option.textContent = type;
        option.selected = selected.has(type);
        this.workItemTypesSelect.appendChild(option);
      }
    } catch (e) {
      console.warn("[Configuration] Failed to load work item types", e);
      // Leave select empty; empty means "all"
    }
  }

  /**
   * Populate callout fields selector with available fields
   */
  private async populateCalloutFields(selectedFields: string[]): Promise<void> {
    if (!this.calloutFieldsSelect) return;

    this.calloutFieldsSelect.innerHTML = "";

    try {
      const apiClient = new WorkItemApiClient();
      await apiClient.initialize();
      const fields = await apiClient.getWorkItemFields();

      const selected = new Set(selectedFields || []);
      for (const field of fields) {
        const option = document.createElement("option");
        option.value = field.referenceName;
        option.textContent = field.name;
        option.selected = selected.has(field.referenceName);
        this.calloutFieldsSelect.appendChild(option);
      }
    } catch (e) {
      console.warn("[Configuration] Failed to load fields", e);
    }
  }

  /**
   * Populate node display fields selector with available fields
   */
  private async populateNodeDisplayFields(selectedFields: string[]): Promise<void> {
    if (!this.nodeDisplayFieldsSelect) return;

    this.nodeDisplayFieldsSelect.innerHTML = "";

    try {
      const apiClient = new WorkItemApiClient();
      await apiClient.initialize();
      const fields = await apiClient.getWorkItemFields();

      const selected = new Set(selectedFields || []);
      for (const field of fields) {
        const option = document.createElement("option");
        option.value = field.referenceName;
        option.textContent = field.name;
        option.selected = selected.has(field.referenceName);
        this.nodeDisplayFieldsSelect.appendChild(option);
      }
    } catch (e) {
      console.warn("[Configuration] Failed to load fields for node display", e);
    }
  }

  /**
   * Handle callout fields change - enforce max 5 selection
   */
  private onCalloutFieldsChanged(event: Event): void {
    if (!this.calloutFieldsSelect) return;

    const selectedOptions = Array.from(this.calloutFieldsSelect.selectedOptions);
    if (selectedOptions.length > 5) {
      // Deselect the last selected option
      selectedOptions[selectedOptions.length - 1].selected = false;
      console.warn("[Configuration] Maximum 5 callout fields allowed");
    }

    this.onSettingsChanged();
  }

  /**
   * Handle node display fields change - enforce max 3 selection
   */
  private onNodeDisplayFieldsChanged(event: Event): void {
    if (!this.nodeDisplayFieldsSelect) return;

    const selectedOptions = Array.from(this.nodeDisplayFieldsSelect.selectedOptions);
    if (selectedOptions.length > 3) {
      // Deselect the last selected option
      selectedOptions[selectedOptions.length - 1].selected = false;
      console.warn("[Configuration] Maximum 3 node display fields allowed");
    }

    this.onSettingsChanged();
  }

  /**
   * Called when settings change - notifies the framework to enable Save button
   */
  private onSettingsChanged(): void {
    const settings = this.getSettings();
    const isValid = this.validateSettings(settings);
    console.log("[Configuration] onSettingsChanged - settings:", settings, "isValid:", isValid);

    // Settings changes can affect layout (validation text, select size)
    this.resizeToFit();

    if (this.widgetConfigurationContext) {
      const customSettings = {
        data: JSON.stringify(settings)
      };

      const configurationChangeEvent =
        this.widgetHelpers?.WidgetEvent?.ConfigurationChange ||
        "ms.vss-dashboards-web.configurationChange";

      // Notify the host of configuration changes and validity to toggle the Save button
      this.widgetConfigurationContext.notify(
        configurationChangeEvent,
        {
          // Some hosts expect data at top-level, others under customSettings
          data: customSettings.data,
          customSettings,
          isValid
        }
      );
      console.log("[Configuration] Notify sent");
    }
  }

  /**
   * Called when user saves configuration
   */
  onSave(): any {
    const settings = this.getSettings();
    const isValid = this.validateSettings(settings);
    console.log("[Configuration] onSave - settings:", settings, "isValid:", isValid);

    // Final resize in case the host re-measures on save
    this.resizeToFit();

    const customSettings = {
      data: JSON.stringify(settings)
    };

    if (this.widgetHelpers?.WidgetConfigurationSave?.Valid && this.widgetHelpers?.WidgetConfigurationSave?.Invalid) {
      return isValid
        ? this.widgetHelpers.WidgetConfigurationSave.Valid(customSettings)
        : this.widgetHelpers.WidgetConfigurationSave.Invalid();
    }

    // Fallback contract
    return isValid
      ? { isValid: true, customSettings }
      : { isValid: false };
  }
}

// Wait for SDK to be ready, then register configuration
window.onerror = function (message, source, lineno, colno, error) {
  console.error("[Configuration] Global Error:", message, source, lineno, colno, error);
};

window.onunhandledrejection = function (event: PromiseRejectionEvent) {
  console.error("[Configuration] Unhandled Promise Rejection:", event.reason);
};

VSS.require(["TFS/Dashboards/WidgetHelpers"], (WidgetHelpers: any) => {
  console.log("[Configuration] WidgetHelpers loaded");
  try {
    const config = new WorkItemTreeConfiguration(WidgetHelpers);

    VSS.register("work-item-tree-configuration", () => {
      console.log("[Configuration] Registering callback");
      return {
        load: (widgetSettings: any, widgetConfigurationContext: any) => {
          console.log("[Configuration] Loading...", widgetSettings);
          return config.load(widgetSettings, widgetConfigurationContext)
            .then(() => WidgetHelpers?.WidgetStatusHelper?.Success ? WidgetHelpers.WidgetStatusHelper.Success() : { isValid: true })
            .catch((err: unknown) => {
              console.error("[Configuration] load() rejected:", err);
              const safeErr = err instanceof Error ? err : new Error(String(err));
              return WidgetHelpers?.WidgetStatusHelper?.Failure
                ? WidgetHelpers.WidgetStatusHelper.Failure(safeErr.message)
                : { isValid: false, statusText: safeErr.message };
            });
        },
        onSave: () => {
          console.log("[Configuration] Saving...");
          return config.onSave();
        }
      };
    });

    console.log("[Configuration] Registered");
    VSS.notifyLoadSucceeded();
    console.log("[Configuration] Notified Load Succeeded");
  } catch (err) {
    console.error("[Configuration] Error registering:", err);
    const safeErr = err instanceof Error ? err : new Error(String(err));
    VSS.notifyLoadFailed(safeErr);
  }
});
