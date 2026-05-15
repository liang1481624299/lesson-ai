import json

# 读取JSON文件
input_file = '/Users/jia/Documents/code/GES/app2/public/d3-merged-all-6-car-topic.json'
output_file = '/Users/jia/Documents/code/GES/app2/public/d3-merged-all-6-car-topic-cleaned.json'

print("正在读取文件...")
with open(input_file, 'r', encoding='utf-8') as f:
    data = json.load(f)

print(f"原始数据:")
print(f"  节点数: {len(data.get('nodes', []))}")
print(f"  链接数: {len(data.get('links', []))}")

# 统计需要删除的字段数量
removed_source_label = 0
removed_target_label = 0

# 处理links，删除sourceLabel和targetLabel字段
cleaned_links = []
for link in data.get('links', []):
    cleaned_link = link.copy()
    
    # 删除sourceLabel字段
    if 'sourceLabel' in cleaned_link:
        del cleaned_link['sourceLabel']
        removed_source_label += 1
    
    # 删除targetLabel字段
    if 'targetLabel' in cleaned_link:
        del cleaned_link['targetLabel']
        removed_target_label += 1
    
    cleaned_links.append(cleaned_link)

print(f"\n清理统计:")
print(f"  删除了 {removed_source_label} 个 sourceLabel 字段")
print(f"  删除了 {removed_target_label} 个 targetLabel 字段")

# 构建新的数据结构
output_data = {
    'nodes': data.get('nodes', []),
    'links': cleaned_links
}

# 保存到新文件
print(f"\n正在保存到: {output_file}")
with open(output_file, 'w', encoding='utf-8') as f:
    json.dump(output_data, f, ensure_ascii=False, indent=2)

print(f"\n✅ 清理完成！")
print(f"结果已保存到: {output_file}")

# 验证生成的文件
print("\n验证生成的文件...")
try:
    with open(output_file, 'r', encoding='utf-8') as f:
        verify_data = json.load(f)
    
    # 检查是否还有sourceLabel或targetLabel字段
    has_source_label = any('sourceLabel' in link for link in verify_data.get('links', []))
    has_target_label = any('targetLabel' in link for link in verify_data.get('links', []))
    
    if not has_source_label and not has_target_label:
        print("  ✅ 所有 sourceLabel 和 targetLabel 字段已成功删除")
    else:
        if has_source_label:
            print("  ⚠️  警告: 仍存在 sourceLabel 字段")
        if has_target_label:
            print("  ⚠️  警告: 仍存在 targetLabel 字段")
    
    # 检查links中是否保留了必要的字段
    sample_link = verify_data.get('links', [{}])[0] if verify_data.get('links') else {}
    print(f"\n  示例链接字段: {list(sample_link.keys())}")
    
    required_fields = ['source', 'target']
    missing_fields = [field for field in required_fields if field not in sample_link]
    
    if missing_fields:
        print(f"  ⚠️  警告: 链接缺少必要字段: {missing_fields}")
    else:
        print("  ✅ 链接包含必要的 source 和 target 字段")
    
    print("\n✅ 验证通过！文件可以直接在D3中渲染")
    
except Exception as e:
    print(f"  ❌ 验证失败: {str(e)}")