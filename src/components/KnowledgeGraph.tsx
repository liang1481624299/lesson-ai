import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as d3 from 'd3';
import type { KnowledgeNode, KnowledgeLink, KnowledgeGraph as KG } from '@/types';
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

const nodeColors: Record<string, string> = {
  concept: '#3b82f6',
  skill: '#10b981',
  standard: '#8b5cf6',
  objective: '#f59e0b',
  core: '#ec4899',
  subject: '#6366f1',
};

const subjectColors: Record<string, string> = {
  '物理': '#ef4444',
  '数学': '#3b82f6',
  '化学': '#10b981',
  '生物': '#22c55e',
  '地理': '#8b5cf6',
  '信息技术': '#f59e0b',
  '通用技术': '#ec4899',
  '美术': '#06b6d4',
  '音乐': '#84cc16',
  '体育': '#f97316',
  '历史': '#6366f1',
  '科学': '#14b8a6',
};

const nodeSizes: Record<string, number> = {
  concept: 20,
  skill: 16,
  standard: 18,
  objective: 22,
  core: 26,
  subject: 24,
};

export const KnowledgeGraph: React.FC<KnowledgeGraphProps> = ({
  data,
  width = 800,
  height = 500,
  onNodeClick,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const simulationRef = useRef<d3.Simulation<KnowledgeNode, KnowledgeLink> | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [zoom, setZoom] = useState(1);
  const [selectedNode, setSelectedNode] = useState<KnowledgeNode | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // 获取实际的图表尺寸
  const getGraphDimensions = useCallback(() => {
    if (isFullscreen && document.fullscreenElement) {
      return {
        width: window.innerWidth - 40,
        height: window.innerHeight - 120,
      };
    }
    return { width, height };
  }, [isFullscreen, width, height]);

  const initGraph = useCallback(() => {
    if (!svgRef.current || data.nodes.length === 0) return;

    const { width: graphWidth, height: graphHeight } = getGraphDimensions();
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    // 更新 SVG 尺寸
    svg.attr('width', graphWidth).attr('height', graphHeight);

    const zoomBehavior = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 3])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
        setZoom(event.transform.k);
      });

    zoomBehaviorRef.current = zoomBehavior;
    svg.call(zoomBehavior);

    const g = svg.append('g');

    // 箭头标记
    svg.append('defs')
      .selectAll('marker')
      .data(['arrow'])
      .enter()
      .append('marker')
      .attr('id', 'arrow')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 28)
      .attr('refY', 0)
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M0,-5L10,0L0,5')
      .attr('fill', '#94a3b8');

    // 连线
    const link = g
      .append('g')
      .attr('class', 'links')
      .selectAll('line')
      .data(data.links)
      .enter()
      .append('line')
      .attr('stroke', '#94a3b8')
      .attr('stroke-width', 1.4)
      .attr('stroke-opacity', 0.6)
      .attr('marker-end', 'url(#arrow)');

    // 连线标签
    const linkLabel = g
      .append('g')
      .attr('class', 'link-labels')
      .selectAll('text')
      .data(data.links.filter((l) => l.label))
      .enter()
      .append('text')
      .attr('font-size', 9)
      .attr('fill', '#64748b')
      .attr('text-anchor', 'middle')
      .attr('dy', -3)
      .text((l) => l.label || '');

    // 节点组
    const node = g
      .append('g')
      .attr('class', 'nodes')
      .selectAll('g')
      .data(data.nodes)
      .enter()
      .append('g')
      .attr('cursor', 'pointer')
      .call(
        d3
          .drag<SVGGElement, KnowledgeNode>()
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
      .attr('fill', (d) => subjectColors[d.subject] || '#64748b')
      .attr('stroke', (d) => subjectColors[d.subject] || '#64748b')
      .attr('stroke-width', 3)
      .style('filter', 'drop-shadow(0 2px 4px rgba(0,0,0,0.15))');

    // 节点图标（类型标记）
    node
      .append('circle')
      .attr('r', (d) => (nodeSizes[d.type] || 18) / 10 + 4)
      .attr('cx', (d) => (nodeSizes[d.type] || 18) - 6)
      .attr('cy', (d) => -(nodeSizes[d.type] || 18) + 6)
      .attr('fill', (d) => nodeColors[d.type] || '#64748b')
      .attr('stroke', '#fff')
      .attr('stroke-width', 1);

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
      .text((d) => d.subject || '');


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
      .forceSimulation<KnowledgeNode>(data.nodes)
      .force(
        'link',
        d3
          .forceLink<KnowledgeNode, KnowledgeLink>(data.links)
          .id((d) => d.id)
          .distance(170)
      )
      .force('charge', d3.forceManyBody().strength(-100))
      .force('center', d3.forceCenter(graphWidth / 2, graphHeight / 2))
      .force('collision', d3.forceCollide().radius(50));

    simulationRef.current = simulation;

    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (typeof d.source === 'string' ? 0 : d.source.x || 0))
        .attr('y1', (d) => (typeof d.source === 'string' ? 0 : d.source.y || 0))
        .attr('x2', (d) => (typeof d.target === 'string' ? 0 : d.target.x || 0))
        .attr('y2', (d) => (typeof d.target === 'string' ? 0 : d.target.y || 0));

      linkLabel
        .attr(
          'x',
          (d) =>
            (((typeof d.source === 'string' ? 0 : d.source.x) || 0) +
              ((typeof d.target === 'string' ? 0 : d.target.x) || 0)) /
            2
        )
        .attr(
          'y',
          (d) =>
            (((typeof d.source === 'string' ? 0 : d.source.y) || 0) +
              ((typeof d.target === 'string' ? 0 : d.target.y) || 0)) /
            2
        );

      node.attr('transform', (d) => `translate(${d.x || 0},${d.y || 0})`);
    });
  }, [data, getGraphDimensions, onNodeClick]);

  useEffect(() => {
    initGraph();

    return () => {
      if (simulationRef.current) {
        simulationRef.current.stop();
      }
    };
  }, [initGraph]);

  const handleZoomIn = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    const svg = d3.select(svgRef.current);
    const currentTransform = d3.zoomTransform(svgRef.current);
    const newScale = Math.min(currentTransform.k * 1.2, 3);

    svg
      .transition()
      .duration(300)
      .call(
        zoomBehaviorRef.current.transform as any,
        d3.zoomIdentity
          .translate(currentTransform.x, currentTransform.y)
          .scale(newScale)
      );
  };

  const handleZoomOut = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    const svg = d3.select(svgRef.current);
    const currentTransform = d3.zoomTransform(svgRef.current);
    const newScale = Math.max(currentTransform.k * 0.8, 0.3);

    svg
      .transition()
      .duration(300)
      .call(
        zoomBehaviorRef.current.transform as any,
        d3.zoomIdentity
          .translate(currentTransform.x, currentTransform.y)
          .scale(newScale)
      );
  };

  const handleReset = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    const currentTransform = d3.zoomTransform(svgRef.current);
    const svg = d3.select(svgRef.current);

    svg
      .transition()
      .duration(300)
      .call(
        zoomBehaviorRef.current.transform as any,
        d3.zoomIdentity
          .translate(currentTransform.x, currentTransform.y)
          .scale(1)
      );

    setSelectedNode(null);
  };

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

  const typeLabels: Record<string, string> = {
    concept: '核心概念',
    skill: '技能要求',
    standard: '学业标准',
    objective: '培养目标',
    core: '核心主题',
    subject: '学科领域',
  };

  return (
    <div ref={containerRef} className={`${isFullscreen ? 'fixed inset-0 z-50' : 'relative'} w-full h-full`}>
      <Card className={`${isFullscreen ? 'rounded-none' : ''} w-full h-full border-slate-200`}>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              <Info className="w-5 h-5 text-blue-500" />
              跨学科知识图谱
            </CardTitle>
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
                {typeLabels[type]}
              </Badge>
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="relative" style={{ width: getGraphDimensions().width, height: getGraphDimensions().height }}>
            <svg
              ref={svgRef}
              width={getGraphDimensions().width}
              height={getGraphDimensions().height}
              className="bg-slate-50"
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
                          backgroundColor: subjectColors[selectedNode.subject] || '#64748b',
                          color: 'white',
                        }}
                      >
                        {selectedNode.subject}
                      </Badge>
                      <Badge
                        style={{
                          backgroundColor: nodeColors[selectedNode.type],
                          color: 'white',
                        }}
                      >
                        {typeLabels[selectedNode.type]}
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

export default KnowledgeGraph;
