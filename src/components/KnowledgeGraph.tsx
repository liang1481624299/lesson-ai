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
  concept: 22,
  skill: 18,
  standard: 20,
  objective: 24,
  core: 28,
  subject: 26,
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
  const [zoom, setZoom] = useState(1);
  const [selectedNode, setSelectedNode] = useState<KnowledgeNode | null>(null);

  const initGraph = useCallback(() => {
    if (!svgRef.current || data.nodes.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const zoomBehavior = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 3])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
        setZoom(event.transform.k);
      });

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
      .attr('stroke-width', 1.5)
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
      .text((d) => d.label || '');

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
      .attr('r', (d) => nodeSizes[d.type] || 20)
      .attr('fill', (d) => {
        if (d.subject && subjectColors[d.subject]) {
          return subjectColors[d.subject];
        }
        return nodeColors[d.type] || '#64748b';
      })
      .attr('stroke', (d) => nodeColors[d.type] || '#64748b')
      .attr('stroke-width', 3)
      .style('filter', 'drop-shadow(0 2px 4px rgba(0,0,0,0.15))');

    // 节点图标（类型标记）
    node
      .append('circle')
      .attr('r', 6)
      .attr('cx', (d) => (nodeSizes[d.type] || 20) - 8)
      .attr('cy', (d) => -(nodeSizes[d.type] || 20) + 8)
      .attr('fill', (d) => nodeColors[d.type] || '#64748b')
      .attr('stroke', '#fff')
      .attr('stroke-width', 1);

    // 节点标签
    node
      .append('text')
      .attr('dy', (d) => (nodeSizes[d.type] || 20) + 14)
      .attr('text-anchor', 'middle')
      .attr('font-size', 10)
      .attr('fill', '#334155')
      .attr('font-weight', 500)
      .text((d) => d.label.length > 8 ? d.label.slice(0, 8) + '...' : d.label);

    // 学科标签
    node
      .append('text')
      .attr('dy', (d) => (nodeSizes[d.type] || 20) + 26)
      .attr('text-anchor', 'middle')
      .attr('font-size', 8)
      .attr('fill', '#64748b')
      .text((d) => d.grade || (d.subject || ''));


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
          .distance(100)
      )
      .force('charge', d3.forceManyBody().strength(-400))
      .force('center', d3.forceCenter(width / 2, height / 2))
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
  }, [data, width, height, onNodeClick]);

  useEffect(() => {
    initGraph();

    return () => {
      if (simulationRef.current) {
        simulationRef.current.stop();
      }
    };
  }, [initGraph]);

  const handleZoomIn = () => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.transition().duration(300).call(
      (d3.zoom() as any).transform,
      d3.zoomTransform(svgRef.current).scale(zoom * 1.2)
    );
  };

  const handleZoomOut = () => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.transition().duration(300).call(
      (d3.zoom() as any).transform,
      d3.zoomTransform(svgRef.current).scale(zoom * 0.8)
    );
  };

  const handleReset = () => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.transition().duration(300).call(
      (d3.zoom() as any).transform,
      d3.zoomIdentity
    );
    setSelectedNode(null);
  };

  const handleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      containerRef.current.requestFullscreen();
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
    <div ref={containerRef} className="relative w-full h-full">
      <Card className="w-full h-full border-slate-200">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              <Info className="w-5 h-5 text-blue-500" />
              跨学科知识图谱
            </CardTitle>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" onClick={handleZoomIn} title="放大">
                <ZoomIn className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={handleZoomOut} title="缩小">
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
          <div className="flex flex-wrap gap-2 mt-2">
            {Object.entries(nodeColors).map(([type, color]) => (
              <Badge
                key={type}
                variant="outline"
                className="text-xs flex items-center gap-1"
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: color }}
                />
                {typeLabels[type]}
              </Badge>
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="relative" style={{ width, height }}>
            <svg
              ref={svgRef}
              width={width}
              height={height}
              className="bg-slate-50"
            />
            {selectedNode && (
              <div className="absolute bottom-4 left-4 right-4 bg-white/95 backdrop-blur rounded-lg shadow-lg p-4 border border-slate-200">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <h4 className="font-semibold text-slate-800">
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
                      <Badge variant="outline">{selectedNode.grade}</Badge>
                      <Badge
                        style={{
                          backgroundColor: nodeColors[selectedNode.type],
                          color: 'white',
                        }}
                      >
                        {typeLabels[selectedNode.type]}
                      </Badge>
                    </div>
                    {selectedNode.description && (
                      <p className="mt-2 text-sm text-slate-600">
                        {selectedNode.description}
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
