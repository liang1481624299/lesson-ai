import React, { useEffect, useRef, useState, useCallback, useMemo, useLayoutEffect } from 'react';
import * as d3 from 'd3';
import { ZoomIn, ZoomOut, Maximize, RotateCcw, Info, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface GraphNode {
  id: string;
  label: string;
  desc?: string;
  type: string;
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
  isMatch?: boolean;
}

interface GraphLink {
  id: string;
  source: string | GraphNode;
  target: string | GraphNode;
  type?: string;
  label?: string;
  desc?: string;
  decs?: string;
}

const nodeColors: Record<string, string> = {
  Topic: '#3b82f6',
  Theme: '#fb2638',
  Stage: '#f59e0b',
  Grade: '#64748b',
  Subject: '#8b5cf6',
  Field: '#14b8a6',
  KnowledgePoint: '#22c55e',
  CoreLiteracy: '#ec4899',
  CourseObjective: '#f97316',
  QualityStandard: '#6366f6',
  学习领域: '#3b82f6',
  学习主题: '#8b5cf6',
  知识点: '#10b981',
  质量标准: '#f59e0b',
  学习水平: '#64748b',
  default: '#94a3b8',
};

const nodeSizes: Record<string, number> = {
  Topic: 22,
  Theme: 22,
  Stage: 16,
  Grade: 14,
  Subject: 12,
  Field: 10,
  KnowledgePoint: 8,
  CoreLiteracy: 10,
  CourseObjective: 10,
  QualityStandard: 12,
  学习领域: 22,
  学习主题: 18,
  知识点: 12,
  质量标准: 14,
  学习水平: 10,
  default: 10,
};

const typeLabels: Record<string, string> = {
  Topic: "话题",
  Theme: "主题",
  Subject: "学科",
  Stage: "学段",
  Grade: "年级",
  Field: "领域",
  KnowledgePoint: "知识点",
  CoreLiteracy: "核心素养",
  CourseObjective: "课程目标",
  QualityStandard: "质量标准",
  学习领域: "学习领域",
  学习主题: "学习主题",
  知识点: "知识点",
  质量标准: "质量标准",
  学习水平: "学习水平",
};

const relations: Record<string, string> = {
  "包含": "包含",
  "需达到": "需达到",
  "属于": "属于",
  "相关": "相关",
};

export const KnowledgeGraphPanorama: React.FC = () => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const simulationRef = useRef<d3.Simulation<GraphNode, GraphLink> | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [zoom, setZoom] = useState(1);
  const [data, setData] = useState<{ nodes: GraphNode[]; links: GraphLink[] } | null>(null);
  const [dimensions, setDimensions] = useState({ width: 1200, height: 700 });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [isFullscreen, _setIsFullscreen] = useState(false);
  const setIsFullscreen = (value: boolean) => _setIsFullscreen(value);

  // 使用过滤后的数据或原始数据
  const displayData = useMemo(() => {
    if (!data) return null;
    if (!searchTerm.trim()) return data;

    const term = searchTerm.toLowerCase();
    const matchingNodes = new Set<string>();

    // 找到匹配的节点
    data.nodes.forEach(n => {
      if (n.label.toLowerCase().includes(term) || n.type.toLowerCase().includes(term)) {
        matchingNodes.add(n.id);
      }
    });

    if (matchingNodes.size === 0) {
      return { nodes: [], links: [] };
    }

    // 构建邻接表
    const adjacencyList = new Map<string, Set<string>>();
    const linkMap = new Map<string, GraphLink>();

    data.links.forEach(l => {
      const sourceId = typeof l.source === 'string' ? l.source : (l.source as any)?.id;
      const targetId = typeof l.target === 'string' ? l.target : (l.target as any)?.id;

      if (!adjacencyList.has(sourceId)) {
        adjacencyList.set(sourceId, new Set());
      }
      if (!adjacencyList.has(targetId)) {
        adjacencyList.set(targetId, new Set());
      }

      adjacencyList.get(sourceId)!.add(targetId);
      adjacencyList.get(targetId)!.add(sourceId);

      const linkKey = `${sourceId}-${targetId}`;
      linkMap.set(linkKey, l);
      linkMap.set(`${targetId}-${sourceId}`, l);
    });

    // BFS 找到所有连通节点
    const visited = new Set<string>();
    const queue: string[] = Array.from(matchingNodes);
    const connectedNodes = new Set<string>(matchingNodes);

    queue.forEach(nodeId => visited.add(nodeId));

    while (queue.length > 0) {
      const current = queue.shift()!;
      const neighbors = adjacencyList.get(current);

      if (neighbors) {
        neighbors.forEach(neighbor => {
          if (!visited.has(neighbor)) {
            visited.add(neighbor);
            connectedNodes.add(neighbor);
            queue.push(neighbor);
          }
        });
      }
    }

    // 收集连通的节点数据（标记匹配节点）
    const connectedNodeData: GraphNode[] = [];
    data.nodes.forEach(n => {
      if (connectedNodes.has(n.id)) {
        connectedNodeData.push({
          ...n,
          isMatch: matchingNodes.has(n.id),
        });
      }
    });

    // 收集连通节点之间的链接
    const connectedLinks: GraphLink[] = [];
    data.links.forEach(l => {
      const sourceId = typeof l.source === 'string' ? l.source : (l.source as any)?.id;
      const targetId = typeof l.target === 'string' ? l.target : (l.target as any)?.id;

      if (connectedNodes.has(sourceId) && connectedNodes.has(targetId)) {
        connectedLinks.push(l);
      }
    });

    return { nodes: connectedNodeData, links: connectedLinks };
  }, [data, searchTerm]);

  const nodeMap = useMemo(() => new Map(displayData?.nodes.map(n => [n.id, n]) || []), [displayData]);
  const validLinks = useMemo(() => {
    if (!displayData) return [];
    return displayData.links.filter(l => {
      const sourceId = typeof l.source === 'string' ? l.source : (l.source as any)?.id;
      const targetId = typeof l.target === 'string' ? l.target : (l.target as any)?.id;
      return nodeMap.has(sourceId) && nodeMap.has(targetId);
    });
  }, [displayData, nodeMap]);

  useEffect(() => {
    fetch('/d3-merged-all-6-car-topic-cleaned.json')
      .then(res => res.json())
      .then(json => {
        const nodes: GraphNode[] = (json.nodes || []).map((n: any) => ({
          id: n.id,
          label: n.label,
          desc: n.desc,
          type: n.type || 'default',
        }));
        const links: GraphLink[] = (json.links || []).map((l: any) => ({
          id: l.id || `${l.source}-${l.target}-${l.label || l.type || ''}`,
          source: l.source,
          target: l.target,
          type: l.label,
          label: l.label,
          desc: l.desc,
          decs: l.decs,
        }));
        setData({ nodes, links });
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };
    updateDimensions();
    const observer = new ResizeObserver(updateDimensions);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const getGraphDimensions = useCallback(() => {
    if (isFullscreen && document.fullscreenElement) {
      return { width: window.innerWidth - 40, height: window.innerHeight - 120 };
    }
    return dimensions;
  }, [isFullscreen, dimensions]);

  const initGraph = useCallback(() => {
    if (!svgRef.current || !displayData || displayData.nodes.length === 0) return;

    const { width: graphWidth, height: graphHeight } = getGraphDimensions();
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    svg.attr('width', graphWidth).attr('height', graphHeight);

    // 注入搜索高亮 SVG 滤镜（金色脉冲光晕）
    const defs = svg.append('defs');
    const glowFilter = defs.append('filter')
      .attr('id', 'glow')
      .attr('x', '-50%').attr('y', '-50%')
      .attr('width', '200%').attr('height', '200%');
    const feBlur = glowFilter.append('feGaussianBlur')
      .attr('in', 'SourceAlpha')
      .attr('stdDeviation', '4')
      .attr('result', 'blur');
    feBlur.append('animate')
      .attr('attributeName', 'stdDeviation')
      .attr('values', '3;6;3')
      .attr('dur', '2s')
      .attr('repeatCount', 'indefinite');
    glowFilter.append('feFlood')
      .attr('flood-color', '#fbbf24')
      .attr('flood-opacity', '0.7')
      .attr('result', 'color');
    glowFilter.append('feComposite')
      .attr('in', 'color')
      .attr('in2', 'blur')
      .attr('operator', 'in')
      .attr('result', 'glow');
    const glowMerge = glowFilter.append('feMerge');
    glowMerge.append('feMergeNode').attr('in', 'glow');
    glowMerge.append('feMergeNode').attr('in', 'SourceGraphic');

    const nodeMapLocal = new Map(displayData.nodes.map(n => [n.id, n]));
    const processedLinks = validLinks.map(link => ({
      ...link,
      source: nodeMapLocal.get(typeof link.source === 'string' ? link.source : (link.source as any)?.id) || link.source,
      target: nodeMapLocal.get(typeof link.target === 'string' ? link.target : (link.target as any)?.id) || link.target,
    }));

    const zoomBehavior = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4])
      .on('zoom', (event) => {
        if (gRef.current) {
          d3.select(gRef.current).attr('transform', event.transform.toString());
        }
        setZoom(event.transform.k);
      });

    zoomBehaviorRef.current = zoomBehavior;
    svg.call(zoomBehavior);

    // 延迟设置初始缩放到10%，确保zoom行为已初始化
    setTimeout(() => {
      if (svgRef.current) {
        const svg2 = d3.select(svgRef.current);
        const t = d3.zoomIdentity
          .translate(graphWidth / 2, graphHeight / 2)
          .scale(0.1);
        svg2.transition()
          .duration(300)
          .call(zoomBehavior.transform as any, t)
          .on('end', () => {
            g.attr('opacity', 1);
          });
      }
    }, 50);

    const g = svg.append('g').attr('opacity', 0);
    gRef.current = g.node() as SVGGElement;

    const link = g
      .append('g')
      .attr('class', 'links')
      .selectAll('line')
      .data(processedLinks)
      .enter()
      .append('line')
      .attr('stroke', '#94a3b8')
      .attr('stroke-width', 1.5)
      .attr('stroke-opacity', 0.5);

    const linkLabel = g
      .append('g')
      .attr('class', 'link-labels')
      .selectAll('text')
      .data(processedLinks.filter(l => relations[l.type || ''] || l.desc || l.decs))
      .enter()
      .append('text')
      .attr('font-size', 9)
      .attr('fill', '#64748b')
      .attr('text-anchor', 'middle')
      .attr('dy', -3)
      .text(l => relations[l.type || ''] || l.desc || l.decs || '');

    const node = g
      .append('g')
      .attr('class', 'nodes')
      .selectAll('g')
      .data(displayData.nodes)
      .enter()
      .append('g')
      .attr('cursor', 'pointer')
      .call(
        d3.drag<SVGGElement, GraphNode>()
          .on('start', (event, d) => {
            if (!event.active && simulationRef.current) {
              simulationRef.current.alphaTarget(0.3).restart();
            }
            d.fx = d.x;
            d.fy = d.y;
          })
          .on('drag', (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on('end', (event, d) => {
            if (!event.active && simulationRef.current) {
              simulationRef.current.alphaTarget(0);
            }
            d.fx = null;
            d.fy = null;
          })
      );

    // 匹配节点：金色描边 + 脉冲光晕 + 放大；非匹配节点：半透明
    const hasAnyMatch = displayData.nodes.some(n => n.isMatch !== undefined);
    node
      .append('circle')
      .attr('r', d => {
        const base = nodeSizes[d.type] || nodeSizes.default;
        return d.isMatch ? base * 1.25 : base;
      })
      .attr('fill', d => nodeColors[d.type] || nodeColors.default)
      .attr('stroke', d => d.isMatch ? '#fbbf24' : (nodeColors[d.type] || nodeColors.default))
      .attr('stroke-width', d => d.isMatch ? 5 : 3)
      .style('filter', d => d.isMatch ? 'url(#glow)' : 'drop-shadow(0 2px 4px rgba(0,0,0,0.15))');
    node.attr('opacity', d => (hasAnyMatch && !d.isMatch) ? 0.4 : 1);

    node
      .append('text')
      .attr('dy', d => (nodeSizes[d.type] || nodeSizes.default) + 14)
      .attr('text-anchor', 'middle')
      .attr('font-size', 11)
      .attr('fill', '#334155')
      .attr('font-weight', 500)
      .text(d => d.label.length > 8 ? d.label.slice(0, 8) + '...' : d.label);

    node
      .append('text')
      .attr('dy', d => (nodeSizes[d.type] || nodeSizes.default) + 26)
      .attr('text-anchor', 'middle')
      .attr('font-size', 10)
      .attr('fill', '#64748b')
      .text(d => typeLabels[d.type] || '');

    node.on('click', (event, d) => {
      event.stopPropagation();
      setSelectedNode(d);
      // 恢复所有节点的基础描边（保持匹配节点高亮）
      node.selectAll('circle:first-child').attr('stroke-width', (nd: any) => nd.isMatch ? 5 : 3);
      d3.select(event.currentTarget).select('circle:first-child').attr('stroke-width', 6);
    });

    g.on('click', () => setSelectedNode(null));

    const simulation = d3.forceSimulation<GraphNode>(displayData ? displayData.nodes : [])
      .force('link', d3.forceLink<GraphNode, GraphLink>(processedLinks).id(d => d.id).distance(200).strength(0.2))
      .force('charge', d3.forceManyBody().strength(-500))
      .force('center', d3.forceCenter(graphWidth / 2, graphHeight / 2))
      .force('collision', d3.forceCollide().radius(20))
      .alphaDecay(0.05)
      .velocityDecay(0.45)
      .stop();  // 手动控制 tick，不自动运行

    simulationRef.current = simulation;

    // 分批手动 tick：每帧跑 20 次迭代，200 次共 10 帧 ≈ 160ms
    const TOTAL_TICKS = 200;
    const BATCH = 20;
    let tickCount = 0;

    function batchStep() {
      const end = Math.min(tickCount + BATCH, TOTAL_TICKS);
      while (tickCount < end) { simulation.tick(); tickCount++; }

      link
        .attr('x1', d => (d.source as any).x || 0)
        .attr('y1', d => (d.source as any).y || 0)
        .attr('x2', d => (d.target as any).x || 0)
        .attr('y2', d => (d.target as any).y || 0);
      linkLabel
        .attr('x', d => (((d.source as any).x || 0) + ((d.target as any).x || 0)) / 2)
        .attr('y', d => (((d.source as any).y || 0) + ((d.target as any).y || 0)) / 2);
      node.attr('transform', d => `translate(${d.x || 0},${d.y || 0})`);

      if (tickCount < TOTAL_TICKS) {
        requestAnimationFrame(batchStep);
      } else if (displayData) {
        // 布局稳定后，自动缩放聚焦到首个匹配节点
        const hasMatches = displayData.nodes.some(n => n.isMatch);
        if (hasMatches && zoomBehaviorRef.current && svgRef.current) {
          const firstMatch = displayData.nodes.find(n => n.isMatch);
          if (firstMatch && firstMatch.x != null && firstMatch.y != null) {
            setTimeout(() => {
              if (!zoomBehaviorRef.current || !svgRef.current) return;
              const { width: gw, height: gh } = getGraphDimensions();
              const t = d3.zoomIdentity
                .translate(gw / 2, gh / 2)
                .scale(0.4)
                .translate(-firstMatch.x!, -firstMatch.y!);
              d3.select(svgRef.current)
                .transition()
                .duration(800)
                .call(zoomBehaviorRef.current.transform as any, t);
            }, 500);
          }
        }
      }
    }
    requestAnimationFrame(batchStep);
}, [displayData, getGraphDimensions, validLinks]);

  // Schedule graph initialization after layout to avoid effect-time state churn.
  useLayoutEffect(() => {
    const animationId = requestAnimationFrame(() => {
      initGraph();
    });

    return () => {
      if (simulationRef.current) {
        simulationRef.current.stop();
      }
      cancelAnimationFrame(animationId);
    };
  }, [initGraph]);

  const handleZoomIn = useCallback(() => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.transition().duration(300).call(
      zoomBehaviorRef.current.scaleBy as any,
      1.2,
      null
    );
  }, []);

  const handleZoomOut = useCallback(() => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.transition().duration(300).call(
      zoomBehaviorRef.current.scaleBy as any,
      0.8,
      null
    );
  }, []);

  const handleReset = useCallback(() => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.transition().duration(300).call(
      zoomBehaviorRef.current.transform as any,
      d3.zoomIdentity
    );
    setSelectedNode(null);
  }, []);

  const handleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      containerRef.current.requestFullscreen();
    }
  }, []);

  useEffect(() => {
    const handleChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleChange);
    return () => document.removeEventListener('fullscreenchange', handleChange);
  }, []);

  const filteredNodesCount = useMemo(() => {
    if (!data) return 0;
    if (!searchTerm.trim()) return data.nodes.length;
    const term = searchTerm.toLowerCase();
    return data.nodes.filter(n =>
      n.label.toLowerCase().includes(term) || n.type.toLowerCase().includes(term)
    ).length;
  }, [data, searchTerm]);

  return (
    <Card className={`${isFullscreen ? 'fixed inset-0 z-50' : 'h-[700px]'} w-full border-slate-200 flex flex-col`}>
      <CardHeader className="pb-2 shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Info className="w-5 h-5 text-blue-500" />
            知识图谱全景
          </CardTitle>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={handleZoomIn} title="放大" disabled={zoom >= 3}>
              <ZoomIn className="w-4 h-4" />
            </Button>
            <span className="text-xs text-slate-500 w-12 text-center">{Math.round(zoom * 100)}%</span>
            <Button variant="ghost" size="icon" onClick={handleZoomOut} title="缩小" disabled={zoom <= 0.3}>
              <ZoomOut className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={handleReset} title="重置">
              <RotateCcw className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={handleFullscreen} title="全屏">
              <Maximize className="w-4 h-4" />
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-2">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-2 top-2.5 w-4 h-4 text-slate-400" />
            <Input placeholder="搜索节点..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-8" />
          </div>
          <span className="text-sm text-slate-500">
            {data && `${filteredNodesCount} / ${data.nodes.length} 个节点`}
          </span>
          {searchTerm.trim() && filteredNodesCount > 0 && (
            <span className="text-xs text-amber-600 font-medium">✦ 匹配节点已高亮</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2 mt-2">
          {Object.entries(typeLabels).slice(0, 10).map(([type, label]) => (
            <div key={type} className="flex items-center gap-1 text-xs">
              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: nodeColors[type] || nodeColors.default }} />
              <span className="text-slate-600">{label}</span>
            </div>
          ))}
        </div>
      </CardHeader>
      <CardContent className="flex-1 min-h-0 p-0 overflow-hidden">
        <div ref={containerRef} className="relative w-full h-full min-h-[500px] bg-slate-50 overflow-hidden">
          <svg ref={svgRef} className="w-full block" style={{ height: '100%', minHeight: 0, display: 'block', overflow: 'hidden' }} />
          {selectedNode && (
            <div className="absolute bottom-4 left-4 right-4 bg-white/95 backdrop-blur rounded-lg shadow-lg p-4 border border-slate-200 max-w-md">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h4 className="font-semibold text-slate-800">{selectedNode.label}</h4>
                  <div className="flex gap-2 mt-1">
                    <span className="text-xs px-2 py-0.5 rounded-full text-white" style={{ backgroundColor: nodeColors[selectedNode.type] || nodeColors.default }}>
                      {typeLabels[selectedNode.type] || selectedNode.type}
                    </span>
                  </div>
                  {selectedNode.desc && <p className="mt-2 text-sm text-slate-600">{selectedNode.desc}</p>}
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedNode(null)}>关闭</Button>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
