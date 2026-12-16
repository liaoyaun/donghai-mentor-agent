# 东海学长智能体 · 扣子/TRAE 部署成品信息（2026-12-16 定稿）

## 平台与账号
- 平台：TRAE 编程轻量版（原扣子编程，code-lite.trae.cn，字节国内节点）
- 登录账号：燎原（18221400884@163.com），免费版
- 项目名：东海学长智能体
- project_id：7719562000430546978
- 项目后台（编排/部署/分享）：https://code-lite.trae.cn/p/7719562000430546978

## 对外入口（评审可直接打开，免登录）
- **公开 Web SDK 对话链接（永久公开可见）**：
  https://code-lite.trae.cn/web-sdk/7719562000430546978
- 有效期：永久（分享产物 → 设为公开可见 → 有效期选“永久”）
- 实测：国内浏览器可直接打开，对话界面正常，知识库命中、分点作答、官方通知提示齐全。

## 内部 API（仅程序调用，不对外公开，不要写进前端/PPT/信息表）
- 接口：POST https://zwy2wc8zjm.coze.site/stream_run
- 鉴权：Authorization: Bearer <YOUR_TOKEN>，裸域名根路径返回 401，无 Token 不可调。
- 部署域名前缀：zwy2wc8zjm.coze.site

## 模型与工程配置
- 模型：doubao-seed-2-0-lite-260215，温度 0.4
- 短期记忆：滑动窗口保留最近 20 轮对话
- 10 条校园知识库 + 4 类兜底话术 + 开场白 + 4 个推荐问题，固化进 System Prompt
- 版本 commit：6c67401731（feat: 创建东海学长校园学业与办事问答智能体）

## 旧方案处置（已弃用，材料口径需替换）
- 旧阿里云函数计算代理 mentor-agent-proxy（cn-hangzhou.fcapp.run）：欠费停服，2026-12-23 03:00 释放，不再引用。
- 旧智谱 GLM-Flash Key：不写入任何交付物；扣子平台自带模型，无需自备 Key。
- 本地 worker/（Cloudflare 备选）受阻保留，不对外提及。

## 待回填清单
1. B 静态前端（GitHub Pages donghai-mentor-agent）：入口按钮/iframe 指向上述公开 Web SDK 链接；移除旧 FC 地址 config.js。
2. B 在线 Slides（GO5csASvIljl6qdR400cjAvOn4c）与本地 pptx：技术栈口径改为“TRAE 编程轻量版（扣子）托管 + 豆包模型 + 公开 Web SDK 链接”；替换旧 FC 对话截图为新公开链接对话截图。
3. B 信息表（智能体AIGC应用）：平台/入口/模型对应条目同步更新。
