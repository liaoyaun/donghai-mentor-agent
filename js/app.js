// 东海学长 · 前端对话逻辑
(function () {
  const messagesEl = document.getElementById("messages");
  const formEl = document.getElementById("chat-form");
  const inputEl = document.getElementById("chat-text");
  const suggestionsEl = document.getElementById("suggestions");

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

  function addMessage(role, text, tag) {
    const wrap = document.createElement("div");
    wrap.className = "msg " + role;
    if (tag) {
      const t = document.createElement("span");
      t.className = "tag";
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

  function replyTo(raw) {
    const result = answerQuery(raw);
    if (!result) return;

    const thinking = addMessage("bot", "正在核对知识库…");
    setTimeout(function () {
      thinking.remove();
      if (result.type === "kb") {
        addMessage("bot", result.entry.answer, result.entry.category);
      } else {
        const reply = FALLBACK[result.type]
          ? FALLBACK[result.type].reply
          : FALLBACK.gap.reply;
        addMessage("bot", reply, "兜底答复");
      }
    }, 420);
  }

  function send(text) {
    const value = String(text || "").trim();
    if (!value) return;
    addMessage("user", value);
    inputEl.value = "";
    replyTo(value);
  }

  // 开场问候
  addMessage(
    "bot",
    "你好，我是东海学长。报到入学、选课教务、校规校纪、校园生活和常见办事类问题都可以问我；知识库暂未收录的问题，我会建议你联系辅导员或对应部门确认。",
    "学长"
  );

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
