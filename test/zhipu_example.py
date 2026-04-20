"""
智谱清言 API 异步流式调用示例
"""

import os
from dotenv import load_dotenv
from zhipuai import ZhipuAI

# 加载 .env 文件中的环境变量
load_dotenv()


def get_api_key(api_key: str = None) -> str:
    """
    获取 API Key，优先级：参数 > 环境变量 > .env 文件

    Args:
        api_key: 直接传入的 API Key

    Returns:
        API Key 字符串

    Raises:
        ValueError: 当无法获取 API Key 时抛出异常
    """
    # 1. 优先使用传入的参数
    if api_key:
        return api_key

    # 2. 从环境变量读取
    api_key = os.getenv("ZHIPUAI_API_KEY")

    if not api_key:
        raise ValueError(
            "未找到 API Key！\n"
            "请通过以下任一方式设置：\n"
            "1. 创建 .env 文件，添加: ZHIPUAI_API_KEY=your-api-key-here\n"
            "2. 设置环境变量: set ZHIPUAI_API_KEY=your-api-key-here\n"
            "3. 直接在代码中传入 api_key 参数"
        )

    return api_key


def chat_with_zhipu(message: str, api_key: str = None) -> str:
    """
    调用智谱清言进行对话

    Args:
        message: 用户输入的消息
        api_key: 智谱 AI API Key，如果不提供则从环境变量 ZHIPUAI_API_KEY 读取

    Returns:
        智谱清言的回复内容
    """
    # 初始化客户端
    client = ZhipuAI(api_key=api_key)

    # 调用聊天接口
    response = client.chat.completions.create(
        model="glm-4",  # 使用 glm-4 模型
        messages=[{"role": "user", "content": message}],
    )

    # 返回回复内容
    return response.choices[0].message.content


def chat_with_history(messages: list, api_key: str = None) -> str:
    """
    带历史记录的对话

    Args:
        messages: 消息历史列表，格式为 [{"role": "user/assistant", "content": "..."}]
        api_key: 智谱 AI API Key

    Returns:
        智谱清言的回复内容
    """
    client = ZhipuAI(api_key=api_key)

    response = client.chat.completions.create(
        model="glm-4",
        messages=messages,
    )

    return response.choices[0].message.content


def chat_stream(message: str, api_key: str = None):
    """
    流式调用智谱清言（实时输出）

    Args:
        message: 用户输入的消息
        api_key: 智谱 AI API Key，如果不提供则从环境变量/.env文件读取

    Yields:
        逐块返回回复内容
    """
    # 获取 API Key
    api_key = get_api_key(api_key)

    # 初始化客户端
    client = ZhipuAI(api_key=api_key)

    # 调用流式接口
    response = client.chat.completions.create(
        model="glm-4",
        messages=[{"role": "user", "content": message}],
        stream=True,  # 开启流式输出
    )

    # 逐块返回内容
    for chunk in response:
        if chunk.choices[0].delta.content:
            yield chunk.choices[0].delta.content


if __name__ == "__main__":
    try:
        # 流式对话示例
        print("=" * 50)
        print("智谱清言流式对话示例")
        print("=" * 50)

        user_message = """
你是内容相关度比对助手，负责将我提供的主题与JSON数据进行相关度比对，只需要输出百分数。

主题："我是一位高中科学老师，想展开科学主题的备课讨论"

知识图谱的节点JSON数据：
{
  "success": true,
  "nodes": [
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:123",
      "label": "动量守恒（碰撞测试）",
      "type": "KnowledgePoint",
      "desc": "汽车碰撞中的动量变化与安全设计"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:80",
      "label": "物理",
      "type": "Subject",
      "desc": ""
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:116",
      "label": "摩擦力（轮胎与地面）",
      "type": "KnowledgePoint",
      "desc": "影响汽车启动、制动和转弯的力"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:117",
      "label": "惯性（刹车时人体前倾）",
      "type": "KnowledgePoint",
      "desc": "牛顿第一定律在汽车安全中的应用"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:120",
      "label": "光的反射（后视镜）",
      "type": "KnowledgePoint",
      "desc": "平面镜成像与视野"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:121",
      "label": "匀速直线运动与v-t图",
      "type": "KnowledgePoint",
      "desc": "汽车速度随时间变化关系"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:79",
      "label": "汽车",
      "type": "Theme",
      "desc": "以汽车为载体的跨学科STEM教学主题"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:101",
      "label": "高二年级",
      "type": "Grade",
      "desc": ""
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:100",
      "label": "高一年级",
      "type": "Grade",
      "desc": ""
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:103",
      "label": "科学探究",
      "type": "CoreLiteracy",
      "desc": ""
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:90",
      "label": "高中",
      "type": "Stage",
      "desc": ""
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:126",
      "label": "一次函数（路程-时间关系）",
      "type": "KnowledgePoint",
      "desc": "匀速行驶的s-t图像"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:108",
      "label": "应用意识",
      "type": "CoreLiteracy",
      "desc": ""
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:106",
      "label": "科学推理",
      "type": "CoreLiteracy",
      "desc": ""
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:122",
      "label": "牛顿第二定律（启动加速）",
      "type": "KnowledgePoint",
      "desc": "F=ma，发动机牵引力与加速度"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:119",
      "label": "简单机械（方向盘/刹车踏板）",
      "type": "KnowledgePoint",
      "desc": "轮轴和杠杆原理"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:129",
      "label": "锂电池工作原理",
      "type": "KnowledgePoint",
      "desc": "氧化还原反应中的电子转移"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:111",
      "label": "微观探析",
      "type": "CoreLiteracy",
      "desc": ""
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:107",
      "label": "数学建模",
      "type": "CoreLiteracy",
      "desc": ""
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:118",
      "label": "能量转换（动能→内能）",
      "type": "KnowledgePoint",
      "desc": "刹车盘发热、燃油燃烧做功"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:105",
      "label": "模型建构",
      "type": "CoreLiteracy",
      "desc": ""
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:124",
      "label": "安培力（电动车电机）",
      "type": "KnowledgePoint",
      "desc": "磁场对电流的作用驱动车轮"
    },
    {
      "id": "4:12cfebf1-a162-4ffb-aeff-35a7102053a8:104",
      "label": "工程思维",
      "type": "CoreLiteracy",
      "desc": ""
    }
  ]
}"""

        print(f"\n用户: {user_message}")
        print("助手: ", end="", flush=True)

        for chunk in chat_stream(user_message):
            print(chunk, end="", flush=True)

        print()  # 换行

    except ValueError as e:
        print(f"配置错误: {e}")
    except Exception as e:
        print(f"调用失败: {e}")
        import traceback

        traceback.print_exc()
