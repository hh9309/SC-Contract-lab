# ContractLab SCM

供应链契约设计与利润协调仿真平台：报童模型、双重边际效应、六大经典契约沙盘推演、蒙特卡洛风险压测、AI 谈判诊断与知识图谱。

## 本地运行

**前置要求：** Node.js 20.19+ 或 22.12+

```bash
npm install
npm run dev
```

启动后访问：**http://localhost:3000**

生产构建：

```bash
npm run build
NODE_ENV=production npm start
```

## 大模型配置

AI 功能（模块 09）的 API-Key 由用户在浏览器端自行填写，不依赖服务端环境变量：

1. 进入「模块 09 · AI 谈判诊断与调优」；
2. 点击右上角齿轮打开「大模型设置」；
3. 手工输入 API-Key，选择大模型后点击「3. 确认大模型」。

支持的模型：

| 模型 | 接口模型 ID | API-Key 获取地址 |
| --- | --- | --- |
| Gemini 3 Flash | `gemini-3-flash-preview` | https://aistudio.google.com/app/apikey |
| DeepSeek-V4-Pro | `deepseek-v4-pro` | https://platform.deepseek.com/api_keys |

API-Key 仅保存在当前浏览器会话的 `sessionStorage` 中，由浏览器直接向所选模型官方接口发起 HTTPS 请求，不会经过或存储于第三方服务器。

## 技术栈

React 19 + Vite + Tailwind CSS 4 + Express（本地 Python 沙箱执行接口）。
