import React, { useCallback, useMemo, useEffect } from 'react';
import ReactFlow, {
  Node,
  Edge,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  MarkerType,
  Handle,
  Position,
} from 'reactflow';
import 'reactflow/dist/style.css';
import * as d3 from 'd3';
import { WorkItemNode } from '../models/work-item-node';

interface TreeVisualizerProps {
  data: WorkItemNode[];
  onNodeClick: (node: WorkItemNode) => void;
  onTitleClick: (node: WorkItemNode) => void;
  orientation?: 'vertical' | 'horizontal';
  calloutFields?: string[];
  nodeDisplayFields?: string[];
  highlightNonClosed?: boolean;
  canvasBackgroundColor?: string;
  typeColors?: Map<string, string>;
  stateColors?: Map<string, string>;
}

// Default constants
const DEFAULT_NODE_DISPLAY_FIELDS = ['System.State', 'System.AssignedTo'];
const DEFAULT_CALLOUT_FIELDS: string[] = [];
const DEFAULT_TYPE_COLORS = new Map([
  ["Epic", "#ff7f0e"],
  ["Feature", "#2ca02c"],
  ["User Story", "#1f77b4"],
  ["Product Backlog Item", "#1f77b4"],
  ["Task", "#d62728"],
  ["Bug", "#e377c2"],
  ["Issue", "#9467bd"],
  ["Test Case", "#8c564b"],
  ["Default", "#7f7f7f"]
]);

const DEFAULT_STATE_COLORS = new Map([
  ["New", "#007acc"],
  ["To Do", "#007acc"],
  ["Active", "#f5a623"],
  ["In Progress", "#f5a623"],
  ["Doing", "#f5a623"],
  ["Resolved", "#8b5cf6"],
  ["Closed", "#22c55e"],
  ["Done", "#22c55e"],
  ["Completed", "#22c55e"],
  ["Removed", "#ef4444"],
  ["Cancelled", "#ef4444"]
]);

// Custom node component
const CustomWorkItemNode = ({ data }: { data: any }) => {
  const {
    workItem,
    onNodeClick,
    onTitleClick,
    typeColor,
    contrastColor,
    nodeDisplayFields,
    highlightNonClosed,
    stateColors,
    calloutFields,
    orientation,
  } = data;

  const [showTooltip, setShowTooltip] = React.useState(false);
  const [tooltipTimeout, setTooltipTimeout] = React.useState<number | null>(null);

  const closedStatuses = new Set(["Closed", "Done", "Resolved", "Removed", "Completed"]);
  const isDashed = highlightNonClosed && !closedStatuses.has(workItem.state);

  const getStatusColor = (status: string, workItemType?: string): string => {
    if (workItemType && stateColors) {
      const key = `${workItemType}:${status}`;
      if (stateColors.has(key)) {
        return stateColors.get(key)!;
      }
    }
    if (stateColors && stateColors.has(status)) {
      return stateColors.get(status)!;
    }
    // Generate consistent color for unknown statuses using hash
    let hash = 0;
    for (let i = 0; i < status.length; i++) {
      hash = status.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash % 360);
    return `hsl(${hue}, 70%, 50%)`;
  };

  const getFriendlyFieldName = (fieldRef: string): string => {
    const parts = fieldRef.split('.');
    const lastName = parts[parts.length - 1];
    return lastName.replace(/([A-Z])/g, ' $1').trim();
  };

  const formatFieldValue = (value: any): string => {
    if (value === undefined || value === null || value === '') {
      return '';
    }
    if (typeof value === 'object' && value.displayName) {
      return value.displayName;
    }
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) {
      try {
        const date = new Date(value);
        return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
      } catch {
        return String(value);
      }
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    return String(value);
  };

  const handleMouseEnter = () => {
    const timeout = window.setTimeout(() => {
      setShowTooltip(true);
    }, 1000);
    setTooltipTimeout(timeout);
  };

  const handleMouseLeave = () => {
    if (tooltipTimeout) {
      clearTimeout(tooltipTimeout);
      setTooltipTimeout(null);
    }
    setShowTooltip(false);
  };

  // Get tooltip fields
  const tooltipFields = React.useMemo(() => {
    if (!calloutFields || calloutFields.length === 0) return [];

    return calloutFields.map((fieldRef: string) => {
      const value = workItem.fields ? workItem.fields[fieldRef] : undefined;
      if (value === undefined || value === null || value === '') return null;

      return {
        name: getFriendlyFieldName(fieldRef),
        value: formatFieldValue(value)
      };
    }).filter(Boolean);
  }, [calloutFields, workItem.fields]);

  // Handle positions based on orientation
  const targetPosition = orientation === 'horizontal' ? Position.Left : Position.Top;
  const sourcePosition = orientation === 'horizontal' ? Position.Right : Position.Bottom;

  return (
    <>
      {/* Connection handles for React Flow edges */}
      <Handle type="target" position={targetPosition} style={{ opacity: 0 }} />
      <Handle type="source" position={sourcePosition} style={{ opacity: 0 }} />

      <div
        style={{
          width: '200px',
          minHeight: '80px',
          backgroundColor: typeColor,
          border: isDashed ? '2px dashed #444' : '2px solid #444',
          backgroundClip: 'padding-box',
          borderRadius: '5px',
          padding: '10px',
          boxSizing: 'border-box',
          color: contrastColor,
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          cursor: 'pointer',
          position: 'relative',
        }}
        onClick={() => onNodeClick(workItem)}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* ID and Type */}
        <div style={{ fontSize: '11px', fontWeight: 'bold', marginBottom: '6px' }}>
          #{workItem.id} ({workItem.type})
        </div>

        {/* Top divider */}
        <div style={{
          height: '1px',
          backgroundColor: contrastColor,
          opacity: 0.3,
          width: '95%',
          margin: '0 auto 6px'
        }} />

        {/* Title */}
        <div style={{
          fontSize: '15px',
          fontWeight: 'bold',
          marginBottom: '6px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          // paddingRight: '25px', // Removed to maximize title width
        }} title={workItem.title}>
          {workItem.title}
        </div>

        {/* Bottom divider */}
        <div style={{
          height: '1px',
          backgroundColor: contrastColor,
          opacity: 0.3,
          width: '95%',
          margin: '0 auto 8px'
        }} />

        {/* Open icon */}
        <div
          className="open-icon"
          style={{
            position: 'absolute',
            top: '8px',
            right: '8px',
            width: '16px',
            height: '16px',
            borderRadius: '50%',
            backgroundColor: 'rgba(0, 0, 0, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'background-color 0.2s',
          }}
          onClick={(e) => {
            e.stopPropagation();
            onTitleClick(workItem);
          }}
          onMouseEnter={(e) => {
            const target = e.currentTarget;
            target.style.backgroundColor = 'rgba(0, 0, 0, 0.3)';
          }}
          onMouseLeave={(e) => {
            const target = e.currentTarget;
            target.style.backgroundColor = 'rgba(0, 0, 0, 0.15)';
          }}
        >
          <span style={{
            fontSize: '13px',
            fontWeight: 'bold',
            color: contrastColor,
            lineHeight: 1,
          }}>↗</span>
        </div>

        {/* Display Fields */}
        {nodeDisplayFields && nodeDisplayFields.map((fieldRef: string, index: number) => {
          if (index >= 3) return null;

          const friendlyName = getFriendlyFieldName(fieldRef);

          if (fieldRef === 'System.State') {
            return (
              <div key={fieldRef} style={{ display: 'flex', alignItems: 'center', marginBottom: '4px', fontSize: '11px', lineHeight: 1.2 }}>
                <div
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    backgroundColor: getStatusColor(workItem.state, workItem.type),
                    border: `1.5px solid ${contrastColor}`,
                    boxSizing: 'border-box',
                    marginRight: '6px',
                    flexShrink: 0,
                  }}
                />
                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {workItem.state ? workItem.state : ''}
                </div>
              </div>
            );
          } else if (fieldRef === 'System.AssignedTo') {
            return (
              <div key={fieldRef} style={{ display: 'flex', alignItems: 'center', marginBottom: '4px', fontSize: '11px', lineHeight: 1.2 }}>
                <div
                  style={{
                    width: '12px',
                    height: '12px',
                    marginRight: '6px',
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <svg
                    width={12}
                    height={12}
                    viewBox="0 0 24 24"
                    style={{ display: 'block' }}
                    fill="none"
                    stroke={contrastColor}
                    strokeWidth={2.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M20 21a8 8 0 0 0-16 0" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </div>
                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {workItem.assignedTo ? workItem.assignedTo : ''}
                </div>
              </div>
            );
          } else {
            const value = workItem.fields && workItem.fields[fieldRef];
            const formattedValue = formatFieldValue(value);
            if (!formattedValue) return null;

            return (
              <div key={fieldRef} style={{ fontSize: '11px', marginBottom: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {`${friendlyName}: ${formattedValue}`}
              </div>
            );
          }
        })}

        {/* Tooltip */}
        {showTooltip && tooltipFields.length > 0 && (
          <div
            style={{
              position: 'absolute',
              bottom: '100%',
              left: '50%',
              transform: 'translateX(-50%)',
              marginBottom: '10px',
              padding: '8px',
              backgroundColor: 'rgba(0, 0, 0, 0.9)',
              color: 'white',
              borderRadius: '4px',
              fontSize: '12px',
              maxWidth: '300px',
              boxShadow: '0 4px 6px rgba(0,0,0,0.3)',
              zIndex: 1000,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {tooltipFields.map((field: any, idx: number) => (
              <div key={idx} style={{ marginBottom: idx < tooltipFields.length - 1 ? '4px' : 0 }}>
                <strong>{field.name}:</strong> {field.value}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
};

const nodeTypes = {
  workItem: CustomWorkItemNode,
};

export const TreeVisualizerReact: React.FC<TreeVisualizerProps> = ({
  data,
  onNodeClick,
  onTitleClick,
  orientation = 'vertical',
  calloutFields = DEFAULT_CALLOUT_FIELDS,
  nodeDisplayFields = DEFAULT_NODE_DISPLAY_FIELDS,
  highlightNonClosed = false,
  canvasBackgroundColor = '#ffffff',
  typeColors: customTypeColors,
  stateColors: customStateColors,
}) => {
  const typeColors = useMemo(() =>
    new Map([...DEFAULT_TYPE_COLORS, ...(customTypeColors || [])]),
    [customTypeColors]
  );

  const stateColors = useMemo(() =>
    new Map([...DEFAULT_STATE_COLORS, ...(customStateColors || [])]),
    [customStateColors]
  );

  const getTypeColor = (type: string): string => {
    return typeColors.get(type) || typeColors.get("Default")!;
  };

  const getContrastColor = (hexColor: string): string => {
    const rgb = hexToRgb(hexColor);
    if (!rgb) return "#ffffff";
    const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
    return luminance > 0.6 ? "#000000" : "#ffffff";
  };

  const hexToRgb = (hex: string): { r: number, g: number, b: number } | null => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : null;
  };

  // Convert WorkItemNode tree to React Flow nodes and edges with D3 tree layout
  const { nodes: flowNodes, edges: flowEdges } = useMemo(() => {
    const nodes: Node[] = [];
    const edges: Edge[] = [];
    const closedStatuses = new Set(["Closed", "Done", "Resolved", "Removed", "Completed"]);

    if (data.length === 0) {
      return { nodes, edges };
    }

    // Node dimensions
    const nodeWidth = 200;
    const nodeHeight = 80;
    const siblingGap = 40;
    const levelGap = 100;

    // Create D3 hierarchy from data
    const root = d3.hierarchy({
      id: -1,
      title: "Root",
      type: "Root",
      state: "",
      children: data,
      level: -1,
      url: ""
    } as WorkItemNode);

    // Create tree layout
    // For D3 tree, nodeSize is [height, width] in default vertical layout
    // height = spacing between siblings
    // width = spacing between levels
    const nodeSize: [number, number] = orientation === 'horizontal'
      // In horizontal, we swap x/y later.
      // D3 x (which becomes Y/Vertical/Sibling) = nodeHeight + siblingGap
      // D3 y (which becomes X/Horizontal/Level) = nodeWidth + levelGap
      ? [nodeHeight + siblingGap, nodeWidth + levelGap]
      // In vertical:
      // D3 x (Horizontal/Sibling) = nodeWidth + siblingGap
      // D3 y (Vertical/Level) = nodeHeight + levelGap
      : [nodeWidth + siblingGap, nodeHeight + levelGap];

    const treeLayout = d3.tree<WorkItemNode>()
      .nodeSize(nodeSize)
      .separation((a, b) => (a.parent === b.parent ? 1.1 : 1.25));

    // Compute tree layout
    const treeData = treeLayout(root);

    // Get all descendants except virtual root
    const descendants = treeData.descendants().slice(1);

    // Calculate positions
    const positions = new Map<number, { x: number, y: number }>();

    descendants.forEach(d => {
      let x = d.x;
      let y = d.y;

      // For horizontal layout, swap x and y
      if (orientation === 'horizontal') {
        [x, y] = [y, x];
      }

      positions.set(d.data.id, { x, y });
    });

    // Traverse tree to create nodes and edges
    const traverse = (items: WorkItemNode[], parentId?: number) => {
      items.forEach((item) => {
        const typeColor = getTypeColor(item.type);
        const contrastColor = getContrastColor(typeColor);
        const pos = positions.get(item.id) || { x: 0, y: 0 };

        nodes.push({
          id: item.id.toString(),
          type: 'workItem',
          position: pos,
          data: {
            workItem: item,
            onNodeClick,
            onTitleClick,
            typeColor,
            contrastColor,
            nodeDisplayFields,
            highlightNonClosed,
            stateColors,
            calloutFields,
            orientation,
          },
        });

        if (parentId !== undefined) {
          const isDashed = highlightNonClosed && !closedStatuses.has(item.state);
          edges.push({
            id: `e${parentId}-${item.id}`,
            source: parentId.toString(),
            target: item.id.toString(),
            type: 'smoothstep',
            animated: false,
            style: {
              stroke: '#999',
              strokeWidth: 2,
              ...(isDashed && { strokeDasharray: '5,5' }),
            },
            markerEnd: {
              type: MarkerType.ArrowClosed,
              color: '#999',
            },
          });
        }

        if (item.children && item.children.length > 0) {
          traverse(item.children, item.id);
        }
      });
    };

    traverse(data);

    console.log('[ReactFlow] Generated nodes:', nodes.length, 'edges:', edges.length);
    console.log('[ReactFlow] Sample edge:', edges[0]);

    return { nodes, edges };
  }, [data, onNodeClick, onTitleClick, nodeDisplayFields, highlightNonClosed, stateColors, calloutFields, orientation]);

  const [nodes, setNodes, onNodesChange] = useNodesState(flowNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(flowEdges);

  useEffect(() => {
    setNodes(flowNodes);
    setEdges(flowEdges);
  }, [flowNodes, flowEdges, setNodes, setEdges]);

  console.log('[ReactFlow] Rendering with nodes:', nodes.length, 'edges:', edges.length);

  return (
    <div style={{ width: '100%', height: '100%', backgroundColor: canvasBackgroundColor }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        minZoom={0.02}
        maxZoom={3}
        defaultViewport={{ x: 0, y: 0, zoom: 1 }}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={true}
      >
        <Controls />
        <Background />
      </ReactFlow>
    </div>
  );
};
