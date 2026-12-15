// 东海学长 · 前端对话逻辑（本地知识库优先，未命中再经代理调用云端模型，失败回退兜底）
(function () {
  const messagesEl = document.getElementById("messages");
  const formEl = document.getElementById("chat-form");
  const inputEl = document.getElementById("chat-text");
  const suggestionsEl = document.getElementById("suggestions");
  const statsBar = document.getElementById("stats-bar");

  const HISTORY_LIMIT = 6;
  const STORE_KEY = "donghai_agent_stats_v1";
  let busy = false;

  function emptyStats() {
    return { total: 0, kb: 0, ai: 0, fallback: 0, up: 0, down: 0, history: [] };
  }
  function loadStats() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const o = JSON.parse(raw);
        if (o && typeof o === "object") {
          return {
            total: o.total || 0, kb: o.kb || 0, ai: o.ai || 0, fallback: o.fallback || 0,
            up: o.up || 0, down: o.down || 0,
            history: Array.isArray(o.history) ? o.history : []
          };
        }
      }
    } catch (e) {}
    return emptyStats();
  }
  function saveStats() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(stats)); } catch (e) {}
  }

  let stats = loadStats();

  function normalize(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[\s，。？?！!、,.：:；;""''（）()【】~·\-_/]/g, "");
  }

  function charSet(s) {
    const o = {};
    for (let i = 0; i < s.length; i++) o[s[i]] = 1;
    return o;
  }
  // 问句与条目文本的字符重合比例，用于补充识别换一种说法的提问
  function overlap(q, t) {
    if (!q.length || !t.length) return 0;
    const ts = charSet(t);
    let hit = 0;
    for (let i = 0; i < q.length; i++) if (ts[q[i]]) hit++;
    return hit / q.length;
  }

  function scoreEntry(q, entry) {
    let score = 0;
    entry.keywords.forEach(function (k) {
      if (q.includes(normalize(k))) score += 2;
    });
    const eq = normalize(entry.question);
    if (q.includes(eq) || (q.length >= 4 && eq.includes(q))) score += 1;
    if (overlap(q, eq) >= 0.45) score += 1;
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

  function pushHistory(role, content, tag, feedback) {
    stats.history.push({ role: role, content: content, tag: tag || "", feedback: feedback || null });
  if (stats.history.length > 60) stats.history = stats.history.slice(-60);
  }

  // 送模型的最近上下文：从本地记录里取最近的 user/assistant 对
  function recentContext() {
    return stats.history
      .filter(function (h) { return h.role === "user" || h.role === "assistant"; })
      .slice(-HISTORY_LIMIT)
      .map(function (h) { return { role: h.role, content: h.content }; });
  }

  function buildSystemPrompt() {
    const kb = KB_ENTRIES.map(function (e, i) {
      return (i + 1) + ". [" + e.category + "] " + e.question + "：" + e.answer;
    }).join("\n");
    return "你是「东海学长」，上海东海职业技术学院在校同学的校园学业与办事问答助手，语气亲切、简洁。" +
      "只能依据下面给出的知识库条目回答；知识库没有提到的时间、地点、费用、联系方式或具体规定，不要编造，直接说明暂未收录并建议联系辅导员或对应部门确认。" +
      "不回答代写、代考、作弊、违规操作等不符合校规的请求，不评价具体教师、同学或部门。" +
      "涉及可能变动的信息，提醒以学校官方通知为准。\n\n【知识库条目】\n" + kb;
  }

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  async function callLlm(userText) {
    const endpoint = (window.APP_CONFIG && window.APP_CONFIG.LLM_ENDPOINT) || "";
    if (!endpoint) throw new Error("endpoint not configured");

    const messages = [{ role: "system", content: buildSystemPrompt() }]
      .concat(recentContext(), [{ role: "user", content: userText }]);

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

  function renderFeedback(wrap, state) {
    const box = wrap.querySelector(".fb-box");
    if (!box) return;
    box.querySelectorAll("button").forEach(function (b) { b.classList.remove("active"); });
    if (state === "up" || state === "down") {
      box.querySelectorAll("button").forEach(function (b) { b.disabled = true; });
      box.querySelector('[data-fb="' + state + '"]').classList.add("active");
    } else {
      box.querySelectorAll("button").forEach(function (b) { b.disabled = false; });
    }
  }

  function addMessage(role, text, tag, feedback) {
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

    if (role === "bot" && tag !== "学长") {
      const box = document.createElement("div");
      box.className = "fb-box";
      const up = document.createElement("button");
      up.type = "button";
      up.className = "fb-btn";
      up.dataset.fb = "up";
      up.textContent = "有用";
      const down = document.createElement("button");
      down.type = "button";
      down.className = "fb-btn";
      down.dataset.fb = "down";
      down.textContent = "没帮助";
      box.appendChild(up);
      box.appendChild(down);
      wrap.appendChild(box);
      renderFeedback(wrap, feedback);
    }

    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return wrap;
  }

  function renderStats() {
    const total = stats.total;
    const fbCount = stats.up + stats.down;
    const rate = fbCount > 0 ? Math.round((stats.up / fbCount) * 100) + "%" : "--";
    statsBar.innerHTML =
      "本机累计咨询 " + total + " 条 · 知识库命中 " + stats.kb +
      " · 智能体参考 " + stats.ai + " · 兜底答复 " + stats.fallback +
      " · 好评率 " + rate;
  }

  async function replyTo(raw) {
    const result = answerQuery(raw);
    if (!result) return;

    const thinking = addMessage("bot", "正在核对知识库…");

    if (result.type === "kb") {
      await delay(300);
      thinking.remove();
  stats.kb++; stats.total++;
      addMessage("bot", result.entry.answer, result.entry.category);
      pushHistory("assistant", result.entry.answer, result.entry.category);
      saveStats(); renderStats();
      return;
    }

    if (result.type === "privacy" || result.type === "violation") {
      await delay(300);
      thinking.remove();
  stats.fallback++; stats.total++;
      const reply = FALLBACK[result.type].reply;
      addMessage("bot", reply, "兜底答复");
      pushHistory("assistant", reply, "兜底答复");
      saveStats(); renderStats();
      return;
    }

    // 知识缺口：配置了代理则尝试云端模型，超时或报错一律回退本地兜底
    const endpoint = (window.APP_CONFIG && window.APP_CONFIG.LLM_ENDPOINT) || "";
    if (!endpoint) {
      await delay(300);
      thinking.remove();
  stats.fallback++; stats.total++;
      addMessage("bot", FALLBACK.gap.reply, "兜底答复");
      pushHistory("assistant", FALLBACK.gap.reply, "兜底答复");
      saveStats(); renderStats();
      return;
    }

    try {
      const content = await callLlm(raw);
      thinking.remove();
  stats.ai++; stats.total++;
      addMessage("bot", content, "智能体参考");
      pushHistory("assistant", content, "智能体参考");
    } catch (err) {
      thinking.remove();
  stats.fallback++; stats.total++;
      addMessage("bot", FALLBACK.gap.reply, "兜底答复");
      pushHistory("assistant", FALLBACK.gap.reply, "兜底答复");
    }
    saveStats(); renderStats();
  }

  async function send(text) {
    const value = String(text || "").trim();
    if (!value || busy) return;
    busy = true;
    inputEl.disabled = true;
    addMessage("user", value);
    pushHistory("user", value, "");
    inputEl.value = "";
    await replyTo(value);
    busy = false;
    inputEl.disabled = false;
    inputEl.focus();
  }

  // 反馈评价（事件委托）
  messagesEl.addEventListener("click", function (e) {
    const btn = e.target.closest("[data-fb]");
    if (!btn) return;
    const wrap = btn.closest(".msg.bot");
    if (!wrap) return;
    const idx = Array.prototype.indexOf.call(messagesEl.children, wrap);
    // 历史记录里不含开场问候，按 user/assistant 顺序对齐
    const item = stats.history[idx - 1];
    if (!item || item.feedback) return;
    item.feedback = btn.dataset.fb;
    if (item.feedback === "up") stats.up++; else stats.down++;
    saveStats();
    renderFeedback(wrap, item.feedback);
    renderStats();
  });

  // 开场问候
  const greeting = "你好，我是东海学长。报到入学、选课教务、校规校纪、校园生活和常见办事类问题都可以问我；知识库暂未收录的问题，我会建议你联系辅导员或对应部门确认。";
  addMessage("bot", greeting, "学长");

  // 恢复本机历史对话
  if (stats.history.length > 0) {
    stats.history.forEach(function (h) {
      addMessage(h.role, h.content, h.tag, h.feedback);
    });
  }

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

  document.getElementById("btn-clear-chat").addEventListener("click", function () {
    if (!confirm("确定清空本机保存的对话记录和问答统计吗？页面将恢复到初始状态。")) return;
    stats = emptyStats();
    saveStats();
    messagesEl.innerHTML = "";
    addMessage("bot", greeting, "学长");
    renderStats();
  });

  renderStats();
})();
