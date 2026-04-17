import requests

url = "https://api.siliconflow.cn/v1/embeddings"

payload = {
    "model": "netease-youdao/bce-embedding-base_v1",
    "input": "测试",
}
headers = {
    "Authorization": "Bearer sk-fumxxchpwdbjdbafghrscqucxypfmkeihfsbfaczakrennes",
    "Content-Type": "application/json",
}

response = requests.post(url, json=payload, headers=headers)

print(response.text)
