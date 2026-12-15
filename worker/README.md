# 代理后端部署说明（Cloudflare Worker）

本目录是「东海学长」调用云端大模型的代理层。**API Key 只保存在 Worker 的 Secret 环境变量里**，前端仓库和页面代码中不出现任何密钥。

## 工作流程

浏览器前端 → Cloudflare Worker（注入智谱 Key，转发请求）→ 智谱 GLM 开放接口

前端只与 Worker 对话；Worker 固定使用免费 Flash 模型，限制最大回复长度，按 IP 做基础限流。

## 需要本人完成的步骤

### 1. 申请智谱 API Key（需实名认证）

1. 打开智谱开放平台 https://open.bigmodel.cn ，用手机号注册并登录。
2. 头像 → 账号设置 → 个人认证：填写真实姓名、身份证号，按提示扫码完成人脸核验。
3. 左侧「API Keys」→ 创建新 Key，复制并保存好（密钥仅展示一次）。
4. 模型使用免费的 `glm-4.7-flash`，个人免费用量，有并发和速率限制。

> 实名认证与领取 Key 必须由作者本人完成，无法代办。

### 2. 部署 Worker 代理

方式一：网页端（无需本地安装）

1. 打开 Cloudflare 控制台 https://dash.cloudflare.com ，邮箱注册登录（免费，无需信用卡）。
2. 左侧 Workers & Pages → Create → Worker，命名 `donghai-mentor-agent-proxy`，创建。
3. 进入 Worker → Edit 代码，把本目录 `worker.js` 的全部内容粘贴进去，保存并部署。
4. Worker → Settings → Variables and Secrets → 新增 Secret：
   - 变量名：`ZHIPU_API_KEY`
   - 值：上一步在智谱拿到的 API Key
   - 类型选 Secret，保存。
5. （可选）在普通变量里确认 `MODEL = glm-4.7-flash`。

方式二：命令行

```bash
npm i -g wrangler
wrangler login
cd worker
wrangler secret put ZHIPU_API_KEY
wrangler deploy
```

### 3. 验证代理是否通

浏览器访问 Worker 根路径，例如：

```
https://donghai-mentor-agent-proxy.<你的子域>.workers.dev/
```

返回 `{"ok":true,"service":"donghai-mentor-agent proxy"}` 即部署成功。

### 4. 回填前端并联调

1. 把 Worker 地址填入仓库 `js/config.js`：

```js
window.APP_CONFIG = {
  LLM_ENDPOINT: "https://donghai-mentor-agent-proxy.<你的子域>.workers.dev"
};
```

2. 推送 GitHub 后打开 Pages 页面：知识库能答的问题走本地答复；知识库未收录的问题才经代理调用模型；代理超时或报错时自动回到本地兜底话术。

## 安全与边界

- `ZHIPU_API_KEY` 是 Secret，不要写进 `wrangler.toml`、不要提交到 Git、不要出现在前端代码里。
- 前端知识库命中、隐私与违规问题都不会把内容发送给云端模型。
- 模型答复以知识库为上下文约束；涉及时间、地点、费用、联系方式的信息，答复中仍提示以学校官方通知为准。
- 比赛演示前，在现场网络环境下实测一次对话；Worker 或网络不可用时，页面自动回退本地兜底，不会白屏。
