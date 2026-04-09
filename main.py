"""
FastAPI 后端服务 - 智谱清言流式接口
"""
import os
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from zhipuai import ZhipuAI

# 加载环境变量
load_dotenv()

app = FastAPI(title="智谱清言 API 服务", version="1.0.0")


def get_api_key() -> str:
    """获取 API Key"""
    api_key = os.getenv("ZHIPUAI_API_KEY")
    if not api_key:
        raise ValueError("未配置 ZHIPUAI_API_KEY 环境变量")
    return api_key


class ChatRequest(BaseModel):
    """聊天请求模型"""
    message: str
    model: str = "glm-4"
    stream: bool = True


def generate_stream(message: str, model: str = "glm-4"):
    """生成流式响应"""
    try:
        api_key = get_api_key()
        client = ZhipuAI(api_key=api_key)
        
        response = client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": message}],
            stream=True,
        )
        
        for chunk in response:
            if chunk.choices[0].delta.content:
                content = chunk.choices[0].delta.content
                yield f"data: {content}\n\n"
        
        yield "data: [DONE]\n\n"
        
    except Exception as e:
        yield f"data: [ERROR] {str(e)}\n\n"


@app.get("/")
async def root():
    """根路径"""
    return {"message": "智谱清言 API 服务运行中", "docs": "/docs"}


@app.post("/api/chat")
async def chat(request: ChatRequest):
    """
    聊天接口（流式）
    
    返回 Server-Sent Events (SSE) 格式的流式数据
    """
    if not request.stream:
        # 同步模式
        try:
            api_key = get_api_key()
            client = ZhipuAI(api_key=api_key)
            
            response = client.chat.completions.create(
                model=request.model,
                messages=[{"role": "user", "content": request.message}],
                stream=False,
            )
            
            return {"content": response.choices[0].message.content}
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))
    
    # 流式模式
    return StreamingResponse(
        generate_stream(request.message, request.model),
        media_type="text/event-stream"
    )


@app.get("/health")
async def health_check():
    """健康检查"""
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("SERVER_PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
