// 东海学长 · 前端对话逻辑（本地知识库优先，未命中再经代理调用云端模型，失败回退兜底）
(function () {
  const messagesEl = document.getElementById("messages");
  const formEl = document.getElementById("chat-form");
  const inputEl = document.getElementById("chat-text");
  const suggestionsEl = document.getElementById("suggestions");

  const HISTORY_LIMIT = 6;
  let busy = false;
  const history = [];

  function normalize(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[\s，。？?！!、,.：:；;""''（）()【】~·\-_/]/g, "");
  }

  function scoreEntry(q, entry) {
    let score = 0;
    entry.keywords.forEach(function (k) {
      if (q.includes(normalize(k))) score += 2;
    });
    const eq = normalize(entry.question);
    if (q.includes(eq) || (q.length >= 4 && eq.includes(q))) score += 1;
    return score;
  }

  function answerQuery(raw) {
    const q = normalize(raw);
    if (!q) return null;

    let best = null;
    let bestScore = 0;
    KB_ENTRIES.forEach(function (entry) {
      const s = scoreEntry(q, entry);
      if (s > bestScore) { bestScore = s; best = entry; }
    });

    if (best && bestScore >= 2) return { type: "kb", entry: best };

    if (FALLBACK.privacy.keywords.some(function (k) { return q.includes(normalize(k)); })) {
      return { type: "privacy" };
    }
    if (FALLBACK.violation.keywords.some(function (k) { return q.includes(normalize(k)); })) {
      return { type: "violation" };
    }
    return { type: "gap" };
  }

  function pushHistory(role, content) {
    history.push({ role: role, content: content });
    if (history.length > HISTORY_LIMIT) history.splice(0, history.length - HISTORY_LIMIT);
  }

  function buildSystemPrompt() {
    const kb = KB_ENTRIES.map(function (e, i) {
      return (i + 1) + ". [" + e.category + "] " + e.question + "：" + e.answer;
    }).join("\n");
    return "你是「东海学长」，上海东海职业技术学院在校同学的校园学业与办事问答助手，语气亲切、简洁。\n" +
      "只能依据下面给出的知识库条目回答；知识库没有提到的时间、地点、费用、联系方式或具体规定，不要编造，直接说明暂未收录并建议联系辅导员或对应部门确认。\n" +
      "不回答代写、代考、作弊、违规操作等不符合校规的请求，不评价具体教师、同学或部门。\n" +
      "涉及可能变动的信息，提醒以学校官方通知为准。\n\n【知识库条目】\n" + kb;
  }

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  async function callLlm(userText) {
    const endpoint = (window.APP_CONFIG && window.APP_CONFIG.LLM_ENDPOINT) || "";
    if (!endpoint) throw new Error("endpoint not configured");

    const messages = [{ role: "system", content: buildSystemPrompt() }]
      .concat(history, [{ role: "user", content: userText }]);

    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 12000);
    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: messages }),
        signal: controller.signal
      });
      if (!resp.ok) throw new Error("http " + resp.status);
      const data = await resp.json();
      const content = (data && data.content) ? String(data.content).trim() : "";
      if (!content) throw new Error("empty content");
      return content;
    } finally {
      clearTimeout(timer);
    }
  }

  function addMessage(role, text, tag) {
    const wrap = document.createElement("div");
    wrap.className = "msg " + role;
    if (tag) {
      const t = document.createElement("span");
      t.className = "tag" + (tag === "智能体参考" ? " ai" : "");
      t.textContent = tag;
      wrap.appendChild(t);
    }
    const p = document.createElement("p");
    p.textContent = text;
    wrap.appendChild(p);
    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return wrap;
  }

  async function replyTo(raw) {
    const result = answerQuery(raw);
    if (!result) return;

    const thinking = addMessage("bot", "正在核对知识库…");

    if (result.type === "kb") {
      await delay(300);
      thinking.remove();
      addMessage("bot", result.entry.answer, result.entry.category);
      pushHistory("assistant", result.entry.answer);
      return;
    }

    if (result.type === "privacy" || result.type === "violation") {
      await delay(300);
      thinking.remove();
      const reply = FALLBACK[result.type].reply;
      addMessage("bot", reply, "兜底答复");
      pushHistory("assistant", reply);
      return;
    }

    // 知识缺口：配置了代理则尝试云端模型，超时或报错一律回退本地兜底
    const endpoint = (window.APP_CONFIG && window.APP_CONFIG.LLM_ENDPOINT) || "";
    if (!endpoint) {
      await delay(300);
      thinking.remove();
      addMessage("bot", FALLBACK.gap.reply, "兜底答复");
      pushHistory("assistant", FALLBACK.gap.reply);
      return;
    }

    try {
      const content = await callLlm(raw);
      thinking.remove();
      addMessage("bot", content, "智能体参考");
      pushHistory("assistant", content);
    } catch (err) {
      thinking.remove();
      addMessage("bot", FALLBACK.gap.reply, "兜底答复");
      pushHistory("assistant", FALLBACK.gap.reply);
    }
  }

  async function send(text) {
    const value = String(text || "").trim();
    if (!value || busy) return;
    busy = true;
    inputEl.disabled = true;
    addMessage("user", value);
    pushHistory("user", value);
    inputEl.value = "";
    await replyTo(value);
    busy = false;
    inputEl.disabled = false;
    inputEl.focus();
  }

  // 开场问候
  const greeting = "你好，我是东海学长。报到入学、选课教务、校规校纪、校园生活和常见办事类问题都可以问我；知识库暂未收录的问题，我会建议你联系辅导员或对应部门确认。";
  addMessage("bot", greeting, "学长");
  pushHistory("assistant", greeting);

  // 推荐问题
  SUGGESTIONS.forEach(function (s) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = s;
    chip.addEventListener("click", function () { send(s); });
    suggestionsEl.appendChild(chip);
  });

  formEl.addEventListener("submit", function (e) {
    e.preventDefault();
    send(inputEl.value);
  });
})();
