// 东海学长 · 大模型代理后端（Cloudflare Worker）
// 作用：保管智谱 API Key，向前端转发对话请求；Key 不进入前端仓库与页面。
// 部署后仅把 Worker 对外地址填进前端 js/config.js，不要在前端写任何密钥。

const UPSTREAM = "https://open.bigmodel.cn/api/paas/v4/chat/completions";
const DEFAULT_MODEL = "glm-4.7-flash";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

// 轻量按 IP 限流（Worker 单实例内存计数，仅作演示环境的基础防护）
const RATE = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const limit = 20; // 每分钟每 IP 最多 20 次
  const rec = RATE.get(ip) || { t: now, n: 0 };
  if (now - rec.t > windowMs) { rec.t = now; rec.n = 0; }
  rec.n += 1;
  RATE.set(ip, rec);
  return rec.n > limit;
}

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS }
  });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }

    const url = new URL(request.url);
    if (url.pathname === "/" && request.method === "GET") {
      return json({ ok: true, service: "donghai-mentor-agent proxy" });
    }
    if (request.method !== "POST") {
      return json({ error: "method not allowed" }, 405);
    }

    const ip = request.headers.get("cf-connecting-ip") || "anon";
    if (rateLimited(ip)) {
      return json({ error: "too many requests" }, 429);
    }

    if (!env.ZHIPU_API_KEY) {
      return json({ error: "proxy not configured: missing ZHIPU_API_KEY" }, 500);
    }

    let body;
    try {
      body = await request.json();
    } catch (e) {
      return json({ error: "bad request body" }, 400);
    }

    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (messages.length === 0) {
      return json({ error: "messages required" }, 400);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    try {
      const upstream = await fetch(UPSTREAM, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${env.ZHIPU_API_KEY}`
        },
        body: JSON.stringify({
          model: env.MODEL || DEFAULT_MODEL,
          messages: messages,
          temperature: 0.7,
          max_tokens: 512,
          stream: false
        }),
        signal: controller.signal
      });

      const text = await upstream.text();
      let data;
      try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }

      if (!upstream.ok) {
        return json({ error: "upstream error", status: upstream.status, detail: data }, 502);
      }

      const content =
        data.choices && data.choices[0] && data.choices[0].message
          ? data.choices[0].message.content
          : "";

      return json({ ok: true, content: content });
    } catch (err) {
      return json({ error: "proxy failed", detail: String((err && err.message) || err) }, 502);
    } finally {
      clearTimeout(timer);
    }
  }
};
