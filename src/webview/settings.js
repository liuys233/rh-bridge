(function initSettingsModule(global) {
  const modules = (global.PixelRunnerModules = global.PixelRunnerModules || {});
  let accountRefreshPromise = null;

  function renderSettingsStatus(message, type = "info") {
    modules.runtime.setSummaryStatus(modules.runtime.getById("settingsStatusSummary"), message, type);
  }

  function renderSettingsDiagnostics(message, options = {}) {
    const box = modules.runtime.getById("thirdPartyStatusSummary");
    if (!box) return;

    const runtimeText = options.runtime ? `<p>宿主环境：${modules.runtime.escapeHtml(options.runtime)}</p>` : "";
    const apiKeyText = options.hasApiKey
      ? "<p>API Key：已配置，会写入宿主本地存储。</p>"
      : "<p>API Key：尚未配置。</p>";
    const appText = `<p>已保存应用：${modules.runtime.escapeHtml(String(modules.state.state.apps.length))} 个。</p>`;
    const templateText = `<p>已保存模板：${modules.runtime.escapeHtml(String(modules.state.state.templates.length))} 条。</p>`;
    const currentApp = modules.state.state.currentApp;
    const currentAppText = currentApp
      ? `<p>当前应用：${modules.runtime.escapeHtml(modules.state.getAppDisplayName(currentApp))}。</p>`
      : "<p>当前应用：尚未选择。</p>";

    box.innerHTML = `<p>${modules.runtime.escapeHtml(String(message || ""))}</p>${runtimeText}${apiKeyText}${appText}${templateText}${currentAppText}`;
  }

  function updateAccountSummary(account) {
    const balanceEl = modules.runtime.getById("accountBalanceValue");
    const coinsEl = modules.runtime.getById("accountCoinsValue");
    const summaryEl = modules.runtime.getById("accountSummary");
    if (!balanceEl || !coinsEl || !summaryEl) return;

    const hasAccount = account && account.ok;
    balanceEl.textContent = hasAccount && account.balance != null ? String(account.balance) : "--";
    coinsEl.textContent = hasAccount && account.coins != null ? String(account.coins) : "--";
    summaryEl.classList.toggle("is-empty", !hasAccount);
    modules.state.state.accountSummary = {
      balance: hasAccount && account.balance != null ? Number(account.balance) : null,
      coins: hasAccount && account.coins != null ? Number(account.coins) : null,
      updatedAt: Date.now()
    };
  }

  function setApiKeyVisibility(visible) {
    const input = modules.runtime.getById("settingsApiKeyInput");
    const toggleButton = modules.runtime.getById("btnResetSettings");
    const nextVisible = Boolean(visible);
    if (input) {
      input.type = nextVisible ? "text" : "password";
    }
    if (toggleButton) {
      toggleButton.dataset.visible = nextVisible ? "true" : "false";
      toggleButton.setAttribute("aria-pressed", nextVisible ? "true" : "false");
      toggleButton.setAttribute("aria-label", nextVisible ? "隐藏 API Key" : "显示 API Key");
      toggleButton.setAttribute("title", nextVisible ? "隐藏 API Key" : "显示 API Key");
    }
  }

  async function refreshAccountSummary(options = {}) {
    const apiKey = String((options.apiKey != null ? options.apiKey : modules.state.state.settings.apiKey) || "").trim();
    if (!apiKey || !modules.runtime.isPluginRuntime()) {
      updateAccountSummary(null);
      return null;
    }

    if (!options.force && accountRefreshPromise) {
      return accountRefreshPromise;
    }

    accountRefreshPromise = modules.runtime
      .callHost("runninghub.fetchAccountStatus", [{ apiKey }], { timeoutMs: 15000 })
      .then((account) => {
        updateAccountSummary(account);
        return account;
      })
      .catch((error) => {
        if (!options.quiet && modules.ui && typeof modules.ui.logToWorkspace === "function") {
          modules.ui.logToWorkspace(`余额刷新失败：${error.message || error}`, "warn");
        }
        updateAccountSummary(null);
        return null;
      })
      .finally(() => {
        accountRefreshPromise = null;
      });

    return accountRefreshPromise;
  }

  function formatParseDebug(debugRecord) {
    if (!debugRecord || typeof debugRecord !== "object") return "暂无解析调试记录。";
    return JSON.stringify(debugRecord, null, 2);
  }

  async function loadParseDebug() {
    const box = modules.runtime.getById("parseDebugOutput");
    const raw = await modules.runtime.storageGetItem("rh_last_parse_debug");
    const parsed = modules.runtime.readJsonText(raw, null);
    const text = formatParseDebug(parsed);
    if (box) box.textContent = text;
    return parsed;
  }

  function fillSettingsForm(settings) {
    if (modules.runtime.getById("settingsApiKeyInput")) modules.runtime.getById("settingsApiKeyInput").value = settings.apiKey || "";
    renderApiProfileControls();
    if (modules.runtime.getById("settingsPollIntervalInput")) {
      modules.runtime.getById("settingsPollIntervalInput").value = String(
        settings.pollInterval ?? modules.state.DEFAULT_SETTINGS.pollInterval
      );
    }
    if (modules.runtime.getById("settingsTimeoutInput")) {
      modules.runtime.getById("settingsTimeoutInput").value = String(
        settings.timeout ?? modules.state.DEFAULT_SETTINGS.timeout
      );
    }
    if (modules.runtime.getById("settingsMaxConcurrentTasksInput")) {
      modules.runtime.getById("settingsMaxConcurrentTasksInput").value = String(
        settings.maxConcurrentTasks ?? modules.state.DEFAULT_SETTINGS.maxConcurrentTasks
      );
    }
    if (modules.runtime.getById("settingsAiOptimizeAppIdInput")) {
      modules.runtime.getById("settingsAiOptimizeAppIdInput").value = String(
        settings.aiOptimizeAppId ?? modules.state.DEFAULT_AI_OPTIMIZE_APP_ID
      );
    }
    if (modules.runtime.getById("settingsAutoFillEmptyImageInputs")) {
      modules.runtime.getById("settingsAutoFillEmptyImageInputs").checked = settings.autoFillEmptyImageInputs === true;
    }
    if (modules.runtime.getById("settingsAppPickerLayoutInput")) {
      modules.runtime.getById("settingsAppPickerLayoutInput").checked = String(settings.appPickerLayout || "") === "compact";
    }
  }

  function maskApiKey(apiKey) {
    const value = String(apiKey || "").trim();
    if (!value) return "未填写";
    if (value.length <= 8) return `${value.slice(0, 2)}****${value.slice(-2)}`;
    return `${value.slice(0, 4)}****${value.slice(-4)}`;
  }

  function getActiveApiProfile() {
    return modules.state.getActiveApiProfile ? modules.state.getActiveApiProfile() : null;
  }

  function renderApiProfileControls() {
    const runtime = modules.runtime;
    const select = runtime.getById("settingsApiProfileSelect");
    const nameInput = runtime.getById("settingsApiProfileNameInput");
    const listEl = runtime.getById("apiProfileList");
    const deleteButton = runtime.getById("btnDeleteApiProfile");
    const profiles = Array.isArray(modules.state.state.apiProfiles) ? modules.state.state.apiProfiles : [];
    const active = getActiveApiProfile();

    if (select) {
      select.innerHTML = profiles.length
        ? '<option value="">新增 API 档案...</option>' + profiles
            .map((profile) => {
              const selected = active && String(profile.id) === String(active.id) ? "selected" : "";
              return `<option value="${runtime.escapeHtml(profile.id)}" ${selected}>${runtime.escapeHtml(profile.name)}</option>`;
            })
            .join("")
        : '<option value="">尚未保存 API 档案</option>';
      select.value = active ? active.id : "";
    }

    if (nameInput) nameInput.value = active ? active.name : "";
    if (deleteButton) deleteButton.disabled = !active;

    if (listEl) {
      listEl.innerHTML = profiles.length
        ? profiles
            .map((profile) => {
              const isActive = active && String(profile.id) === String(active.id);
              return `
                <button class="api-profile-chip ${isActive ? "is-active" : ""}" type="button" data-api-profile-id="${runtime.escapeHtml(profile.id)}">
                  <span>${runtime.escapeHtml(profile.name)}</span>
                  <small>${runtime.escapeHtml(maskApiKey(profile.apiKey))}</small>
                </button>
              `;
            })
            .join("")
        : '<div class="api-profile-empty">保存后会在这里显示 API 档案。</div>';
    }
  }

  function applyActiveApiProfile(profile) {
    const normalized = modules.state.normalizeApiProfileRecord(profile || {}, 0);
    modules.state.state.activeApiProfileId = normalized.id;
    modules.state.state.settings.activeApiProfileId = normalized.id;
    modules.state.state.settings.apiKey = normalized.apiKey;
    const keyInput = modules.runtime.getById("settingsApiKeyInput");
    if (keyInput) keyInput.value = normalized.apiKey;
    renderApiProfileControls();
  }

  function readApiProfilesFromUi(settings) {
    const profiles = modules.state.normalizeApiProfileList(modules.state.state.apiProfiles);
    const apiKey = String(settings.apiKey || "").trim();
    const activeId = String(modules.state.state.activeApiProfileId || settings.activeApiProfileId || "").trim();
    const nameInput = modules.runtime.getById("settingsApiProfileNameInput");
    const profileName = String((nameInput && nameInput.value) || "").trim();
    const now = Date.now();

    if (!apiKey) return { profiles, activeApiProfileId: "" };

    const existingIndex = profiles.findIndex((item) => String(item.id) === activeId);
    if (existingIndex >= 0) {
      profiles[existingIndex] = modules.state.normalizeApiProfileRecord({
        ...profiles[existingIndex],
        name: profileName || profiles[existingIndex].name,
        apiKey,
        updatedAt: now
      }, existingIndex);
      return { profiles: modules.state.normalizeApiProfileList(profiles), activeApiProfileId: profiles[existingIndex].id };
    }

    const duplicate = profiles.find((item) => String(item.apiKey).trim() === apiKey);
    if (duplicate) {
      duplicate.name = profileName || duplicate.name;
      duplicate.updatedAt = now;
      return { profiles: modules.state.normalizeApiProfileList(profiles), activeApiProfileId: duplicate.id };
    }

    const nextProfile = modules.state.normalizeApiProfileRecord({
      name: profileName || `API ${profiles.length + 1}`,
      apiKey,
      createdAt: now,
      updatedAt: now
    }, profiles.length);
    return { profiles: modules.state.normalizeApiProfileList([nextProfile, ...profiles]), activeApiProfileId: nextProfile.id };
  }

  function readSettingsForm() {
    return modules.state.normalizeSettings({
      apiKey: modules.runtime.getById("settingsApiKeyInput")?.value || "",
      pollInterval: modules.runtime.getById("settingsPollIntervalInput")?.value,
      timeout: modules.runtime.getById("settingsTimeoutInput")?.value,
      maxConcurrentTasks: modules.runtime.getById("settingsMaxConcurrentTasksInput")?.value,
      aiOptimizeAppId: modules.runtime.getById("settingsAiOptimizeAppIdInput")?.value || "",
      autoFillEmptyImageInputs: modules.runtime.getById("settingsAutoFillEmptyImageInputs")?.checked === true,
      appPickerLayout: modules.runtime.getById("settingsAppPickerLayoutInput")?.checked === true ? "compact" : "visual",
      activeApiProfileId: modules.state.state.activeApiProfileId || modules.runtime.getById("settingsApiProfileSelect")?.value || ""
    });
  }

  function readAdvancedSettingsForm() {
    return modules.state.normalizeSettings({
      ...modules.state.state.settings,
      pollInterval: modules.runtime.getById("settingsPollIntervalInput")?.value,
      timeout: modules.runtime.getById("settingsTimeoutInput")?.value,
      maxConcurrentTasks: modules.runtime.getById("settingsMaxConcurrentTasksInput")?.value,
      aiOptimizeAppId: modules.runtime.getById("settingsAiOptimizeAppIdInput")?.value || "",
      autoFillEmptyImageInputs: modules.runtime.getById("settingsAutoFillEmptyImageInputs")?.checked === true,
      appPickerLayout: modules.runtime.getById("settingsAppPickerLayoutInput")?.checked === true ? "compact" : "visual",
      apiKey: modules.state.state.settings.apiKey,
      activeApiProfileId: modules.state.state.activeApiProfileId || modules.state.state.settings.activeApiProfileId || ""
    });
  }

  async function writeSettingsStorage(nextSettings) {
    await modules.runtime.storageSetItem(
      modules.state.STORAGE_KEYS.SETTINGS,
      JSON.stringify({
        pollInterval: nextSettings.pollInterval,
        timeout: nextSettings.timeout,
        maxConcurrentTasks: nextSettings.maxConcurrentTasks,
        aiOptimizeAppId: nextSettings.aiOptimizeAppId,
        autoFillEmptyImageInputs: nextSettings.autoFillEmptyImageInputs,
        appPickerLayout: nextSettings.appPickerLayout,
        activeApiProfileId: nextSettings.activeApiProfileId
      })
    );
  }

  function applySettingsSnapshot(nextSettings, options = {}) {
    modules.state.state.settings = nextSettings;
    modules.state.state.settingsLoaded = true;
    if (!options.skipFillForm) {
      fillSettingsForm(nextSettings);
    }
    if (modules.workspace && typeof modules.workspace.updateRunButtonState === "function") {
      modules.workspace.updateRunButtonState();
    }
    if (modules.workspace && typeof modules.workspace.renderWorkspace === "function") {
      modules.workspace.renderWorkspace();
    }
    if (modules.apps && typeof modules.apps.renderAppPickerList === "function") {
      modules.apps.renderAppPickerList();
    }
    renderSettingsDiagnostics(options.diagnosticsMessage || "当前设置已同步。", {
      runtime: modules.state.state.hostRuntime,
      hasApiKey: Boolean(nextSettings.apiKey)
    });
  }

  async function loadSettingsSnapshot() {
    const apiKey = String((await modules.runtime.storageGetItem(modules.state.STORAGE_KEYS.API_KEY)) || "").trim();
    const rawSettings = modules.runtime.readJsonText(await modules.runtime.storageGetItem(modules.state.STORAGE_KEYS.SETTINGS), {});
    const rawApiProfiles = modules.runtime.readJsonText(await modules.runtime.storageGetItem(modules.state.STORAGE_KEYS.API_PROFILES), null);
    const storedProfiles = modules.state.normalizeApiProfileList(
      Array.isArray(rawApiProfiles) ? rawApiProfiles : rawApiProfiles && Array.isArray(rawApiProfiles.profiles) ? rawApiProfiles.profiles : []
    );
    const migratedProfiles = storedProfiles.length || !apiKey
      ? storedProfiles
      : modules.state.normalizeApiProfileList([{ name: "默认 API", apiKey }]);
    const activeApiProfileId = String(
      (rawApiProfiles && rawApiProfiles.activeApiProfileId) ||
        (rawSettings && rawSettings.activeApiProfileId) ||
        ""
    ).trim();
    const activeProfile =
      migratedProfiles.find((profile) => String(profile.id) === activeApiProfileId) ||
      migratedProfiles.find((profile) => String(profile.apiKey) === apiKey) ||
      migratedProfiles[0] ||
      null;
    modules.state.state.apiProfiles = migratedProfiles;
    modules.state.state.activeApiProfileId = activeProfile ? activeProfile.id : "";
    return modules.state.normalizeSettings({
      apiKey: activeProfile ? activeProfile.apiKey : apiKey,
      pollInterval: rawSettings && rawSettings.pollInterval,
      timeout: rawSettings && rawSettings.timeout,
      maxConcurrentTasks: rawSettings && rawSettings.maxConcurrentTasks,
      aiOptimizeAppId: rawSettings && rawSettings.aiOptimizeAppId,
      autoFillEmptyImageInputs: rawSettings ? rawSettings.autoFillEmptyImageInputs : undefined,
      appPickerLayout: rawSettings && rawSettings.appPickerLayout,
      activeApiProfileId: activeProfile ? activeProfile.id : ""
    });
  }

  async function saveSettingsSnapshot(settings) {
    const normalized = modules.state.normalizeSettings(settings);
    const apiProfileState = readApiProfilesFromUi(normalized);
    const activeProfile =
      apiProfileState.profiles.find((profile) => String(profile.id) === String(apiProfileState.activeApiProfileId)) ||
      apiProfileState.profiles[0] ||
      null;
    const nextSettings = modules.state.normalizeSettings({
      ...normalized,
      apiKey: activeProfile ? activeProfile.apiKey : normalized.apiKey,
      activeApiProfileId: activeProfile ? activeProfile.id : ""
    });
    await modules.runtime.storageSetItem(modules.state.STORAGE_KEYS.API_KEY, nextSettings.apiKey);
    await modules.runtime.storageSetItem(
      modules.state.STORAGE_KEYS.API_PROFILES,
      JSON.stringify({
        version: 1,
        activeApiProfileId: nextSettings.activeApiProfileId,
        profiles: apiProfileState.profiles
      })
    );
    await writeSettingsStorage(nextSettings);

    modules.state.state.apiProfiles = apiProfileState.profiles;
    modules.state.state.activeApiProfileId = nextSettings.activeApiProfileId;
    applySettingsSnapshot(nextSettings);
    renderSettingsStatus("设置已保存到宿主本地存储。", "success");
    modules.ui.logToWorkspace(
      `设置已保存：轮询 ${nextSettings.pollInterval}s，超时 ${nextSettings.timeout}s，并发 ${nextSettings.maxConcurrentTasks} 个。`,
      "success"
    );
    return nextSettings;
  }

  async function saveAdvancedSettingsSnapshot(options = {}) {
    const nextSettings = readAdvancedSettingsForm();
    await writeSettingsStorage(nextSettings);
    modules.state.state.activeApiProfileId = nextSettings.activeApiProfileId;
    applySettingsSnapshot(nextSettings, {
      diagnosticsMessage: "高级设置已自动同步。",
      skipFillForm: true
    });
    if (!options.quiet) {
      renderSettingsStatus("高级设置已自动保存并立即生效。", "success");
    }
    return nextSettings;
  }

  async function initializeSettings() {
    renderSettingsStatus("正在读取本地设置...", "info");
    try {
      if (modules.runtime.isPluginRuntime()) {
        const hostInfo = await modules.runtime.callHost("host.ping");
        modules.state.state.hostRuntime = hostInfo && hostInfo.runtime ? String(hostInfo.runtime) : "uxp-host";
      } else {
        modules.state.state.hostRuntime = "browser-preview";
      }
    } catch (_) {
      modules.state.state.hostRuntime = modules.runtime.isPluginRuntime() ? "uxp-host" : "browser-preview";
    }

    const snapshot = await loadSettingsSnapshot();
    modules.state.state.settings = snapshot;
    modules.state.state.settingsLoaded = true;
    fillSettingsForm(snapshot);
    setApiKeyVisibility(false);
    renderSettingsStatus("设置已加载，可以直接修改并保存。", "success");
    renderSettingsDiagnostics("当前设置快照已读取完成。", {
      runtime: modules.state.state.hostRuntime,
      hasApiKey: Boolean(snapshot.apiKey)
    });

    await refreshAccountSummary({ apiKey: snapshot.apiKey, quiet: true });
  }

  function bindAppManagerControls() {
    const runtime = modules.runtime;
    const searchInput = runtime.getById("appManagerSearchInput");
    const sortInput = runtime.getById("appManagerSortInput");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        modules.state.state.appManagerKeyword = searchInput.value || "";
        modules.apps.renderSavedAppsList();
      });
    }
    if (sortInput) {
      sortInput.value = modules.state.state.appManagerSort || "manual";
      sortInput.addEventListener("change", () => {
        modules.state.state.appManagerSort = sortInput.value || "manual";
        modules.apps.renderSavedAppsList();
      });
    }
  }

  function bindSettingsActions() {
    const runtime = modules.runtime;
    const saveButton = runtime.getById("btnSaveSettings");
    const resetButton = runtime.getById("btnResetSettings");
    const apiProfileSelect = runtime.getById("settingsApiProfileSelect");
    const newApiProfileButton = runtime.getById("btnNewApiProfile");
    const deleteApiProfileButton = runtime.getById("btnDeleteApiProfile");
    const apiProfileList = runtime.getById("apiProfileList");
    const resetAiOptimizeButton = runtime.getById("btnResetAiOptimizeAppId");
    const parseAppButton = runtime.getById("btnParseApp");
    const saveEditingAppButton = runtime.getById("btnSaveEditingApp");
    const deleteEditingAppButton = runtime.getById("btnDeleteEditingApp");
    const saveTemplateButton = runtime.getById("btnSaveTemplate");
    const resetTemplateButton = runtime.getById("btnResetTemplateEditor");
    const loadParseDebugButton = runtime.getById("btnLoadParseDebug");
    const fieldIds = [
      "settingsApiKeyInput",
      "settingsApiProfileNameInput"
    ];
    const advancedSettingFieldIds = [
      "settingsPollIntervalInput",
      "settingsTimeoutInput",
      "settingsMaxConcurrentTasksInput",
      "settingsAiOptimizeAppIdInput",
      "settingsAutoFillEmptyImageInputs",
      "settingsAppPickerLayoutInput"
    ];
    const immediateAdvancedFieldIds = new Set([
      "settingsAutoFillEmptyImageInputs",
      "settingsAppPickerLayoutInput"
    ]);
    let advancedSaveTimer = null;

    bindAppManagerControls();

    function scheduleAdvancedSettingsSave(sourceId, options = {}) {
      const run = async () => {
        advancedSaveTimer = null;
        try {
          await saveAdvancedSettingsSnapshot({ quiet: true });
          renderSettingsStatus("高级设置已自动保存并立即生效。", "success");
        } catch (error) {
          renderSettingsStatus(`高级设置自动保存失败：${error.message}`, "error");
          modules.ui.logToWorkspace(`高级设置自动保存失败：${error.message}`, "error");
        }
      };

      if (advancedSaveTimer) {
        window.clearTimeout(advancedSaveTimer);
        advancedSaveTimer = null;
      }

      if (options.immediate) {
        void run();
        return;
      }

      renderSettingsStatus("高级设置将在停止输入后自动保存。", "pending");
      advancedSaveTimer = window.setTimeout(run, 450);
    }

    function prepareNewApiProfileDraft() {
      modules.state.state.activeApiProfileId = "";
      modules.state.state.settings.activeApiProfileId = "";
      const keyInput = runtime.getById("settingsApiKeyInput");
      const nameInput = runtime.getById("settingsApiProfileNameInput");
      const select = runtime.getById("settingsApiProfileSelect");
      const deleteButton = runtime.getById("btnDeleteApiProfile");
      if (keyInput) keyInput.value = "";
      if (nameInput) nameInput.value = `API ${modules.state.state.apiProfiles.length + 1}`;
      if (select) select.value = "";
      if (deleteButton) deleteButton.disabled = true;
      runtime.getById("apiProfileList")?.querySelectorAll(".api-profile-chip.is-active").forEach((button) => {
        button.classList.remove("is-active");
      });
      if (keyInput) keyInput.focus();
    }

    async function persistApiProfileSelection(profile) {
      if (!profile) return;
      applyActiveApiProfile(profile);
      const settings = modules.state.normalizeSettings({
        ...readSettingsForm(),
        apiKey: profile.apiKey,
        activeApiProfileId: profile.id
      });
      await saveSettingsSnapshot(settings);
      await refreshAccountSummary({ apiKey: settings.apiKey, quiet: true, force: true });
      renderSettingsStatus(`已切换到 API 档案：${profile.name}`, "success");
    }

    if (apiProfileSelect) {
      apiProfileSelect.addEventListener("change", async () => {
        const profile = modules.state.state.apiProfiles.find((item) => String(item.id) === String(apiProfileSelect.value));
        if (!profile) {
          prepareNewApiProfileDraft();
          renderSettingsStatus("已准备新增 API 档案，填写 Key 后点击保存设置。", "pending");
          return;
        }
        try {
          await persistApiProfileSelection(profile);
        } catch (error) {
          renderSettingsStatus(`切换 API 档案失败：${error.message}`, "error");
        }
      });
    }

    if (apiProfileList) {
      apiProfileList.addEventListener("click", async (event) => {
        const button = event.target && event.target.closest("[data-api-profile-id]");
        if (!button) return;
        const profile = modules.state.state.apiProfiles.find((item) => String(item.id) === String(button.getAttribute("data-api-profile-id")));
        if (!profile) return;
        try {
          await persistApiProfileSelection(profile);
        } catch (error) {
          renderSettingsStatus(`切换 API 档案失败：${error.message}`, "error");
        }
      });
    }

    if (newApiProfileButton) {
      newApiProfileButton.addEventListener("click", () => {
        prepareNewApiProfileDraft();
        renderSettingsStatus("已准备新增 API 档案，填写 Key 后点击保存设置。", "pending");
      });
    }

    if (deleteApiProfileButton) {
      deleteApiProfileButton.addEventListener("click", async () => {
        const active = getActiveApiProfile();
        if (!active) return;
        const nextProfiles = modules.state.state.apiProfiles.filter((profile) => String(profile.id) !== String(active.id));
        modules.state.state.apiProfiles = modules.state.normalizeApiProfileList(nextProfiles);
        const nextActive = modules.state.state.apiProfiles[0] || null;
        modules.state.state.activeApiProfileId = nextActive ? nextActive.id : "";
        modules.state.state.settings.apiKey = nextActive ? nextActive.apiKey : "";
        modules.state.state.settings.activeApiProfileId = nextActive ? nextActive.id : "";
        renderApiProfileControls();
        const keyInput = runtime.getById("settingsApiKeyInput");
        if (keyInput) keyInput.value = nextActive ? nextActive.apiKey : "";
        try {
          await saveSettingsSnapshot(modules.state.state.settings);
          await refreshAccountSummary({ apiKey: modules.state.state.settings.apiKey, quiet: true, force: true });
          renderSettingsStatus(`已删除 API 档案：${active.name}`, "warn");
        } catch (error) {
          renderSettingsStatus(`删除 API 档案失败：${error.message}`, "error");
        }
      });
    }

    fieldIds.forEach((id) => {
      const element = runtime.getById(id);
      if (!element) return;
      element.addEventListener("input", () => renderSettingsStatus("检测到未保存修改。", "pending"));
    });

    advancedSettingFieldIds.forEach((id) => {
      const element = runtime.getById(id);
      if (!element) return;
      const eventName = element.type === "checkbox" ? "change" : "input";
      element.addEventListener(eventName, () => {
        if (id === "settingsMaxConcurrentTasksInput") {
          const previewSettings = modules.state.normalizeSettings({
            ...modules.state.state.settings,
            maxConcurrentTasks: element.value
          });
          modules.state.state.settings.maxConcurrentTasks = previewSettings.maxConcurrentTasks;
          if (
            modules.workspace &&
            typeof modules.workspace.updateRunButtonState === "function"
          ) {
            modules.workspace.updateRunButtonState();
          }
        }
        scheduleAdvancedSettingsSave(id, { immediate: immediateAdvancedFieldIds.has(id) });
      });
    });

    if (saveButton) {
      saveButton.addEventListener("click", async () => {
        saveButton.disabled = true;
        renderSettingsStatus("正在保存设置...", "info");
        try {
          await saveSettingsSnapshot(readSettingsForm());
          await refreshAccountSummary({ quiet: true, force: true });
        } catch (error) {
          renderSettingsStatus(`设置保存失败：${error.message}`, "error");
          renderSettingsDiagnostics("保存设置时发生错误，请检查宿主桥接与当前环境。", {
            runtime: modules.state.state.hostRuntime,
            hasApiKey: Boolean(runtime.getById("settingsApiKeyInput")?.value)
          });
          modules.ui.logToWorkspace(`设置保存失败：${error.message}`, "error");
        } finally {
          saveButton.disabled = false;
        }
      });
    }

    if (resetButton) {
      setApiKeyVisibility(false);
      resetButton.addEventListener("click", () => {
        const input = runtime.getById("settingsApiKeyInput");
        const visible = input ? input.type !== "password" : false;
        setApiKeyVisibility(!visible);
        renderSettingsStatus("表单已恢复为当前已加载设置。", "info");
      });
    }

    if (resetAiOptimizeButton) {
      resetAiOptimizeButton.addEventListener("click", async () => {
        const input = runtime.getById("settingsAiOptimizeAppIdInput");
        if (input) input.value = modules.state.DEFAULT_AI_OPTIMIZE_APP_ID;
        scheduleAdvancedSettingsSave("settingsAiOptimizeAppIdInput", { immediate: true });
      });
    }

    if (parseAppButton) {
      parseAppButton.addEventListener("click", async () => {
        parseAppButton.disabled = true;
        try {
          const parsed = await modules.apps.parseAppReference();
          if (parsed) {
            renderSettingsDiagnostics(
              `应用解析完成：${parsed.name || parsed.appId || "未命名应用"}。`,
              {
                runtime: modules.state.state.hostRuntime,
                hasApiKey: Boolean(modules.state.state.settings.apiKey)
              }
            );
          }
        } catch (error) {
          runtime.setSummaryStatus(runtime.getById("appEditorStatus"), error.message, "error");
        } finally {
          parseAppButton.disabled = false;
        }
      });
    }

    ["appEditorAppIdInput", "appEditorNameInput", "appEditorDescriptionInput", "appEditorPreviewImageInput", "appEditorInputsInput"].forEach((id) => {
      const element = runtime.getById(id);
      if (!element) return;
      element.addEventListener("input", () => {
        if (id === "appEditorInputsInput") {
          modules.apps.renderAppInputsSummary(element.value || "[]");
        }
        runtime.setSummaryStatus(
          runtime.getById("appEditorStatus"),
          modules.state.state.editingAppId
            ? "已修改当前应用，记得保存。"
            : "输入应用 ID 或链接后解析，确认名称后保存。",
          "pending"
        );
      });
    });

    if (saveEditingAppButton) {
      saveEditingAppButton.addEventListener("click", async () => {
        try {
          await modules.apps.saveEditedApp();
          runtime.setSummaryStatus(runtime.getById("savedAppsSummary"), "应用已保存。", "success");
        } catch (error) {
          runtime.setSummaryStatus(runtime.getById("appEditorStatus"), `保存失败：${error.message}`, "error");
        }
      });
    }

    if (deleteEditingAppButton) {
      deleteEditingAppButton.addEventListener("click", async () => {
        if (!modules.state.state.editingAppId) return;
        await modules.apps.deleteAppById(modules.state.state.editingAppId);
        runtime.setSummaryStatus(runtime.getById("savedAppsSummary"), "应用已删除。", "warn");
      });
    }

    if (resetTemplateButton) {
      resetTemplateButton.addEventListener("click", async () => {
        await modules.templates.fillTemplateEditor(null);
      });
    }

    if (loadParseDebugButton) {
      loadParseDebugButton.addEventListener("click", async () => {
        try {
          const debug = await loadParseDebug();
          renderSettingsDiagnostics(
            debug ? "已加载最近一次应用解析调试记录。" : "当前还没有解析调试记录，请先解析一次应用。",
            {
              runtime: modules.state.state.hostRuntime,
              hasApiKey: Boolean(modules.state.state.settings.apiKey)
            }
          );
        } catch (error) {
          renderSettingsDiagnostics(`读取解析调试记录失败：${error.message}`, {
            runtime: modules.state.state.hostRuntime,
            hasApiKey: Boolean(modules.state.state.settings.apiKey)
          });
        }
      });
    }

    ["templateTitleInput", "templateContentInput"].forEach((id) => {
      const element = runtime.getById(id);
      if (!element) return;
      element.addEventListener("input", () => {
        modules.templates.updateTemplateLengthHint();
      });
    });

    if (saveTemplateButton) {
      saveTemplateButton.addEventListener("click", async () => {
        try {
          await modules.templates.saveEditedTemplate();
          runtime.setSummaryStatus(runtime.getById("savedTemplatesSummary"), "模板已保存。", "success");
        } catch (error) {
          runtime.setSummaryStatus(runtime.getById("templateStatusSummary"), `保存失败：${error.message}`, "error");
        }
      });
    }

    document.addEventListener("click", async (event) => {
      const actionTarget = event.target && event.target.closest("[data-action]");
      if (!actionTarget) return;

      const action = actionTarget.getAttribute("data-action");
      const appId = actionTarget.getAttribute("data-app-id");
      if (action === "edit-app" && appId) {
        modules.apps.openAppEditor(appId);
        return;
      }
      if (action === "delete-app" && appId) {
        await modules.apps.deleteAppById(appId);
        runtime.setSummaryStatus(runtime.getById("savedAppsSummary"), "应用已删除。", "warn");
      }
    });
  }

  modules.settings = {
    renderSettingsStatus,
    renderSettingsDiagnostics,
    updateAccountSummary,
    refreshAccountSummary,
    loadParseDebug,
    initializeSettings,
    bindSettingsActions
  };
})(window);
