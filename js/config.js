// 前端接入配置
// 代理后端部署在阿里云函数计算 FC（代码见 fc/），对外地址填入 LLM_ENDPOINT。
// 留空字符串时，页面纯本地知识库运行，不调用任何云端大模型接口。
window.APP_CONFIG = {
  LLM_ENDPOINT: "https://mentor-nt-proxy-awravsygcb.cn-hangzhou.fcapp.run"
};
