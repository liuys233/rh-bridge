(function initUiModule(global) {
  const modules = (global.PixelRunnerModules = global.PixelRunnerModules || {});

  const VIEW_MAP = {
    tabWorkspace: "viewWorkspace",
    tabSettings: "viewSettings"
  };

  const DONATION_LINKS = {
    runninghub: "https://www.runninghub.cn",
    tutorial: "./pages/runninghub-guide.html"
  };

  function logToWorkspace(message, type = "info") {
    const runtime = modules.runtime;
    if (!runtime) return;
    const logWindow = runtime.getById("logWindow");
    if (logWindow) {
      const normalizedType = String(type || "info").toUpperCase();
      const text = `[${normalizedType}] ${String(message || "")}`;
      logWindow.value = logWindow.value ? `${logWindow.value}\n${text}` : text;
      logWindow.scrollTop = logWindow.scrollHeight;
    }

    runtime.postHostMessage({
      type: "pixelrunner.webview.log",
      level: String(type || "info"),
      message: String(message || "")
    });
  }

  function setActiveView(activeTabId) {
    Object.entries(VIEW_MAP).forEach(([tabId, viewId]) => {
      const runtime = modules.runtime;
      const tab = runtime ? runtime.getById(tabId) : document.getElementById(tabId);
      const view = runtime ? runtime.getById(viewId) : document.getElementById(viewId);
      const isActive = tabId === activeTabId;
      if (tab) tab.classList.toggle("active", isActive);
      if (view) {
        view.classList.toggle("active", isActive);
        view.classList.toggle("is-hidden", !isActive);
      }
    });
  }

  function bindTabs() {
    Object.keys(VIEW_MAP).forEach((tabId) => {
      const runtime = modules.runtime;
      const tab = runtime ? runtime.getById(tabId) : document.getElementById(tabId);
      if (!tab) return;
      tab.addEventListener("click", () => setActiveView(tabId));
    });
  }

  function bindTactileFeedback() {
    document.querySelectorAll(".ghost-btn, .mini-btn, .secondary-btn, .primary-btn, .nav-tab, .donation-link-btn").forEach((element) => {
      let releaseTimer = null;
      const clearPressed = () => {
        if (releaseTimer) clearTimeout(releaseTimer);
        releaseTimer = null;
        element.classList.remove("is-pressed");
      };
      const setPressed = () => {
        if (releaseTimer) clearTimeout(releaseTimer);
        releaseTimer = null;
        element.classList.add("is-pressed");
      };
      const releasePressed = () => {
        if (releaseTimer) clearTimeout(releaseTimer);
        releaseTimer = setTimeout(() => {
          element.classList.remove("is-pressed");
          releaseTimer = null;
        }, 120);
      };
      element.addEventListener("pointerdown", setPressed);
      element.addEventListener("pointerup", releasePressed);
      element.addEventListener("pointercancel", clearPressed);
      element.addEventListener("pointerleave", clearPressed);
      element.addEventListener("mouseleave", clearPressed);
      element.addEventListener("blur", clearPressed);
    });
  }

  function bindPlaceholderActions() {
    const runtime = modules.runtime;
    const logWindow = runtime.getById("logWindow");
    const clearButton = runtime.getById("btnClearLog");
    const donateButtons = ["btnDonate", "btnDonateSettings"]
      .map((id) => runtime.getById(id))
      .filter(Boolean);
    const donationModalClose = runtime.getById("donationModalClose");
    const donationStatusHint = runtime.getById("donationStatusHint");
    const donationLinkButtons = Array.from(document.querySelectorAll("[data-donation-link]"));
    const btnOpenRunningHubSite = runtime.getById("btnOpenRunningHubSite");
    const btnOpenTutorialSite = runtime.getById("btnOpenTutorialSite");

    const setDonationStatus = (message, type = "info") => {
      if (donationStatusHint) runtime.setSummaryStatus(donationStatusHint, message, type);
    };

    const openDonationModal = () => {
      if (modules.workspace && typeof modules.workspace.setModalOpen === "function") {
        modules.workspace.setModalOpen("donationModal", true);
      }
      setDonationStatus("如果这个插件对你有帮助，欢迎通过下方链接访问 RunningHub 支持项目持续维护。", "info");
    };

    const closeDonationModal = () => {
      if (modules.workspace && typeof modules.workspace.setModalOpen === "function") {
        modules.workspace.setModalOpen("donationModal", false);
      }
    };

    const openLinkInPreview = (url, label) => {
      try {
        global.open(String(url || "").trim(), "_blank", "noopener");
        setDonationStatus(`已尝试打开 ${label}。`, "success");
      } catch (_) {
        setDonationStatus(`打开 ${label} 失败，请手动访问。`, "error");
      }
    };

    const openExternalLink = async (url, label, developerText) => {
      const target = String(url || "").trim();
      if (!target) return;

      if (!runtime.isPluginRuntime()) {
        openLinkInPreview(target, label);
        return;
      }

      try {
        const result = await runtime.callHost("shell.openExternal", [target, developerText], { timeoutMs: 15000 });
        if (result && result.ok) {
          setDonationStatus(`已打开 ${label}。`, "success");
          return;
        }
        setDonationStatus(`打开 ${label} 失败，请手动访问。`, "error");
      } catch (error) {
        setDonationStatus(`打开 ${label} 失败：${error.message}`, "error");
      }
    };

    const openTutorialPage = async () => {
      if (!runtime.isPluginRuntime()) {
        openLinkInPreview(DONATION_LINKS.tutorial, "教程页面");
        return;
      }

      try {
        const resolved = await runtime.callHost("shell.resolveTutorialPath", [], { timeoutMs: 15000 });
        const tutorialPath = String((resolved && resolved.path) || "").trim();
        const tutorialUrl = String((resolved && resolved.url) || "").trim();
        if (!tutorialPath && !tutorialUrl) {
          setDonationStatus("无法定位本地教程文件，请检查 pages/runninghub-guide.html。", "error");
          return;
        }

        const opened = tutorialUrl
          ? await runtime.callHost(
              "shell.openExternal",
              [tutorialUrl, "将使用系统默认浏览器打开本地教程页面。"],
              { timeoutMs: 15000 }
            )
          : await runtime.callHost(
              "shell.openPath",
              [tutorialPath, "将使用系统默认浏览器打开本地教程页面。"],
              { timeoutMs: 15000 }
            );
        if (opened && opened.ok) {
          setDonationStatus("已打开教程页面。", "success");
          return;
        }
        setDonationStatus("打开教程失败，请检查系统默认浏览器设置。", "error");
      } catch (error) {
        setDonationStatus(`打开教程失败：${error.message}`, "error");
      }
    };

    donateButtons.forEach((button) => {
      button.addEventListener("click", openDonationModal);
    });

    if (donationModalClose) donationModalClose.addEventListener("click", closeDonationModal);

    document.addEventListener("click", (event) => {
      if (event.target && event.target.closest("#donationBackdrop")) closeDonationModal();
    });

    donationLinkButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const key = String(button.getAttribute("data-donation-link") || "").trim();
        const url = DONATION_LINKS[key];
        if (!url) return;
        const label = key === "runninghub" ? "RunningHub" : "链接";
        void openExternalLink(url, label, `将使用系统默认浏览器打开 ${label}。`);
      });
    });

    if (btnOpenRunningHubSite) {
      btnOpenRunningHubSite.addEventListener("click", () => {
        void openExternalLink(DONATION_LINKS.runninghub, "RunningHub", "将使用系统默认浏览器打开 RunningHub 官网。");
      });
    }

    if (btnOpenTutorialSite) {
      btnOpenTutorialSite.addEventListener("click", () => {
        void openTutorialPage();
      });
    }

    if (clearButton && logWindow) {
      clearButton.addEventListener("click", () => {
        logWindow.value = "[系统] 日志已清空，等待新的操作记录。";
      });
    }
  }

  function bindToolActions() {
    // 工具箱功能已移除，这里保留为空函数以满足 modules.ui 导出契约。
  }

  modules.ui = {
    logToWorkspace,
    setActiveView,
    bindTabs,
    bindTactileFeedback,
    bindPlaceholderActions,
    bindToolActions
  };
})(window);
