// 前端接入配置
// 部署代理后端（worker/）后，把 Worker 对外地址填到 LLM_ENDPOINT，例如：
//   "https://donghai-mentor-agent-proxy.<你的子域>.workers.dev"
// 留空字符串时，页面纯本地知识库运行，不调用任何云端大模型接口。
window.APP_CONFIG = {
  LLM_ENDPOINT: ""
};
