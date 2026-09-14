import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play, RotateCcw, Plus, Trash2, ZoomIn, ZoomOut, Maximize2,
  Hand, MousePointer, Sparkles, Layers, Database, ShieldCheck,
  ArrowRight, Sliders, Check, Copy, X, Activity, HardDrive, Bell,
  Link as LinkIcon, Unlink, AlertCircle
} from 'lucide-react';
import { toast } from '../utils/toast';

export const NODE_WIDTH = 216;
export const NODE_HEIGHT = 88;

interface CanvasNode {
  id: string;
  type: 'source' | 'transform' | 'gate' | 'target' | 'alert';
  label: string;
  x: number;
  y: number;
  config: Record<string, any>;
}

interface CanvasEdge {
  id?: string;
  from: string;
  to: string;
}

interface DAGTemplate {
  id: string;
  name: string;
  description: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

const PALETTE_TEMPLATES: Array<{
  type: CanvasNode['type'];
  label: string;
  icon: string;
  color: string;
  defaultConfig: Record<string, any>;
}> = [
  {
    type: 'source',
    label: 'PostgreSQL: raw_orders',
    icon: '📥',
    color: 'border-blue-500 bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300',
    defaultConfig: { table: 'raw_orders', connection: 'Primary PostgreSQL Warehouse', format: 'Postgres Relation' }
  },
  {
    type: 'source',
    label: 'PostgreSQL: dim_customers',
    icon: '👥',
    color: 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300',
    defaultConfig: { table: 'dim_customers', connection: 'Primary PostgreSQL Warehouse', pii_masked: true }
  },
  {
    type: 'transform',
    label: 'DuckDB SQL Transform',
    icon: '⚡',
    color: 'border-amber-500 bg-amber-50/80 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300',
    defaultConfig: { engine: 'DuckDB v1.5.5', query: 'SELECT order_id, SUM(total_amount) FROM raw_orders GROUP BY order_id' }
  },
  {
    type: 'gate',
    label: 'Dequa Quality Gate',
    icon: '🛡️',
    color: 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300',
    defaultConfig: { rules: ['assert_not_null(order_id)', 'assert_min(total_amount, 0.01)'], fail_action: 'QUARANTINE' }
  },
  {
    type: 'target',
    label: 'Sink: gold_orders_mart',
    icon: '🎯',
    color: 'border-purple-500 bg-purple-50/80 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300',
    defaultConfig: { target_table: 'gold_orders_mart', write_mode: 'APPEND_MERGE', format: 'Iceberg / Postgres' }
  },
  {
    type: 'alert',
    label: 'Slack & PagerDuty Alert',
    icon: '🔔',
    color: 'border-rose-500 bg-rose-50/80 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300',
    defaultConfig: { channel: '#data-incidents-prod', webhook_enabled: true }
  }
];

export const VisualPipelineCanvas: React.FC = () => {
  const [templates, setTemplates] = useState<DAGTemplate[]>([]);
  const [selectedDagId, setSelectedDagId] = useState<string>('dag_ecommerce_recon');
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [edges, setEdges] = useState<CanvasEdge[]>([]);
  const [selectedNode, setSelectedNode] = useState<CanvasNode | null>(null);
  const [selectedEdgeIdx, setSelectedEdgeIdx] = useState<number | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(-1);
  const [executionLogs, setExecutionLogs] = useState<any[]>([]);

  // Canvas Viewport (Pan & Zoom) State
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 20, y: 30 });
  const [zoom, setZoom] = useState<number>(0.85);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [panStart, setPanStart] = useState<{ mouseX: number; mouseY: number; panX: number; panY: number }>({
    mouseX: 0,
    mouseY: 0,
    panX: 0,
    panY: 0
  });

  // Node Dragging State
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const nodeDragStartRef = useRef<{ mouseX: number; mouseY: number; nodeX: number; nodeY: number }>({
    mouseX: 0,
    mouseY: 0,
    nodeX: 0,
    nodeY: 0
  });

  // Interactive Connecting State (Click or Drag between ports)
  const [connectingSourceId, setConnectingSourceId] = useState<string | null>(null);
  const [connectingCursor, setConnectingCursor] = useState<{ x: number; y: number } | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [edgeTargetSelect, setEdgeTargetSelect] = useState<string>('');

  // Node Configuration JSON Editor State
  const [configJsonStr, setConfigJsonStr] = useState<string>('');
  const [configJsonError, setConfigJsonError] = useState<string | null>(null);

  // Sync JSON editor when a node is selected or changed
  useEffect(() => {
    if (selectedNode) {
      setConfigJsonStr(JSON.stringify(selectedNode.config || {}, null, 2));
      setConfigJsonError(null);
    } else {
      setConfigJsonStr('');
      setConfigJsonError(null);
    }
  }, [selectedNode?.id]);

  const handleConfigJsonChange = (val: string) => {
    setConfigJsonStr(val);
    try {
      const parsed = JSON.parse(val);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        setConfigJsonError(null);
        setSelectedNode(prev => prev ? { ...prev, config: parsed } : null);
        setNodes(prev => prev.map(n => n.id === selectedNode?.id ? { ...n, config: parsed } : n));
      } else {
        setConfigJsonError('Configuration must be a valid JSON object');
      }
    } catch (err: any) {
      setConfigJsonError(err.message || 'Invalid JSON syntax');
    }
  };

  const handleFormatConfigJson = () => {
    try {
      const parsed = JSON.parse(configJsonStr);
      const formatted = JSON.stringify(parsed, null, 2);
      setConfigJsonStr(formatted);
      setConfigJsonError(null);
      toast.success('JSON formatted successfully');
    } catch {
      toast.error('Cannot format invalid JSON');
    }
  };

  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadTemplates();
  }, []);

  // Keyboard shortcut to cancel connecting
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConnectingSourceId(null);
        setConnectingCursor(null);
        setSelectedEdgeIdx(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const loadTemplates = async () => {
    try {
      const res = await fetch('/api/v1/visual-canvas/templates', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}` }
      });
      if (res.ok) {
        const data: DAGTemplate[] = await res.json();
        setTemplates(data);
        if (data.length > 0) {
          setSelectedDagId(data[0].id);
          setNodes(data[0].nodes);
          setEdges(data[0].edges);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleTemplateChange = (id: string) => {
    const t = templates.find(item => item.id === id);
    if (t) {
      setSelectedDagId(id);
      setNodes(t.nodes);
      setEdges(t.edges);
      setSelectedNode(null);
      setSelectedEdgeIdx(null);
      setExecutionLogs([]);
      setConnectingSourceId(null);
      setConnectingCursor(null);
      setPan({ x: 20, y: 30 });
      setZoom(0.85);
    }
  };

  // ----------------------------------------------------
  // Canvas Background Mouse Handlers (Panning the Page)
  // ----------------------------------------------------
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    // If currently connecting, clicking empty canvas cancels it
    if (connectingSourceId) {
      setConnectingSourceId(null);
      setConnectingCursor(null);
      return;
    }

    // Only pan if clicking canvas background (not clicking on interactive nodes, ports, controls)
    if ((e.target as HTMLElement).closest('.canvas-node-card')) return;
    if ((e.target as HTMLElement).closest('.canvas-control-btn')) return;
    if ((e.target as HTMLElement).closest('[data-port]')) return;

    setSelectedNode(null);
    setSelectedEdgeIdx(null);
    setIsPanning(true);
    setPanStart({
      mouseX: e.clientX,
      mouseY: e.clientY,
      panX: pan.x,
      panY: pan.y
    });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    // Case 1: In connection wire mode (drawing live line to cursor)
    if (connectingSourceId && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const cursorX = Math.round((e.clientX - rect.left - pan.x) / zoom);
      const cursorY = Math.round((e.clientY - rect.top - pan.y) / zoom);
      setConnectingCursor({ x: cursorX, y: cursorY });
      return;
    }

    // Case 2: Panning the Canvas Viewport
    if (isPanning) {
      const dx = e.clientX - panStart.mouseX;
      const dy = e.clientY - panStart.mouseY;
      setPan({
        x: Math.round(panStart.panX + dx),
        y: Math.round(panStart.panY + dy)
      });
      return;
    }

    // Case 3: Dragging a Node
    if (draggingNodeId) {
      const dx = (e.clientX - nodeDragStartRef.current.mouseX) / zoom;
      const dy = (e.clientY - nodeDragStartRef.current.mouseY) / zoom;
      const newX = Math.round(nodeDragStartRef.current.nodeX + dx);
      const newY = Math.round(nodeDragStartRef.current.nodeY + dy);

      setNodes(prev => prev.map(n => n.id === draggingNodeId ? { ...n, x: newX, y: newY } : n));
      // Keep selected node state updated
      if (selectedNode && selectedNode.id === draggingNodeId) {
        setSelectedNode(prev => prev ? { ...prev, x: newX, y: newY } : null);
      }
    }
  };

  const handleMouseUp = () => {
    if (isPanning) {
      setIsPanning(false);
    }
    if (draggingNodeId) {
      setDraggingNodeId(null);
    }
  };

  // Wheel to Zoom / Pan
  const handleCanvasWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom(prev => Math.min(2.0, Math.max(0.5, parseFloat((prev + delta).toFixed(2)))));
    } else {
      // Natural trackpad or mousewheel pan
      setPan(prev => ({
        x: prev.x - e.deltaX * 0.8,
        y: prev.y - e.deltaY * 0.8
      }));
    }
  };

  // ----------------------------------------------------
  // Node Dragging Handlers
  // ----------------------------------------------------
  const handleNodeMouseDown = (e: React.MouseEvent, node: CanvasNode) => {
    // If clicking a port, don't drag the node
    if ((e.target as HTMLElement).closest('[data-port]')) return;

    e.stopPropagation();
    setDraggingNodeId(node.id);
    setSelectedNode(node);
    setSelectedEdgeIdx(null);
    nodeDragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      nodeX: node.x,
      nodeY: node.y
    };
  };

  // ----------------------------------------------------
  // Adding New Nodes via Drag & Drop or Click
  // ----------------------------------------------------
  const handleAddNode = (template: typeof PALETTE_TEMPLATES[0], customPos?: { x: number; y: number }) => {
    const newId = `node_${Date.now().toString().slice(-4)}`;
    
    // Position at cursor or center relative to current pan and zoom
    let posX = 120;
    let posY = 100;
    if (customPos) {
      posX = Math.round((customPos.x - pan.x) / zoom);
      posY = Math.round((customPos.y - pan.y) / zoom);
    } else {
      posX = Math.round((280 - pan.x) / zoom);
      posY = Math.round((180 - pan.y) / zoom);
    }

    const newNode: CanvasNode = {
      id: newId,
      type: template.type,
      label: template.label,
      x: Math.max(20, posX),
      y: Math.max(20, posY),
      config: { ...template.defaultConfig }
    };

    setNodes(prev => [...prev, newNode]);
    setSelectedNode(newNode);
    toast.success(`Added node: ${template.label}`);
  };

  // HTML5 Drag & Drop from Palette onto Canvas
  const handlePaletteDragStart = (e: React.DragEvent, template: typeof PALETTE_TEMPLATES[0]) => {
    e.dataTransfer.setData('application/dequa-node-type', JSON.stringify(template));
  };

  const handleCanvasDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dataStr = e.dataTransfer.getData('application/dequa-node-type');
    if (!dataStr || !canvasRef.current) return;

    try {
      const template = JSON.parse(dataStr);
      const rect = canvasRef.current.getBoundingClientRect();
      const dropPos = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
      handleAddNode(template, dropPos);
    } catch (err) {
      console.error('Error dropping node:', err);
    }
  };

  // ----------------------------------------------------
  // Edge Creation & Management (Interactive & Dropdown)
  // ----------------------------------------------------
  const handleConnectNodes = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    const exists = edges.some(e => e.from === sourceId && e.to === targetId);
    if (exists) {
      toast.warning('Connection already exists between these nodes');
    } else {
      setEdges(prev => [...prev, { from: sourceId, to: targetId }]);
      const src = nodes.find(n => n.id === sourceId);
      const tgt = nodes.find(n => n.id === targetId);
      toast.success(`Connected ${src?.label || sourceId} ➔ ${tgt?.label || targetId}`);
    }
    setConnectingSourceId(null);
    setConnectingCursor(null);
  };

  const handleOutputPortMouseDown = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    setConnectingSourceId(nodeId);
    if (canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const cursorX = Math.round((e.clientX - rect.left - pan.x) / zoom);
      const cursorY = Math.round((e.clientY - rect.top - pan.y) / zoom);
      setConnectingCursor({ x: cursorX, y: cursorY });
    }
  };

  const handleInputPortClick = (e: React.MouseEvent, targetNodeId: string) => {
    e.stopPropagation();
    if (connectingSourceId && connectingSourceId !== targetNodeId) {
      handleConnectNodes(connectingSourceId, targetNodeId);
    }
  };

  const handleCreateEdge = (targetId: string) => {
    if (!selectedNode || !targetId || selectedNode.id === targetId) return;
    handleConnectNodes(selectedNode.id, targetId);
    setEdgeTargetSelect('');
  };

  const handleDeleteEdge = (edgeIdx: number) => {
    setEdges(prev => prev.filter((_, idx) => idx !== edgeIdx));
    if (selectedEdgeIdx === edgeIdx) {
      setSelectedEdgeIdx(null);
    }
    toast.success('Connection removed');
  };

  const handleDeleteNode = (nodeId: string) => {
    setNodes(prev => prev.filter(n => n.id !== nodeId));
    setEdges(prev => prev.filter(e => e.from !== nodeId && e.to !== nodeId));
    if (selectedNode?.id === nodeId) {
      setSelectedNode(null);
    }
    if (connectingSourceId === nodeId) {
      setConnectingSourceId(null);
      setConnectingCursor(null);
    }
    toast.success('Node removed from DAG');
  };

  // ----------------------------------------------------
  // Run Live Pipeline
  // ----------------------------------------------------
  const runVisualPipeline = async () => {
    if (nodes.length === 0) {
      toast.warning('Canvas is empty. Add at least one node to execute.');
      return;
    }

    setIsRunning(true);
    setExecutionLogs([]);
    setActiveStepIndex(-1);

    // Animate execution step-by-step
    for (let i = 0; i < nodes.length; i++) {
      setActiveStepIndex(i);
      await new Promise(r => setTimeout(r, 600));
    }

    try {
      const res = await fetch('/api/v1/visual-canvas/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({ dag_id: selectedDagId, nodes, edges })
      });
      if (res.ok) {
        const data = await res.json();
        setExecutionLogs(data.execution_steps || []);
        toast.success(`Pipeline finished in ${data.total_duration_seconds}s! All nodes verified.`);
      }
    } catch (e) {
      console.error(e);
      toast.error('Pipeline execution encountered an error');
    } finally {
      setIsRunning(false);
      setActiveStepIndex(-1);
    }
  };

  const resetView = () => {
    setPan({ x: 20, y: 30 });
    setZoom(0.85);
  };

  const getNodeColor = (type: string) => {
    switch (type) {
      case 'source': return 'border-blue-500 bg-blue-50/90 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300';
      case 'transform': return 'border-amber-500 bg-amber-50/90 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300';
      case 'gate': return 'border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300';
      case 'target': return 'border-purple-500 bg-purple-50/90 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300';
      case 'alert': return 'border-rose-500 bg-rose-50/90 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300';
      default: return 'border-gray-500 bg-gray-50 dark:bg-gray-900';
    }
  };

  const getNodeIcon = (type: string) => {
    switch (type) {
      case 'source': return '📥';
      case 'transform': return '⚡';
      case 'gate': return '🛡️';
      case 'target': return '🎯';
      case 'alert': return '🔔';
      default: return '📦';
    }
  };

  // Mathematical cubic bezier curve with horizontal port entry/exit
  const getBezierPath = (x1: number, y1: number, x2: number, y2: number) => {
    const deltaX = Math.abs(x2 - x1);
    const deltaY = Math.abs(y2 - y1);
    const curvature = Math.max(deltaX * 0.45, 45, Math.min(deltaY * 0.35, 90));
    const cp1x = x1 + curvature;
    const cp1y = y1;
    const cp2x = x2 - curvature;
    const cp2y = y2;
    return `M ${x1} ${y1} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${x2} ${y2}`;
  };

  return (
    <div className="p-6 max-w-auto mx-auto space-y-6 select-none">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/20 text-2xl">
              🎨
            </span>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5">
                Interactive Visual Pipeline Canvas
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  Drag & Drop DAG Builder
                </span>
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                Drag from output ports to input ports to connect nodes, drag canvas background to pan, and drop components from the palette.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <select
            value={selectedDagId}
            onChange={(e) => handleTemplateChange(e.target.value)}
            className="text-xs px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-medium max-w-[220px] sm:max-w-[280px] truncate"
          >
            {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>

          <button
            onClick={runVisualPipeline}
            disabled={isRunning}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play size={14} className={isRunning ? 'animate-spin' : ''} />
            {isRunning ? 'Executing Pipeline...' : 'Run Visual Pipeline'}
          </button>
        </div>
      </div>

      {/* Draggable Component Palette Strip */}
      <div className="bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl border border-gray-200 dark:border-gray-800 rounded-xl p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-500">
            <Layers size={15} className="text-blue-500" />
            <span>Node Palette — Drag into Canvas or Click to Add</span>
          </div>
          <span className="text-[11px] text-gray-400 hidden sm:inline">
            Drag port handles directly to connect wires
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
          {PALETTE_TEMPLATES.map((tmpl, idx) => (
            <div
              key={idx}
              draggable
              onDragStart={(e) => handlePaletteDragStart(e, tmpl)}
              onClick={() => handleAddNode(tmpl)}
              title="Drag onto canvas or click to add"
              className="p-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/60 hover:bg-white dark:hover:bg-gray-800 hover:border-blue-400 dark:hover:border-blue-500 transition-all cursor-grab active:cursor-grabbing shadow-2xs group flex items-center gap-2 min-w-0"
            >
              <span className="text-lg shrink-0">{tmpl.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate">{tmpl.label}</p>
                <span className="text-[10px] text-gray-400 uppercase font-mono">{tmpl.type}</span>
              </div>
              <Plus size={13} className="text-gray-400 group-hover:text-blue-500 shrink-0" />
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Canvas Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-9">
          <div
            ref={canvasRef}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onWheel={handleCanvasWheel}
            onDragOver={handleCanvasDragOver}
            onDrop={handleCanvasDrop}
            className={`relative w-full h-[580px] rounded-2xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 shadow-inner overflow-hidden select-none ${
              connectingSourceId ? 'cursor-crosshair' : isPanning ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{
              backgroundImage: 'radial-gradient(circle, #88888825 1.5px, transparent 1.5px)',
              backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
              backgroundPosition: `${pan.x}px ${pan.y}px`
            }}
          >
            {/* Viewport Transform Layer */}
            <div
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: '0 0'
              }}
              className="absolute inset-0 pointer-events-none w-full h-full"
            >
              {/* SVG Connecting Wires / Edges */}
              <svg className="absolute inset-0 w-[4000px] h-[4000px] pointer-events-none overflow-visible">
                <defs>
                  {/* Default Arrowhead Marker */}
                  <marker
                    id="arrowhead"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto"
                  >
                    <path d="M 1 2 L 8 5 L 1 8 z" fill="#6366f1" />
                  </marker>

                  {/* Hovered / Selected Arrowhead */}
                  <marker
                    id="arrowhead-hover"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto"
                  >
                    <path d="M 1 2 L 8 5 L 1 8 z" fill="#818cf8" />
                  </marker>

                  {/* Active Running / Connecting Arrowhead */}
                  <marker
                    id="arrowhead-active"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto"
                  >
                    <path d="M 1 2 L 8 5 L 1 8 z" fill="#10b981" />
                  </marker>

                  {/* Selected Arrowhead */}
                  <marker
                    id="arrowhead-selected"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto"
                  >
                    <path d="M 1 2 L 8 5 L 1 8 z" fill="#3b82f6" />
                  </marker>
                </defs>

                {/* Render Established DAG Connections */}
                {edges.map((edge, idx) => {
                  const sourceNode = nodes.find(n => n.id === edge.from);
                  const targetNode = nodes.find(n => n.id === edge.to);
                  if (!sourceNode || !targetNode) return null;

                  // High-precision connection coordinates
                  const startX = sourceNode.x + NODE_WIDTH;
                  const startY = sourceNode.y + NODE_HEIGHT / 2;
                  const endX = targetNode.x - 7;
                  const endY = targetNode.y + NODE_HEIGHT / 2;
                  const pathD = getBezierPath(startX, startY, endX, endY);
                  const isSelected = selectedEdgeIdx === idx;

                  return (
                    <g
                      key={`${edge.from}-${edge.to}-${idx}`}
                      className="group cursor-pointer pointer-events-auto"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEdgeIdx(idx);
                        setSelectedNode(null);
                      }}
                    >
                      {/* Transparent thick stroke for easy click targeting */}
                      <path
                        d={pathD}
                        fill="none"
                        stroke="transparent"
                        strokeWidth="16"
                        className="cursor-pointer"
                      >
                        <title>{`${sourceNode.label} ➔ ${targetNode.label} (Click to select/delete)`}</title>
                      </path>

                      {/* Visible Connecting Wire */}
                      <path
                        d={pathD}
                        fill="none"
                        stroke={isSelected ? '#3b82f6' : isRunning ? '#10b981' : '#6366f1'}
                        strokeWidth={isSelected ? 3.5 : 2.5}
                        markerEnd={isSelected ? 'url(#arrowhead-selected)' : isRunning ? 'url(#arrowhead-active)' : 'url(#arrowhead)'}
                        strokeDasharray={isRunning ? '6,6' : 'none'}
                        className={`transition-all group-hover:stroke-indigo-400 group-hover:stroke-[3.5px] ${
                          isRunning ? 'animate-pulse' : ''
                        }`}
                      />
                    </g>
                  );
                })}

                {/* Live Preview Wire while connecting */}
                {connectingSourceId && connectingCursor && (() => {
                  const sourceNode = nodes.find(n => n.id === connectingSourceId);
                  if (!sourceNode) return null;

                  const startX = sourceNode.x + NODE_WIDTH;
                  const startY = sourceNode.y + NODE_HEIGHT / 2;
                  let endX = connectingCursor.x;
                  let endY = connectingCursor.y;

                  // If hovering over a valid target node, snap line flush to its left port!
                  if (hoveredNodeId && hoveredNodeId !== connectingSourceId) {
                    const targetNode = nodes.find(n => n.id === hoveredNodeId);
                    if (targetNode) {
                      endX = targetNode.x - 7;
                      endY = targetNode.y + NODE_HEIGHT / 2;
                    }
                  }

                  const previewPath = getBezierPath(startX, startY, endX, endY);

                  return (
                    <path
                      d={previewPath}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2.5"
                      strokeDasharray="6,4"
                      markerEnd="url(#arrowhead-active)"
                      className="animate-pulse pointer-events-none"
                    />
                  );
                })()}
              </svg>

              {/* Draggable Nodes */}
              {nodes.map((node, idx) => {
                const isActiveStep = activeStepIndex === idx;
                const isSelected = selectedNode?.id === node.id;
                const isConnectingSource = connectingSourceId === node.id;
                const isConnectingTarget = connectingSourceId !== null && connectingSourceId !== node.id && hoveredNodeId === node.id;

                return (
                  <div
                    key={node.id}
                    onMouseDown={(e) => handleNodeMouseDown(e, node)}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (connectingSourceId && connectingSourceId !== node.id) {
                        handleConnectNodes(connectingSourceId, node.id);
                      } else {
                        setSelectedNode(node);
                        setSelectedEdgeIdx(null);
                      }
                    }}
                    onMouseUp={(e) => {
                      if (connectingSourceId && connectingSourceId !== node.id) {
                        e.stopPropagation();
                        handleConnectNodes(connectingSourceId, node.id);
                      }
                    }}
                    style={{
                      left: node.x,
                      top: node.y,
                      width: NODE_WIDTH,
                      height: NODE_HEIGHT
                    }}
                    className={`canvas-node-card pointer-events-auto absolute p-3 rounded-xl border-2 transition-all cursor-grab active:cursor-grabbing backdrop-blur-md flex flex-col justify-between select-none ${getNodeColor(node.type)} ${
                      isConnectingTarget ? 'ring-4 ring-emerald-400 scale-[1.03] shadow-emerald-500/30' :
                      isSelected ? 'ring-2 ring-blue-500 shadow-xl scale-[1.02]' : 'shadow-sm'
                    } ${isActiveStep ? 'ring-4 ring-emerald-400 scale-105 transition-transform shadow-emerald-500/30' : ''}`}
                  >
                    {/* Left Input Port Handle (Exact Center at node.x, node.y + NODE_HEIGHT / 2) */}
                    <div
                      data-port="input"
                      title={connectingSourceId && connectingSourceId !== node.id ? 'Click to connect wire here' : 'Input Connection Port'}
                      onClick={(e) => handleInputPortClick(e, node.id)}
                      onMouseUp={(e) => {
                        if (connectingSourceId && connectingSourceId !== node.id) {
                          e.stopPropagation();
                          handleConnectNodes(connectingSourceId, node.id);
                        }
                      }}
                      style={{ left: 0, top: '50%', transform: 'translate(-50%, -50%)' }}
                      className={`absolute w-4 h-4 rounded-full border-2 transition-all cursor-pointer z-10 flex items-center justify-center ${
                        isConnectingTarget
                          ? 'border-emerald-400 bg-emerald-500 ring-4 ring-emerald-400/50 scale-125'
                          : 'border-indigo-500 bg-white dark:bg-gray-900 hover:scale-125 hover:border-indigo-400 shadow-sm'
                      }`}
                    >
                      <div className={`w-1.5 h-1.5 rounded-full ${isConnectingTarget ? 'bg-white' : 'bg-indigo-500'}`} />
                    </div>

                    {/* Card Top: Type & ID */}
                    <div className="flex items-center justify-between leading-none">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-base leading-none">{getNodeIcon(node.type)}</span>
                        <span className="text-[9px] font-bold uppercase tracking-wider font-mono px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10">
                          {node.type}
                        </span>
                      </div>
                      <span className="text-[10px] text-gray-400 font-mono">id: {node.id}</span>
                    </div>

                    {/* Card Middle: Label (2 lines max, fits 88px height neatly) */}
                    <p className="font-bold text-xs leading-snug line-clamp-2 text-gray-900 dark:text-gray-100 my-auto">
                      {node.label}
                    </p>
                    
                    {/* Card Bottom: Coordinates & Hint */}
                    <div className="flex items-center justify-between text-[9px] text-gray-400 dark:text-gray-500 font-mono leading-none pt-1 border-t border-gray-200/50 dark:border-gray-800/50">
                      <span>pos: ({node.x}, {node.y})</span>
                      <span className="text-[8px] opacity-75">Click to inspect</span>
                    </div>

                    {/* Right Output Port Handle (Exact Center at node.x + NODE_WIDTH, node.y + NODE_HEIGHT / 2) */}
                    <div
                      data-port="output"
                      title="Output Port (Drag or click to connect downstream node)"
                      onMouseDown={(e) => handleOutputPortMouseDown(e, node.id)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConnectingSourceId(node.id);
                        toast.info(`Select target node or input port to connect from ${node.label}`);
                      }}
                      style={{ left: '100%', top: '50%', transform: 'translate(-50%, -50%)' }}
                      className={`absolute w-4 h-4 rounded-full border-2 transition-all cursor-crosshair z-10 flex items-center justify-center ${
                        isConnectingSource
                          ? 'border-emerald-400 bg-emerald-500 ring-4 ring-emerald-400/50 scale-125'
                          : 'border-indigo-500 bg-white dark:bg-gray-900 hover:scale-125 hover:border-indigo-400 hover:bg-indigo-50 shadow-sm'
                      }`}
                    >
                      <div className={`w-1.5 h-1.5 rounded-full ${isConnectingSource ? 'bg-white' : 'bg-indigo-500'}`} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Connecting In-Progress Banner */}
            {connectingSourceId && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-indigo-600 text-white backdrop-blur-md shadow-xl border border-indigo-400/40 flex items-center gap-3 text-xs font-semibold animate-pulse">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                <span>
                  Connecting from <strong>{nodes.find(n => n.id === connectingSourceId)?.label || connectingSourceId}</strong>... Click target node or port
                </span>
                <button
                  onClick={() => {
                    setConnectingSourceId(null);
                    setConnectingCursor(null);
                  }}
                  className="px-2 py-0.5 rounded bg-white/20 hover:bg-white/30 text-white text-[11px] transition-colors"
                >
                  Cancel (Esc)
                </button>
              </div>
            )}

            {/* Floating Canvas Viewport & Panning Controls (Bottom-Left) */}
            <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1.5 p-1.5 rounded-xl bg-white/90 dark:bg-gray-900/90 backdrop-blur-md border border-gray-200 dark:border-gray-800 shadow-lg text-xs font-semibold">
              <button
                onClick={() => setZoom(prev => Math.max(0.5, parseFloat((prev - 0.1).toFixed(2))))}
                title="Zoom Out (or Ctrl + Scroll)"
                className="canvas-control-btn p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300"
              >
                <ZoomOut size={15} />
              </button>

              <span className="px-2 py-0.5 text-[11px] font-mono text-gray-600 dark:text-gray-400 min-w-[44px] text-center">
                {Math.round(zoom * 100)}%
              </span>

              <button
                onClick={() => setZoom(prev => Math.min(2.0, parseFloat((prev + 0.1).toFixed(2))))}
                title="Zoom In (or Ctrl + Scroll)"
                className="canvas-control-btn p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300"
              >
                <ZoomIn size={15} />
              </button>

              <div className="h-4 w-px bg-gray-200 dark:bg-gray-800 mx-0.5" />

              <button
                onClick={resetView}
                title="Reset Pan & Zoom"
                className="canvas-control-btn flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 text-[11px]"
              >
                <Maximize2 size={13} />
                <span>Reset View</span>
              </button>

              <div className="h-4 w-px bg-gray-200 dark:bg-gray-800 mx-0.5" />

              <div className="flex items-center gap-1 text-[10px] text-gray-400 px-1 font-mono">
                <Hand size={12} className="text-blue-500" />
                <span>Drag to Pan</span>
              </div>
            </div>

            {/* Quick Coordinates Badge (Top-Right) */}
            <div className="absolute top-4 right-4 z-20 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border border-gray-200 dark:border-gray-800 shadow-sm text-[11px] text-gray-500 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
              <span>Canvas Pan: X: {pan.x}px · Y: {pan.y}px</span>
            </div>
          </div>
        </div>

        {/* Right Column: Node Inspector, Connectors & Live Telemetry */}
        <div className="lg:col-span-3 space-y-4">
          {/* Node Inspector */}
          <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-2.5">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                <Sliders size={14} className="text-blue-500" />
                <span>Node Inspector</span>
              </h3>
              {selectedNode && (
                <button
                  onClick={() => handleDeleteNode(selectedNode.id)}
                  title="Remove this node"
                  className="text-xs text-rose-500 hover:text-rose-600 flex items-center gap-1"
                >
                  <Trash2 size={12} />
                  <span>Delete</span>
                </button>
              )}
            </div>

            {selectedNode ? (
              <div className="space-y-3 text-xs">
                <div>
                  <span className="text-gray-400 text-[11px]">Node ID & Type:</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-purple-600 dark:text-purple-400 font-bold">{selectedNode.id}</span>
                    <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                      {selectedNode.type}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-gray-400 text-[11px] block">Label:</label>
                  <input
                    type="text"
                    value={selectedNode.label}
                    onChange={(e) => {
                      const newLbl = e.target.value;
                      setSelectedNode(prev => prev ? { ...prev, label: newLbl } : null);
                      setNodes(prev => prev.map(n => n.id === selectedNode.id ? { ...n, label: newLbl } : n));
                    }}
                    className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-semibold text-xs"
                  />
                </div>

                {/* Connect to Target Node Dropdown */}
                <div className="space-y-2">
                  <label className="text-gray-400 text-[11px] block font-medium">Connect to Downstream Node:</label>
                  <select
                    value={edgeTargetSelect}
                    onChange={(e) => setEdgeTargetSelect(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs truncate focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  >
                    <option value="">Select target node...</option>
                    {nodes
                      .filter(n => n.id !== selectedNode.id)
                      .map(n => (
                        <option key={n.id} value={n.id}>
                          {n.label} ({n.id})
                        </option>
                      ))}
                  </select>
                  <button
                    onClick={() => handleCreateEdge(edgeTargetSelect)}
                    disabled={!edgeTargetSelect}
                    className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <LinkIcon size={13} />
                    <span>Connect to Target Node</span>
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-gray-400 text-[11px] font-medium block">
                      Configuration (JSON):
                    </label>
                    <div className="flex items-center gap-2">
                      {configJsonError ? (
                        <span className="text-[10px] text-rose-500 font-semibold flex items-center gap-1">
                          <AlertCircle size={11} />
                          <span>Syntax Error</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-emerald-500 font-semibold flex items-center gap-1">
                          <Check size={11} />
                          <span>Valid JSON</span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleFormatConfigJson}
                        disabled={!!configJsonError}
                        className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-40 disabled:no-underline font-semibold"
                        title="Format JSON"
                      >
                        Format
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={configJsonStr}
                    onChange={(e) => handleConfigJsonChange(e.target.value)}
                    rows={6}
                    spellCheck={false}
                    className={`w-full p-2.5 rounded-lg font-mono text-[11px] leading-relaxed transition-all resize-y ${
                      configJsonError
                        ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-400 dark:border-rose-600 text-rose-800 dark:text-rose-200 focus:ring-2 focus:ring-rose-500'
                        : 'bg-gray-50 dark:bg-gray-800/80 border-gray-300 dark:border-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-indigo-500'
                    } border focus:outline-none`}
                    placeholder='{\n  "key": "value"\n}'
                  />
                  {configJsonError && (
                    <p className="text-[10px] text-rose-500 mt-1 font-mono leading-tight">
                      {configJsonError}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-gray-400 space-y-1">
                <MousePointer size={20} className="mx-auto text-gray-300 dark:text-gray-600" />
                <p>Click any node to edit label, configuration, or connect downstream wires.</p>
                <p className="text-[10px] text-indigo-500 font-medium">Tip: You can also drag directly from the right port of any node!</p>
              </div>
            )}
          </div>

          {/* Active DAG Connections list */}
          <div className="bg-white dark:bg-gray-900 rounded-xl p-4 border border-gray-200 dark:border-gray-800 shadow-sm space-y-2.5">
            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center justify-between">
              <span>DAG Connections ({edges.length})</span>
              {selectedEdgeIdx !== null && (
                <button
                  onClick={() => handleDeleteEdge(selectedEdgeIdx)}
                  className="text-rose-500 hover:text-rose-600 text-[10px] font-bold flex items-center gap-1"
                >
                  <Trash2 size={10} />
                  <span>Delete Selected</span>
                </button>
              )}
            </h3>

            {edges.length > 0 ? (
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {edges.map((e, idx) => {
                  const src = nodes.find(n => n.id === e.from);
                  const tgt = nodes.find(n => n.id === e.to);
                  const isSel = selectedEdgeIdx === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() => setSelectedEdgeIdx(idx)}
                      className={`p-2 rounded-lg border transition-all cursor-pointer flex items-center justify-between text-[11px] ${
                        isSel
                          ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600'
                          : 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700 hover:border-indigo-400'
                      }`}
                    >
                      <div className="truncate flex items-center gap-1 text-gray-700 dark:text-gray-300">
                        <span className="font-semibold truncate max-w-[80px]">{src?.label || e.from}</span>
                        <ArrowRight size={11} className="text-indigo-500 shrink-0" />
                        <span className="font-semibold truncate max-w-[80px]">{tgt?.label || e.to}</span>
                      </div>
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          handleDeleteEdge(idx);
                        }}
                        title="Delete connection"
                        className="text-gray-400 hover:text-rose-500 ml-1.5 shrink-0"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-gray-400">No connections between nodes yet. Drag from output ports to connect.</p>
            )}
          </div>

          {/* Execution Steps Log */}
          <div className="bg-white dark:bg-gray-900 rounded-xl p-4 border border-gray-200 dark:border-gray-800 shadow-sm space-y-2">
            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
              <Activity size={14} className="text-emerald-500" />
              <span>Execution Telemetry</span>
            </h3>

            {executionLogs.length > 0 ? (
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {executionLogs.map((log, i) => (
                  <div key={i} className="p-2 bg-gray-50 dark:bg-gray-800/70 rounded-lg text-[11px] space-y-0.5 border border-gray-100 dark:border-gray-700/50">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="text-gray-800 dark:text-gray-200 truncate">{log.node_label}</span>
                      <span className="text-emerald-600 dark:text-emerald-400 text-[10px] shrink-0 font-mono">
                        ✓ {log.duration_seconds}s
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-500">{log.log_message}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-400">Run the visual pipeline to see live step execution logs.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default VisualPipelineCanvas;
