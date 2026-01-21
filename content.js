(() => {
  const STATE = {
    IDLE: "IDLE",
    SCANNED: "SCANNED",
    RUNNING: "RUNNING",
    PAUSED: "PAUSED",
    STOPPED: "STOPPED",
    DONE: "DONE",
    ERROR: "ERROR"
  };

  const SPEEDS = {
    slow: [900, 1400],
    medium: [600, 1000],
    fast: [400, 700]
  };

  const UI_TEXT = {
    panelTitle: "FB Message Cleaner",
    scan: "Scan (Dry-run)",
    delete: "Delete Selected",
    pause: "Pause",
    resume: "Resume",
    stop: "Stop",
    myMessagesOnly: "Chỉ tin nhắn tôi gửi (My messages only)",
    limit: "Giới hạn số tin nhắn mỗi lần (Limit per run)",
    speed: "Tốc độ (Speed)",
    speedSlow: "Chậm (Slow)",
    speedMedium: "Vừa (Medium)",
    speedFast: "Nhanh (Fast)",
    mode: "Chế độ xóa (Delete mode)",
    modeMessages: "Xóa từng tin nhắn (Per-message)",
    modeConversation: "Xóa toàn bộ cuộc trò chuyện (Conversation)",
    confirmTitle: "Xác nhận xóa hàng loạt",
    confirmHint: 'Gõ "DELETE" để xác nhận',
    confirmButton: "Tôi hiểu, bắt đầu xóa",
    collapsed: "▾",
    expanded: "▴"
  };

  const state = {
    status: STATE.IDLE,
    candidates: [],
    running: false,
    paused: false,
    stopRequested: false,
    lastError: null
  };

  const dom = {};
  const logBuffer = [];

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const randomDelay = (min, max) =>
    Math.floor(Math.random() * (max - min + 1)) + min;

  const log = (message) => {
    const timestamp = new Date().toLocaleTimeString();
    logBuffer.push(`[${timestamp}] ${message}`);
    if (logBuffer.length > 200) logBuffer.shift();
    if (dom.log) {
      dom.log.textContent = logBuffer.join("\n");
      dom.log.scrollTop = dom.log.scrollHeight;
    }
  };

  const setStatus = (next) => {
    state.status = next;
    renderButtons();
  };

  const isMessengerPath = () =>
    window.location.pathname.startsWith("/messages");

  const isBlockedUI = () => {
    const pageText = document.body?.innerText?.toLowerCase() || "";
    if (pageText.includes("captcha") || pageText.includes("security check")) {
      return true;
    }
    return Boolean(document.querySelector('input[name="captcha_response"]'));
  };

  const waitForElement = async (selector, timeout = 15000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const el = document.querySelector(selector);
      if (el) return el;
      await sleep(200);
    }
    return null;
  };

  const getMessageElements = () => {
    const candidates = [];
    const selectors = [
      '[role="row"]',
      '[data-testid="message-container"]',
      '[aria-label*="message"]',
      '[aria-label*="Tin nhắn"]'
    ];
    selectors.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        if (el.querySelector('[aria-label*="menu"], [aria-label*="Menu"], [aria-label*="Tuỳ chọn"], [aria-label*="More"]')) {
          candidates.push(el);
        }
      });
    });
    return Array.from(new Set(candidates));
  };

  const isMyMessage = (messageEl) => {
    const aria = messageEl.getAttribute("aria-label") || "";
    const text = messageEl.innerText || "";
    const combined = `${aria} ${text}`.toLowerCase();
    return (
      combined.includes("you sent") ||
      combined.includes("bạn đã gửi") ||
      combined.includes("bạn gửi") ||
      combined.includes("you:") ||
      messageEl.querySelector('[data-testid="messenger_message_sender"]') === null
    );
  };

  const highlightMessages = (elements) => {
    document
      .querySelectorAll(".fbmc-highlight")
      .forEach((el) => el.classList.remove("fbmc-highlight"));
    elements.forEach((el) => el.classList.add("fbmc-highlight"));
  };

  const createPanel = () => {
    if (document.getElementById("fbmc-panel")) return;
    const panel = document.createElement("div");
    panel.id = "fbmc-panel";
    panel.innerHTML = `
      <header>
        <span>${UI_TEXT.panelTitle}</span>
        <button class="fbmc-collapse" aria-label="collapse">${UI_TEXT.expanded}</button>
      </header>
      <div class="fbmc-body">
        <div class="fbmc-row">
          <button id="fbmc-scan">${UI_TEXT.scan}</button>
          <button id="fbmc-delete" class="danger" disabled>${UI_TEXT.delete}</button>
          <button id="fbmc-pause" class="secondary" disabled>${UI_TEXT.pause}</button>
          <button id="fbmc-stop" class="secondary" disabled>${UI_TEXT.stop}</button>
        </div>
        <div class="fbmc-row">
          <label>
            <input type="checkbox" id="fbmc-my-only" checked />
            ${UI_TEXT.myMessagesOnly}
          </label>
        </div>
        <div class="fbmc-row">
          <label>${UI_TEXT.limit}</label>
          <input type="number" id="fbmc-limit" min="1" value="50" />
        </div>
        <div class="fbmc-row">
          <label>${UI_TEXT.speed}</label>
          <select id="fbmc-speed">
            <option value="slow">${UI_TEXT.speedSlow}</option>
            <option value="medium" selected>${UI_TEXT.speedMedium}</option>
            <option value="fast">${UI_TEXT.speedFast}</option>
          </select>
        </div>
        <div class="fbmc-row">
          <label>${UI_TEXT.mode}</label>
          <select id="fbmc-mode">
            <option value="messages" selected>${UI_TEXT.modeMessages}</option>
            <option value="conversation">${UI_TEXT.modeConversation}</option>
          </select>
        </div>
        <div class="fbmc-row">
          <div class="fbmc-log" id="fbmc-log"></div>
        </div>
      </div>
    `;
    document.body.appendChild(panel);
    dom.panel = panel;
    dom.scanBtn = panel.querySelector("#fbmc-scan");
    dom.deleteBtn = panel.querySelector("#fbmc-delete");
    dom.pauseBtn = panel.querySelector("#fbmc-pause");
    dom.stopBtn = panel.querySelector("#fbmc-stop");
    dom.myOnly = panel.querySelector("#fbmc-my-only");
    dom.limit = panel.querySelector("#fbmc-limit");
    dom.speed = panel.querySelector("#fbmc-speed");
    dom.mode = panel.querySelector("#fbmc-mode");
    dom.log = panel.querySelector("#fbmc-log");
    dom.collapseBtn = panel.querySelector(".fbmc-collapse");

    dom.scanBtn.addEventListener("click", runScan);
    dom.deleteBtn.addEventListener("click", confirmAndDelete);
    dom.pauseBtn.addEventListener("click", togglePause);
    dom.stopBtn.addEventListener("click", stopNow);
    dom.collapseBtn.addEventListener("click", () => {
      panel.classList.toggle("fbmc-collapsed");
      dom.collapseBtn.textContent = panel.classList.contains("fbmc-collapsed")
        ? UI_TEXT.collapsed
        : UI_TEXT.expanded;
    });
  };

  const renderButtons = () => {
    if (!dom.scanBtn) return;
    dom.deleteBtn.disabled = !(
      state.status === STATE.SCANNED && state.candidates.length
    );
    dom.pauseBtn.disabled = !(
      state.status === STATE.RUNNING || state.status === STATE.PAUSED
    );
    dom.pauseBtn.textContent =
      state.status === STATE.PAUSED ? UI_TEXT.resume : UI_TEXT.pause;
    dom.stopBtn.disabled = !(
      state.status === STATE.RUNNING || state.status === STATE.PAUSED
    );
  };

  const runScan = async () => {
    if (!isMessengerPath()) {
      log("Không ở trang Messenger. Hãy mở https://www.facebook.com/messages/...");
      return;
    }
    log("Đang quét tin nhắn...");
    setStatus(STATE.IDLE);
    if (dom.mode.value === "conversation") {
      log("Chế độ xóa cuộc trò chuyện: bỏ qua quét tin nhắn.");
      state.candidates = [];
      highlightMessages([]);
      setStatus(STATE.SCANNED);
      return;
    }
    const messageEls = getMessageElements();
    const onlyMine = dom.myOnly.checked;
    const filtered = onlyMine
      ? messageEls.filter((el) => isMyMessage(el))
      : messageEls;
    const limit = Math.max(1, Number(dom.limit.value) || 1);
    state.candidates = filtered.slice(0, limit);
    highlightMessages(state.candidates);
    log(`Dry-run: tìm thấy ${state.candidates.length} tin nhắn phù hợp.`);
    setStatus(STATE.SCANNED);
  };

  const confirmAndDelete = async () => {
    if (state.status !== STATE.SCANNED) return;
    const confirmOverlay = document.createElement("div");
    confirmOverlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0,0,0,0.4);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2147483647;
    `;
    confirmOverlay.innerHTML = `
      <div style="background:#fff;padding:16px;border-radius:10px;width:320px;">
        <h3 style="margin-top:0;">${UI_TEXT.confirmTitle}</h3>
        <p style="font-size:13px;">${UI_TEXT.confirmHint}</p>
        <input type="text" id="fbmc-confirm-input" style="width:100%;padding:6px 8px;border:1px solid #dfe3e8;border-radius:6px;" />
        <button id="fbmc-confirm-btn" style="margin-top:10px;width:100%;padding:8px;background:#d93025;color:#fff;border:none;border-radius:6px;">
          ${UI_TEXT.confirmButton}
        </button>
        <button id="fbmc-cancel-btn" style="margin-top:6px;width:100%;padding:6px;background:#e9eef5;border:none;border-radius:6px;">Hủy</button>
      </div>
    `;
    document.body.appendChild(confirmOverlay);
    const input = confirmOverlay.querySelector("#fbmc-confirm-input");
    const confirmBtn = confirmOverlay.querySelector("#fbmc-confirm-btn");
    const cancelBtn = confirmOverlay.querySelector("#fbmc-cancel-btn");
    cancelBtn.addEventListener("click", () => confirmOverlay.remove());
    confirmBtn.addEventListener("click", () => {
      if (input.value.trim().toUpperCase() === "DELETE") {
        confirmOverlay.remove();
        runDelete();
      } else {
        input.style.borderColor = "#d93025";
      }
    });
  };

  const togglePause = () => {
    if (state.status === STATE.RUNNING) {
      state.paused = true;
      setStatus(STATE.PAUSED);
      log("Đã tạm dừng.");
    } else if (state.status === STATE.PAUSED) {
      state.paused = false;
      setStatus(STATE.RUNNING);
      log("Tiếp tục chạy...");
    }
  };

  const stopNow = () => {
    state.stopRequested = true;
    state.running = false;
    setStatus(STATE.STOPPED);
    log("Đã dừng theo yêu cầu.");
  };

  const clickMenuForMessage = async (messageEl) => {
    messageEl.scrollIntoView({ block: "center" });
    messageEl.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    await sleep(200);
    const menuButton =
      messageEl.querySelector('[aria-label*="More"]') ||
      messageEl.querySelector('[aria-label*="Menu"]') ||
      messageEl.querySelector('[aria-label*="Tuỳ chọn"]') ||
      messageEl.querySelector('[aria-label*="Actions"]');
    if (!menuButton) return false;
    menuButton.click();
    return true;
  };

  const findMenuItem = (labels) => {
    const items = Array.from(document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]'));
    return items.find((item) => {
      const text = item.innerText?.toLowerCase() || "";
      return labels.some((label) => text.includes(label));
    });
  };

  const clickRemoveFlow = async () => {
    const removeItem = findMenuItem([
      "remove",
      "delete",
      "gỡ",
      "xóa"
    ]);
    if (!removeItem) return false;
    removeItem.click();
    await sleep(400);
    const removeForYou = findMenuItem([
      "remove for you",
      "xóa với bạn",
      "gỡ với bạn"
    ]);
    if (removeForYou) {
      removeForYou.click();
    }
    await sleep(400);
    const confirmButtons = Array.from(
      document.querySelectorAll('button, [role="button"]')
    ).filter((btn) => {
      const text = btn.innerText?.toLowerCase() || "";
      return (
        text.includes("remove") ||
        text.includes("delete") ||
        text.includes("xóa") ||
        text.includes("gỡ")
      );
    });
    if (confirmButtons.length) {
      confirmButtons[confirmButtons.length - 1].click();
    }
    return true;
  };

  const openConversationMenu = async () => {
    const menuSelectors = [
      '[aria-label*="Conversation actions"]',
      '[aria-label*="Conversation info"]',
      '[aria-label*="More"]',
      '[aria-label*="Tùy chọn"]',
      '[aria-label*="Thao tác"]',
      '[aria-label*="Thông tin"]'
    ];
    for (const selector of menuSelectors) {
      const button = document.querySelector(selector);
      if (button) {
        button.click();
        await sleep(300);
        return true;
      }
    }
    return false;
  };

  const deleteConversationFlow = async () => {
    const opened = await openConversationMenu();
    if (!opened) return false;
    const deleteItem = findMenuItem([
      "delete conversation",
      "xóa cuộc trò chuyện",
      "xóa đoạn chat",
      "xóa hội thoại"
    ]);
    if (!deleteItem) return false;
    deleteItem.click();
    await sleep(400);
    const confirmButtons = Array.from(
      document.querySelectorAll('button, [role="button"]')
    ).filter((btn) => {
      const text = btn.innerText?.toLowerCase() || "";
      return text.includes("delete") || text.includes("xóa");
    });
    if (confirmButtons.length) {
      confirmButtons[confirmButtons.length - 1].click();
      return true;
    }
    return false;
  };

  const runDelete = async () => {
    if (dom.mode.value === "conversation") {
      log("Đang xóa toàn bộ cuộc trò chuyện...");
      const removed = await deleteConversationFlow();
      if (!removed) {
        log("Không tìm thấy mục xóa cuộc trò chuyện. Dừng.");
        setStatus(STATE.ERROR);
        return;
      }
      setStatus(STATE.DONE);
      log("Hoàn tất.");
      return;
    }
    if (!state.candidates.length) return;
    if (isBlockedUI()) {
      log("Phát hiện UI bị chặn/captcha. Dừng để an toàn.");
      setStatus(STATE.ERROR);
      return;
    }
    state.running = true;
    state.stopRequested = false;
    setStatus(STATE.RUNNING);
    const speedKey = dom.speed.value || "medium";
    const [minDelay, maxDelay] = SPEEDS[speedKey] || SPEEDS.medium;
    for (let i = 0; i < state.candidates.length; i += 1) {
      if (state.stopRequested) break;
      while (state.paused) {
        await sleep(300);
        if (state.stopRequested) break;
      }
      if (state.stopRequested) break;
      const target = state.candidates[i];
      log(`Đang xóa ${i + 1}/${state.candidates.length}...`);
      const menuOpened = await clickMenuForMessage(target);
      if (!menuOpened) {
        log("Không tìm thấy nút menu cho tin nhắn. Dừng.");
        setStatus(STATE.ERROR);
        return;
      }
      await sleep(300);
      const removed = await clickRemoveFlow();
      if (!removed) {
        log("Không tìm thấy mục Remove/Delete. Dừng.");
        setStatus(STATE.ERROR);
        return;
      }
      await sleep(randomDelay(minDelay, maxDelay));
      if (isBlockedUI()) {
        log("Phát hiện captcha/blocked UI. Dừng.");
        setStatus(STATE.ERROR);
        return;
      }
    }
    state.running = false;
    if (state.stopRequested) {
      setStatus(STATE.STOPPED);
    } else {
      setStatus(STATE.DONE);
      log("Hoàn tất.");
    }
  };

  const init = async () => {
    createPanel();
    log("Sẵn sàng. Mở một cuộc trò chuyện để bắt đầu.");
    const observer = new MutationObserver(() => {
      if (!document.getElementById("fbmc-panel")) {
        createPanel();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  };

  init();
})();
