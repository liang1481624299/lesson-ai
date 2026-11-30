import React, { useEffect, useRef, useState, useCallback, useMemo, useLayoutEffect } from 'react';
import * as d3 from 'd3';
import type { KnowledgeNode, KnowledgeGraph as KG } from '@/types';
import { ZoomIn, ZoomOut, Maximize, RotateCcw, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface KnowledgeGraphProps {
  data: KG;
  width?: number;
  height?: number;
  onNodeClick?: (node: KnowledgeNode) => void;
}

const getLinkEndpointId = (endpoint: string | KnowledgeNode) => (
  typeof endpoint === 'string' ? endpoint : endpoint.id
);

const evaluateGraphDensity = (nodeCount: number, linkCount: number) => {
  if (nodeCount <= 1) return 0;
  const maxUndirectedLinks = (nodeCount * (nodeCount - 1)) / 2;
  return linkCount / maxUndirectedLinks;
};

const nodeColors: Record<string, string> = {
  主题: '#2563eb',
  主题活动: '#0ea5e9',
  内容模块: '#0891b2',
  学习主题: '#14b8a6',
  学习领域: '#0d9488',
  学情特点: '#84cc16',
  学段: '#f59e0b',
  学科: '#7c3aed',
  学科大概念: '#9333ea',
  年级课程: '#64748b',
  核心知识点: '#16a34a',
  核心素养: '#db2777',
  知识点: '#22c55e',
  素养目标: '#f97316',
  课程内容: '#eab308',
  课程总目标: '#dc2626',
  课程模块: '#ea580c',
};

const nodeSizes: Record<string, number> = {
  主题: 28,
  主题活动: 24,
  内容模块: 21,
  学习主题: 20,
  学习领域: 22,
  学情特点: 16,
  学段: 23,
  学科: 24,
  学科大概念: 20,
  年级课程: 18,
  核心知识点: 15,
  核心素养: 19,
  知识点: 13,
  素养目标: 17,
  课程内容: 16,
  课程总目标: 25,
  课程模块: 21,
};

export const KnowledgeGraph: React.FC<KnowledgeGraphProps> = ({
  data,
  width = 800,
  height = 500,
  onNodeClick,
}) => {
const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const simulationRef = useRef<d3.Simulation<any, any> | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [zoom, setZoom] = useState(1);
  const [selectedNode, setSelectedNode] = useState<KnowledgeNode | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [, setDimensions] = useState({ width, height });

  const validLinks = useMemo(() => {
    const nodeMap = new Map(data.nodes.map(node => [node.id, node]));
    return data.links.filter(link => {
      const sourceId = getLinkEndpointId(link.source);
      const targetId = getLinkEndpointId(link.target);
      return nodeMap.has(sourceId) && nodeMap.has(targetId);
    });
  }, [data]);

  const renderGraph = useMemo(() => {
    const adjacency = new Map<string, Set<string>>();
    data.nodes.forEach(node => {
      adjacency.set(node.id, new Set());
    });

    validLinks.forEach(link => {
      const sourceId = getLinkEndpointId(link.source);
      const targetId = getLinkEndpointId(link.target);
      adjacency.get(sourceId)?.add(targetId);
      adjacency.get(targetId)?.add(sourceId);
    });

    const visited = new Set<string>();
    const components: string[][] = [];
    data.nodes.forEach(node => {
      if (visited.has(node.id)) return;
      const queue = [node.id];
      const component: string[] = [];
      visited.add(node.id);

      while (queue.length > 0) {
        const current = queue.shift()!;
        component.push(current);
        adjacency.get(current)?.forEach(next => {
          if (!visited.has(next)) {
            visited.add(next);
            queue.push(next);
          }
        });
      }

      components.push(component);
    });

    const density = evaluateGraphDensity(data.nodes.length, validLinks.length);

    return {
      nodes: data.nodes,
      links: validLinks,
      density,
      originalNodeCount: data.nodes.length,
      originalLinkCount: data.links.length,
      componentCount: components.length,
      invalidLinkCount: data.links.length - validLinks.length,
    };
  }, [data, validLinks]);

  if (renderGraph.invalidLinkCount > 0) {
    console.warn(`过滤了 ${renderGraph.invalidLinkCount} 条无效的link`);
  }

  // Update dimensions when container is available
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const containerWidth = containerRef.current.clientWidth;
        const containerHeight = containerRef.current.clientHeight;
        // 限制最大高度，防止无限增长
        const boundedHeight = Math.min(containerHeight, 800);
        if (containerWidth > 0 && boundedHeight > 0) {
          setDimensions((previous) => {
            if (previous.width === containerWidth && previous.height === boundedHeight) {
              return previous;
            }
            return { width: containerWidth, height: boundedHeight };
          });
        }
      }
    };

    updateDimensions();
    const observer = new ResizeObserver(updateDimensions);
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    return () => observer.disconnect();
  }, [width, height]);

  const initGraph = useCallback(() => {
    if (!svgRef.current || renderGraph.nodes.length === 0) return;

    // 关键修复：完全从DOM直接读取尺寸，不依赖dimensions state，避免死循环和闭包陷阱
    let graphWidth: number;
    let graphHeight: number;

    if (isFullscreen && document.fullscreenElement) {
      graphWidth = window.innerWidth - 40;
      graphHeight = window.innerHeight - 120;
    } else if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      graphWidth = rect.width;
      graphHeight = Math.min(rect.height, 800); // 限制最大高度
    } else {
      // 降级方案：使用默认尺寸
      graphWidth = 800;
      graphHeight = 500;
    }

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    // 更新 SVG 尺寸
    svg.attr('width', graphWidth).attr('height', graphHeight);

    // 为节点分配随机初始位置，避免所有节点重叠在(0,0)
    type PositionedNode = KnowledgeNode & { x: number; y: number; fx?: number | null; fy?: number | null };
    const nodesWithPosition: PositionedNode[] = renderGraph.nodes.map(node => ({
      ...node,
      x: graphWidth / 2 + (Math.random() - 0.5) * graphWidth * 0.6,
      y: graphHeight / 2 + (Math.random() - 0.5) * graphHeight * 0.6,
    } as PositionedNode));

    // 关键修复：基于nodesWithPosition创建映射，确保连线引用的是带位置的节点对象
    const nodeMap = new Map(nodesWithPosition.map(n => [n.id, n]));

    const processedLinks = renderGraph.links.map(link => ({
      ...link,
      source: nodeMap.get(getLinkEndpointId(link.source)) || link.source,
      target: nodeMap.get(getLinkEndpointId(link.target)) || link.target,
    }));

    const zoomBehavior = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 3])
      .on('zoom', (event) => {
        if (gRef.current) {
          d3.select(gRef.current).attr('transform', event.transform.toString());
        }
        setZoom(event.transform.k);
      });

    zoomBehaviorRef.current = zoomBehavior;
    svg.call(zoomBehavior);

    const g = svg.append('g');
    gRef.current = g.node() as SVGGElement;

    // 箭头标记
    // svg.append('defs')
    //   .selectAll('marker')
    //   .data(['arrow'])
    //   .enter()
    //   .append('marker')
    //   .attr('id', 'arrow')
    //   .attr('viewBox', '0 -5 10 10')
    //   .attr('refX', 28)
    //   .attr('refY', 0)
    //   .attr('markerWidth', 6)
    //   .attr('markerHeight', 6)
    //   .attr('orient', 'auto')
    //   .append('path')
    //   .attr('d', 'M0,-5L10,0L0,5')
    //   .attr('fill', '#94a3b8');

    // 第一遍：统计每对节点之间的连线总数
    const linkCountMap = new Map<string, number>();
    processedLinks.forEach(link => {
      const sourceId = getLinkEndpointId(link.source as string | KnowledgeNode);
      const targetId = getLinkEndpointId(link.target as string | KnowledgeNode);
      const key = sourceId < targetId ? `${sourceId}-${targetId}` : `${targetId}-${sourceId}`;
      linkCountMap.set(key, (linkCountMap.get(key) || 0) + 1);
    });

    // 第二遍：为每条连线分配索引
    const linkIndexMap = new Map<string, number>();
    const linksWithIndex = processedLinks.map((link, index) => {
      const sourceId = getLinkEndpointId(link.source as string | KnowledgeNode);
      const targetId = getLinkEndpointId(link.target as string | KnowledgeNode);
      const key = sourceId < targetId ? `${sourceId}-${targetId}` : `${targetId}-${sourceId}`;

      const currentIndex = linkIndexMap.get(key) || 0;
      linkIndexMap.set(key, currentIndex + 1);

      return {
        ...link,
        linkIndex: index,
        duplicateIndex: currentIndex,
        duplicateTotal: linkCountMap.get(key) || 1,
      };
    });

    // 连线（使用贝塞尔曲线避免重叠）
    const link = g
      .append('g')
      .attr('class', 'links')
      .selectAll('path')
      .data(linksWithIndex)
      .enter()
      .append('path')
      .attr('fill', 'none')
      .attr('stroke', '#94a3b8')
      .attr('stroke-width', 1.5)
      .attr('stroke-opacity', 0.5);

    // 连线标签
    const linkLabel = g
      .append('g')
      .attr('class', 'link-labels')
      .selectAll('text')
      .data(linksWithIndex.filter((l) => l.label || ''))
      .enter()
      .append('text')
      .attr('font-size', 9)
      .attr('fill', '#64748b')
      .attr('text-anchor', 'middle')
      .attr('dy', -8)
      .text((l) => {
        const typeLabel = l.label || '';
        const decsLabel = l.decs || '';
        if (typeLabel && decsLabel) {
          return `${typeLabel}: ${decsLabel}`;
        } else if (decsLabel) {
          return decsLabel;
        }
        return typeLabel;
      });

    // 节点组
    const node = g
      .append('g')
      .attr('class', 'nodes')
      .selectAll('g')
      .data(nodesWithPosition)
      .enter()
      .append('g')
      .attr('cursor', 'pointer')
      .call(
        d3
          .drag<SVGGElement, PositionedNode>()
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

    // 节点圆形
    node
      .append('circle')
      .attr('r', (d) => nodeSizes[d.type] || 18)
      .attr('fill', (d) => nodeColors[d.type] || '#64748b')
      .attr('stroke', (d) => nodeColors[d.type] || '#64748b')
      .attr('stroke-width', 3)
      .style('filter', 'drop-shadow(0 2px 4px rgba(0,0,0,0.15))');

    // 节点图标（类型标记）
    // node
    //   .append('circle')
    //   .attr('r', (d) => (nodeSizes[d.type] || 18) / 10 + 4)
    //   .attr('cx', (d) => (nodeSizes[d.type] || 18) - 6)
    //   .attr('cy', (d) => -(nodeSizes[d.type] || 18) + 6)
    //   .attr('fill', (d) => nodeColors[d.type] || '#64748b')
    //   .attr('stroke', '#fff')
    //   .attr('stroke-width', 1);

    // 节点标签
    node
      .append('text')
      .attr('dy', (d) => (nodeSizes[d.type] || 18) + 14)
      .attr('text-anchor', 'middle')
      .attr('font-size', 12)
      .attr('fill', '#334155')
      .attr('font-weight', 500)
      .text((d) => d.label.length > 8 ? d.label.slice(0, 8) + '...' : d.label);


    // 学科标签
    node
      .append('text')
      .attr('dy', (d) => (nodeSizes[d.type] || 18) + 26)
      .attr('text-anchor', 'middle')
      .attr('font-size', 10)
      .attr('fill', '#64748b')
      .text((d) => d.type || '');


    // 点击事件
    node.on('click', (event, d) => {
      event.stopPropagation();
      setSelectedNode(d);
      onNodeClick?.(d);

      g.selectAll('circle:first-child')
        .attr('stroke-width', 3);
      d3.select(event.currentTarget)
        .select('circle:first-child')
        .attr('stroke-width', 5);
    });

    // 力导向模拟
    const simulation = d3
      .forceSimulation<PositionedNode>(nodesWithPosition)
      .force(
        'link',
        d3.forceLink<PositionedNode, d3.SimulationLinkDatum<PositionedNode>>(
          // processedLinks 包含的 source/target 可能是 string 或 KnowledgeNode
          // 运行时我们确保传入的是已带位置信息的节点，这里做类型断言以满足 d3 的泛型约束
          processedLinks as unknown as d3.SimulationLinkDatum<PositionedNode>[]
        )
          .id(d => (d as any).id)
          .distance(200)
          .strength(0.5)
      )
      .force('charge', d3.forceManyBody().strength(-400))
      .force('center', d3.forceCenter(graphWidth / 2, graphHeight / 2))
      .force('collision', d3.forceCollide().radius(60))
      .alphaDecay(0.05)   // 加快收敛
      .velocityDecay(0.45) // 增大阻尼
      .stop();             // 手动控制 tick

    simulationRef.current = simulation;

    // tick 位置更新逻辑（与原始 .on('tick') 完全一致）
    const updatePositions = () => {
      link.attr('d', (d: any) => {
        const source = d.source;
        const target = d.target;
        if (!source || !target) return '';

        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const dr = Math.sqrt(dx * dx + dy * dy);

        if (d.duplicateTotal > 1 && dr > 0) {
          const offset = (d.duplicateIndex - (d.duplicateTotal - 1) / 2) * 40;
          const mx = (source.x + target.x) / 2;
          const my = (source.y + target.y) / 2;
          const nx = -dy / dr;
          const ny = dx / dr;
          const cx = mx + nx * offset;
          const cy = my + ny * offset;
          return `M${source.x},${source.y}Q${cx},${cy} ${target.x},${target.y}`;
        }
        return `M${source.x},${source.y}L${target.x},${target.y}`;
      });

      linkLabel.attr('transform', (d: any) => {
        const source = d.source;
        const target = d.target;
        if (!source || !target) return 'translate(0,0)';

        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const dr = Math.sqrt(dx * dx + dy * dy);

        let x, y;
        if (d.duplicateTotal > 1 && dr > 0) {
          const offset = (d.duplicateIndex - (d.duplicateTotal - 1) / 2) * 40;
          const mx = (source.x + target.x) / 2;
          const my = (source.y + target.y) / 2;
          const nx = -dy / dr;
          const ny = dx / dr;
          x = mx + nx * offset;
          y = my + ny * offset - 8;
        } else {
          x = (source.x + target.x) / 2;
          y = (source.y + target.y) / 2 - 8;
        }
        return `translate(${x},${y})`;
      });

      node.attr('transform', (d) => `translate(${d.x || 0},${d.y || 0})`);
    };

    // 分批手动 tick：每帧 20 次，200 次共 10 帧 ≈ 160ms
    const TOTAL_TICKS = 200;
    const BATCH = 20;
    let tickCount = 0;

    function batchStep() {
      const end = Math.min(tickCount + BATCH, TOTAL_TICKS);
      while (tickCount < end) { simulation.tick(); tickCount++; }
      updatePositions();
      if (tickCount < TOTAL_TICKS) {
        requestAnimationFrame(batchStep);
      }
    }
    requestAnimationFrame(batchStep);
  }, [renderGraph, onNodeClick, isFullscreen]);

  // Schedule graph initialization after layout so DOM dimensions are ready.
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
    svg.transition().duration(300).call(zoomBehaviorRef.current.transform as any, d3.zoomIdentity);
    setSelectedNode(null);
  }, []);

  const handleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().then(() => {
        setIsFullscreen(false);
      });
    } else {
      containerRef.current.requestFullscreen().then(() => {
        setIsFullscreen(true);
      });
    }
  };

  return (
    <div ref={containerRef} className={`${isFullscreen ? 'fixed inset-0 z-50' : 'relative'} w-full h-full flex flex-col`}>
      <Card className={`${isFullscreen ? 'rounded-none' : ''} w-full h-full border-slate-200 flex flex-col`}>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              <Info className="w-5 h-5 text-blue-500" />
              跨学科知识图谱
            </CardTitle>
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500">
              <Badge variant="secondary" className="text-xs">
                节点 {renderGraph.nodes.length}/{renderGraph.originalNodeCount}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                关系 {renderGraph.links.length}/{renderGraph.originalLinkCount}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                连通分量 {renderGraph.componentCount}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                密度 {renderGraph.density.toFixed(3)}
              </Badge>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={handleZoomIn}
                title="放大"
                disabled={zoom >= 3}
              >
                <ZoomIn className="w-4 h-4" />
              </Button>
              <span className="text-xs text-slate-500 w-12 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleZoomOut}
                title="缩小"
                disabled={zoom <= 0.3}
              >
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
          <div className="flex flex-wrap gap-3">
            {Object.entries(nodeColors).map(([type, color]) => (
              <Badge
                key={type}
                variant="outline"
                className="text-xs flex items-center gap-1"
              >
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: color }}
                />
                {type}
              </Badge>
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-0 flex-1 min-h-0 overflow-hidden">
          <div className="relative w-full h-full overflow-hidden">
            <svg
              ref={svgRef}
              className="bg-slate-50 w-full block"
              style={{ display: 'block', overflow: 'hidden', height: '100%', minHeight: 0 }}
            />
            {selectedNode && (
              <div className="absolute bottom-4 left-4 right-4 bg-white/95 backdrop-blur rounded-lg shadow-lg p-4 border border-slate-200">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <h4 className="font-semibold text-slate-800 pb-1">
                      {selectedNode.label}
                    </h4>
                    <div className="flex gap-2 mt-1">
                      <Badge
                        style={{
                          backgroundColor: nodeColors[selectedNode.type] || '#64748b',
                          color: 'white',
                        }}
                      >
                        {selectedNode.type}
                      </Badge>
                    </div>
                    {selectedNode.desc && (
                      <p className="mt-2 text-sm text-slate-600">
                        {selectedNode.desc}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedNode(null)}
                  >
                    关闭
                  </Button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
