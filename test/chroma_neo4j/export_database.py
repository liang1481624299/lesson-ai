#!/usr/bin/env python3
"""
读取 Neo4j 和 Chroma 数据库内容并导出为 HTML 文件
"""
import os
import json
from dotenv import load_dotenv
from neo4j import GraphDatabase
import chromadb

# 加载环境变量
load_dotenv()

class DatabaseExporter:
    """数据库导出器"""
    
    def __init__(self):
        """初始化数据库连接"""
        # Neo4j 连接
        self.neo4j_uri = os.getenv("NEO4J_URI")
        self.neo4j_username = os.getenv("NEO4J_USERNAME")
        self.neo4j_password = os.getenv("NEO4J_PASSWORD")
        self.neo4j_driver = None
        
        # Chroma 连接
        self.chroma_client = None
        
        # 连接数据库
        self._connect_neo4j()
        self._connect_chroma()
    
    def _connect_neo4j(self):
        """连接 Neo4j 数据库"""
        try:
            self.neo4j_driver = GraphDatabase.driver(
                self.neo4j_uri,
                auth=(self.neo4j_username, self.neo4j_password)
            )
            # 测试连接
            self.neo4j_driver.verify_connectivity()
            print("Neo4j 数据库连接成功")
        except Exception as e:
            print(f"Neo4j 数据库连接失败: {str(e)}")
            self.neo4j_driver = None
    
    def _connect_chroma(self):
        """连接 Chroma 数据库"""
        try:
            from chromadb.config import Settings
            settings = Settings(
                anonymized_telemetry=False,
                is_persistent=True,
                persist_directory="./chroma_excel_db"
            )
            from chromadb import Client
            self.chroma_client = Client(settings=settings)
            print("Chroma 数据库连接成功（使用持久化存储）")
        except Exception as e:
            print(f"Chroma 数据库连接失败: {str(e)}")
            self.chroma_client = None
    
    def read_neo4j_data(self):
        """读取 Neo4j 数据库数据"""
        if not self.neo4j_driver:
            return {"error": "Neo4j 数据库未连接"}
        
        try:
            data = {}
            with self.neo4j_driver.session() as session:
                # 获取所有标签
                labels_result = session.run("CALL db.labels()")
                labels = [record["label"] for record in labels_result]
                
                for label in labels:
                    # 获取该标签的所有节点
                    nodes_result = session.run(f"MATCH (n:{label}) RETURN n")
                    nodes = []
                    for record in nodes_result:
                        node = dict(record["n"])
                        nodes.append(node)
                    data[label] = nodes
            
            print(f"成功读取 Neo4j 数据，包含 {len(data)} 个标签")
            return data
        except Exception as e:
            print(f"读取 Neo4j 数据失败: {str(e)}")
            return {"error": str(e)}
    
    def read_chroma_data(self):
        """读取 Chroma 数据库数据"""
        if not self.chroma_client:
            return {"error": "Chroma 数据库未连接"}
        
        try:
            data = {}
            collections = self.chroma_client.list_collections()
            
            for collection in collections:
                collection_name = collection.name
                # 获取集合中的所有文档
                documents = collection.get()
                data[collection_name] = documents
            
            print(f"成功读取 Chroma 数据，包含 {len(data)} 个集合")
            return data
        except Exception as e:
            print(f"读取 Chroma 数据失败: {str(e)}")
            return {"error": str(e)}
    
    def export_to_html(self, neo4j_data, chroma_data, output_file="database_export.html"):
        """导出数据为 HTML 文件"""
        try:
            # 导入时间模块
            import time
            
            # 生成 HTML 内容
            html_content = """
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>数据库导出报告</title>
    <style>
        /* 全局样式 */
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            margin: 0;
            padding: 20px;
            background-color: #f0f2f5;
            color: #333;
            line-height: 1.6;
        }
        
        .container {
            max-width: 1200px;
            margin: 0 auto;
            background-color: white;
            border-radius: 12px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.1);
            overflow: hidden;
        }
        
        /* 头部样式 */
        .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 40px;
            text-align: center;
        }
        
        .header h1 {
            font-size: 2.5rem;
            margin-bottom: 10px;
            font-weight: 600;
        }
        
        .header p {
            font-size: 1.1rem;
            opacity: 0.9;
        }
        
        /* 内容区域 */
        .content {
            padding: 40px;
        }
        
        /* 章节样式 */
        .section {
            margin-bottom: 40px;
            background-color: #f9f9f9;
            border-radius: 8px;
            padding: 30px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.05);
        }
        
        .section h2 {
            color: #4a4a4a;
            margin-bottom: 25px;
            font-size: 1.8rem;
            font-weight: 600;
            border-bottom: 3px solid #667eea;
            padding-bottom: 10px;
        }
        
        .section h3 {
            color: #5a5a5a;
            margin-top: 25px;
            margin-bottom: 15px;
            font-size: 1.3rem;
            font-weight: 500;
        }
        
        .section h4 {
            color: #6a6a6a;
            margin-top: 20px;
            margin-bottom: 10px;
            font-size: 1.1rem;
            font-weight: 500;
        }
        
        /* 表格样式 */
        .data-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
            background-color: white;
            border-radius: 8px;
            overflow: hidden;
            box-shadow: 0 2px 8px rgba(0,0,0,0.08);
        }
        
        .data-table th {
            background-color: #667eea;
            color: white;
            padding: 15px;
            text-align: left;
            font-weight: 600;
            font-size: 0.95rem;
        }
        
        .data-table td {
            padding: 12px 15px;
            border-bottom: 1px solid #e0e0e0;
            font-size: 0.9rem;
        }
        
        .data-table tr:hover {
            background-color: #f5f5f5;
        }
        
        .data-table tr:last-child td {
            border-bottom: none;
        }
        
        /* 卡片样式 */
        .card {
            background-color: white;
            border-radius: 8px;
            padding: 20px;
            margin-top: 15px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.08);
            transition: transform 0.2s ease;
        }
        
        .card:hover {
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(0,0,0,0.12);
        }
        
        /* 错误样式 */
        .error {
            color: #e74c3c;
            font-weight: bold;
            background-color: #fadbd8;
            padding: 15px;
            border-radius: 6px;
            margin-top: 10px;
        }
        
        /* 文档示例样式 */
        .document-example {
            background-color: #f8f9fa;
            border-left: 4px solid #667eea;
            padding: 15px;
            margin: 10px 0;
            border-radius: 0 6px 6px 0;
        }
        
        /* 导出信息样式 */
        .export-info {
            background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
            border-radius: 8px;
            padding: 25px;
            margin-top: 30px;
        }
        
        .export-info p {
            margin: 8px 0;
            font-size: 0.95rem;
        }
        
        .export-info strong {
            color: #4a4a4a;
        }
        
        /* 响应式设计 */
        @media (max-width: 768px) {
            .container {
                margin: 0 10px;
            }
            
            .header {
                padding: 30px 20px;
            }
            
            .header h1 {
                font-size: 2rem;
            }
            
            .content {
                padding: 20px;
            }
            
            .section {
                padding: 20px;
            }
            
            .data-table th,
            .data-table td {
                padding: 10px;
                font-size: 0.85rem;
            }
        }
        
        /* 加载动画 */
        .loading {
            display: inline-block;
            width: 20px;
            height: 20px;
            border: 3px solid rgba(255,255,255,.3);
            border-radius: 50%;
            border-top-color: #fff;
            animation: spin 1s ease-in-out infinite;
        }
        
        @keyframes spin {
            to { transform: rotate(360deg); }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>数据库导出报告</h1>
            <p>全面展示 Neo4j 和 Chroma 数据库的内容</p>
        </div>
        
        <div class="content">
            <!-- Neo4j 数据 -->
            <div class="section">
                <h2>Neo4j 数据库</h2>
                """
            
            # 处理 Neo4j 数据
            if "error" in neo4j_data:
                html_content += f"<div class='error'>{neo4j_data['error']}</div>"
            else:
                for label, nodes in neo4j_data.items():
                    html_content += f"<h3>标签: {label}</h3>"
                    if nodes:
                        html_content += "<table class='data-table'>"
                        # 获取所有属性名
                        keys = set()
                        for node in nodes:
                            keys.update(node.keys())
                        keys = list(keys)
                        
                        # 生成表头
                        html_content += "<tr>"
                        for key in keys:
                            html_content += f"<th>{key}</th>"
                        html_content += "</tr>"
                        
                        # 生成数据行
                        for node in nodes:
                            html_content += "<tr>"
                            for key in keys:
                                value = node.get(key, "-")
                                html_content += f"<td>{value}</td>"
                            html_content += "</tr>"
                        html_content += "</table>"
                    else:
                        html_content += "<div class='card'>无数据</div>"
            
            html_content += """
            </div>
            
            <!-- Chroma 数据 -->
            <div class="section">
                <h2>Chroma 数据库</h2>
                """
            
            # 处理 Chroma 数据
            if "error" in chroma_data:
                html_content += f"<div class='error'>{chroma_data['error']}</div>"
            else:
                for collection_name, collection_data in chroma_data.items():
                    html_content += f"<h3>集合: {collection_name}</h3>"
                    if collection_data:
                        # 显示文档数量
                        if "ids" in collection_data:
                            html_content += f"<div class='card'>文档数量: <strong>{len(collection_data['ids'])}</strong></div>"
                        
                        # 显示前 5 个文档作为示例
                        if "documents" in collection_data and collection_data["documents"]:
                            html_content += "<h4>文档示例:</h4>"
                            for i, doc in enumerate(collection_data["documents"][:5]):
                                html_content += f"<div class='document-example'><strong>文档 {i+1}:</strong> {doc}</div>"
                    else:
                        html_content += "<div class='card'>无数据</div>"
            
            # 添加导出信息
            html_content += """
            </div>
            
            <div class="export-info">
                <h2>导出信息</h2>
                <p>导出时间: """
            html_content += time.strftime('%Y-%m-%d %H:%M:%S')
            html_content += """
</p>
                <p>Neo4j 数据库: """
            html_content += self.neo4j_uri
            html_content += """
</p>
            <p>Chroma 数据库: 内存存储</p>
        </div>
    </div>
</body>
</html>
            """
            
            # 写入文件
            with open(output_file, "w", encoding="utf-8") as f:
                f.write(html_content)
            
            print(f"成功导出数据到 {output_file}")
            return True
        except Exception as e:
            print(f"导出 HTML 文件失败: {str(e)}")
            return False
    
    def close(self):
        """关闭数据库连接"""
        if self.neo4j_driver:
            self.neo4j_driver.close()
            print("Neo4j 数据库连接已关闭")


def main():
    """主函数"""
    print("开始导出数据库内容...")
    
    # 创建导出器
    exporter = DatabaseExporter()
    
    # 读取数据
    neo4j_data = exporter.read_neo4j_data()
    chroma_data = exporter.read_chroma_data()
    
    # 导出为 HTML
    exporter.export_to_html(neo4j_data, chroma_data)
    
    # 关闭连接
    exporter.close()
    
    print("导出完成！")


if __name__ == "__main__":
    main()
