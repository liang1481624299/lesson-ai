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
        messages=[
            {"role": "user", "content": message}
        ],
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
        
        user_message = "你是一袋猫粮"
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
