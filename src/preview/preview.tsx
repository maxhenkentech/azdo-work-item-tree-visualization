import React from 'react';
import { createRoot } from 'react-dom/client';
import { TreeVisualizerReact } from "../widget/tree-visualizer-react";
import { WorkItemNode } from "../models/work-item-node";
import "../widget/widget.scss";

// Mock Data Generation
function generateMockData(): WorkItemNode[] {
    const root: WorkItemNode = {
        id: 1,
        title: "E-Commerce Platform Modernization",
        type: "Epic",
        state: "In Progress",
        assignedTo: "Maximilian Henkensiefken",
        level: 0,
        url: "#",
        children: []
    };

    const features = [
        { id: 2, title: "Shopping Cart Experience", type: "Feature", state: "Active" },
        { id: 3, title: "User Authentication", type: "Feature", state: "New" },
        { id: 4, title: "Payment Integration", type: "Feature", state: "Resolved" }
    ];

    const stories = [
        { id: 10, title: "View Cart", type: "User Story", state: "Active" },
        { id: 11, title: "Add to Cart", type: "User Story", state: "Closed" },
        { id: 12, title: "Remove from Cart", type: "User Story", state: "New" },
        { id: 13, title: "Login via Google", type: "User Story", state: "Active" },
        { id: 14, title: "Register Account", type: "User Story", state: "New" },
        { id: 15, title: "Stripe Integration", type: "User Story", state: "Active" }
    ];

    // Build hierarchy
    root.children = features.map(f => ({
        ...f,
        assignedTo: "Jane Doe",
        level: 1,
        url: "#",
        children: []
    } as WorkItemNode));

    // Assign stories to features
    root.children[0].children = stories.slice(0, 3).map(s => ({ ...s, assignedTo: "John Smith", level: 2, url: "#", children: [] } as WorkItemNode));
    root.children[1].children = stories.slice(3, 5).map(s => ({ ...s, assignedTo: "Alice Johnson", level: 2, url: "#", children: [] } as WorkItemNode));
    root.children[2].children = stories.slice(5, 6).map(s => ({ ...s, assignedTo: "Bob Brown", level: 2, url: "#", children: [] } as WorkItemNode));

    // Set parents
    root.children.forEach(c => {
        c.parent = root;
        c.children?.forEach(gc => {
            gc.parent = c;
        });
    });

    return [root];
}

document.addEventListener("DOMContentLoaded", () => {
    const container = document.getElementById("tree-visualization");
    if (!container) return;

    const root = createRoot(container);
    let currentData = generateMockData();

    // State
    let orientation: 'vertical' | 'horizontal' = 'vertical';
    let highlightNonClosed = false;
    let canvasBackgroundColor = '#ffffff';
    let nodeDisplayFields = ['System.State', 'System.AssignedTo'];

    const render = () => {
        root.render(
            <TreeVisualizerReact
                data={currentData}
                onNodeClick={(node) => console.log("Node clicked:", node)}
                onTitleClick={(node) => console.log("Title clicked:", node)}
                orientation={orientation}
                highlightNonClosed={highlightNonClosed}
                canvasBackgroundColor={canvasBackgroundColor}
                nodeDisplayFields={nodeDisplayFields}
                typeColors={new Map([
                    ["Epic", "#ff7f0e"],
                    ["Feature", "#773b93"],
                    ["User Story", "#009ccc"],
                ])}
                stateColors={new Map([
                    ["New", "#b2b2b2"],
                    ["Active", "#007acc"],
                    ["Resolved", "#ff9d00"],
                    ["Closed", "#339933"],
                ])}
            />
        );
    };

    render();

    // Controls
    const orientCheckbox = document.getElementById("horizontal-mode") as HTMLInputElement;
    orientCheckbox?.addEventListener("change", (e) => {
        orientation = (e.target as HTMLInputElement).checked ? 'horizontal' : 'vertical';
        render();
    });

    const highlightCheckbox = document.getElementById("highlight-mode") as HTMLInputElement;
    highlightCheckbox?.addEventListener("change", (e) => {
        highlightNonClosed = (e.target as HTMLInputElement).checked;
        render();
    });

    const colorInput = document.getElementById("bg-color") as HTMLInputElement;
    colorInput?.addEventListener("input", (e) => {
        canvasBackgroundColor = (e.target as HTMLInputElement).value;
        render();
    });

    const fieldsInput = document.getElementById("display-fields") as HTMLInputElement;
    fieldsInput?.addEventListener("change", (e) => {
        const val = (e.target as HTMLInputElement).value;
        nodeDisplayFields = val.split(',').map(s => s.trim()).filter(Boolean);
        render();
    });

    const reloadBtn = document.getElementById("reload-btn");
    reloadBtn?.addEventListener("click", () => {
        currentData = generateMockData();
        render();
    });
});
