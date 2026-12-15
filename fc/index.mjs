'use strict';
// 东海学长 · 大模型代理后端（阿里云函数计算 FC，Node.js 18/20 内置运行时，ES Module）
// 作用：保管智谱 API Key，向前端转发对话请求；Key 只存在函数环境变量里，不进入前端仓库与页面。
// 运行方式：HTTP 触发器 Web 函数；入口 index.handler。

const UPSTREAM = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
const DEFAULT_MODEL = 'glm-4-flash';

// 跨域来源（ACAO）由 FC HTTP 触发器网关统一注入，函数内不要再返回 ACAO，
// 否则会与网关注入的具体站点 origin 叠加成两个值，浏览器判定 CORS 失败。
const CORS_HEADERS = {
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function json(statusCode, obj) {
  return {
    statusCode: statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    body: JSON.stringify(obj)
  };
}

function readMethod(req) {
  return (req.requestContext && req.requestContext.http && req.requestContext.http.method)
    || req.httpMethod || req.method || 'GET';
}

export const handler = async (event, context) => {
  let req;
  try {
    const raw = Buffer.isBuffer(event)
      ? event.toString('utf-8')
      : (typeof event === 'string' ? event : JSON.stringify(event));
    req = JSON.parse(raw);
  } catch (e) {
    return json(400, { error: 'bad event' });
  }

  const method = readMethod(req);

  // 跨域预检
  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  if (method === 'GET') {
    return json(200, { ok: true, service: 'donghai-mentor-agent proxy (FC)' });
  }
  if (method !== 'POST') {
    return json(405, { error: 'method not allowed' });
  }

  const key = process.env.ZHIPU_API_KEY;
  if (!key) {
    return json(500, { error: 'missing ZHIPU_API_KEY' });
  }

  let raw = req.body || '';
  if (req.isBase64Encoded) {
    raw = Buffer.from(raw, 'base64').toString('utf-8');
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch (e) {
    return json(400, { error: 'bad request body' });
  }

  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  if (messages.length === 0) {
    return json(400, { error: 'messages required' });
  }

  try {
    const upstream = await fetch(UPSTREAM, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key
      },
      body: JSON.stringify({
        model: process.env.MODEL || DEFAULT_MODEL,
        messages: messages,
        temperature: 0.7,
        max_tokens: 512,
        stream: false
      })
    });

    const text = await upstream.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }

    if (!upstream.ok) {
      return json(502, { error: 'upstream error', status: upstream.status, detail: data });
    }

    const content =
      data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : '';

    return json(200, { ok: true, content: content });
  } catch (err) {
    return json(502, { error: 'proxy failed', detail: String((err && err.message) || err) });
  }
};
