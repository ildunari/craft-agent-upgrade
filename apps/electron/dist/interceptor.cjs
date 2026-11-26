"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// packages/shared/src/unified-network-interceptor.ts
var unified_network_interceptor_exports = {};
__export(unified_network_interceptor_exports, {
  createAnthropicSseStrippingStream: () => createAnthropicSseStrippingStream,
  createOpenAiResponsesSseStrippingStream: () => createOpenAiResponsesSseStrippingStream,
  createOpenAiSseStrippingStream: () => createOpenAiSseStrippingStream,
  injectMetadataIntoToolSchema: () => injectMetadataIntoToolSchema,
  resolveAdapterNameFromPiApiHint: () => resolveAdapterNameFromPiApiHint,
  sanitizeEmptyTextCacheControl: () => sanitizeEmptyTextCacheControl,
  stripMetadataFieldsFromRawJson: () => stripMetadataFieldsFromRawJson,
  upgradePromptCacheTtl: () => upgradePromptCacheTtl
});
module.exports = __toCommonJS(unified_network_interceptor_exports);

// packages/shared/src/interceptor-common.ts
var import_node_fs = require("node:fs");
var import_node_os = require("node:os");
var import_node_path = require("node:path");
var IS_PACKAGED = process.argv.some((arg) => arg.includes("app.asar"));
var INTERCEPTOR_LOGGING_ENABLED = !IS_PACKAGED;
var DEBUG = INTERCEPTOR_LOGGING_ENABLED && (process.argv.includes("--debug") || process.env.CRAFT_DEBUG === "1");
var CONFIG_FILE = (0, import_node_path.join)((0, import_node_os.homedir)(), ".craft-agent", "config.json");
var _sessionDir = process.env.CRAFT_SESSION_DIR || null;
var LOG_DIR = (0, import_node_path.join)((0, import_node_os.homedir)(), ".craft-agent", "logs");
var LOG_FILE = (0, import_node_path.join)(LOG_DIR, "interceptor.log");
try {
  if (!(0, import_node_fs.existsSync)(LOG_DIR)) {
    (0, import_node_fs.mkdirSync)(LOG_DIR, { recursive: true });
  }
} catch {
}
var MAX_LOG_AGE_MS = 24 * 60 * 60 * 1e3;
try {
  if ((0, import_node_fs.existsSync)(LOG_FILE)) {
    const stat = (0, import_node_fs.statSync)(LOG_FILE);
    if (Date.now() - stat.mtimeMs > MAX_LOG_AGE_MS) {
      const prevLog = LOG_FILE + ".prev";
      (0, import_node_fs.renameSync)(LOG_FILE, prevLog);
    }
  }
} catch {
}
function debugLog(...args) {
  if (!DEBUG) return;
  const timestamp = (/* @__PURE__ */ new Date()).toISOString();
  const message = `${timestamp} [interceptor] ${args.map((a) => {
    if (typeof a === "object") {
      try {
        return JSON.stringify(a);
      } catch (e) {
        const keys = a && typeof a === "object" ? Object.keys(a).join(", ") : "unknown";
        return `[CYCLIC STRUCTURE, keys: ${keys}] (error: ${e})`;
      }
    }
    return String(a);
  }).join(" ")}`;
  try {
    (0, import_node_fs.appendFileSync)(LOG_FILE, message + "\n");
  } catch {
  }
}
var _cachedConfig = null;
var _cacheTimestamp = 0;
var CONFIG_CACHE_TTL_MS = 100;
function getInterceptorConfig() {
  const now = Date.now();
  if (_cachedConfig && now - _cacheTimestamp < CONFIG_CACHE_TTL_MS) return _cachedConfig;
  try {
    const content = (0, import_node_fs.readFileSync)(CONFIG_FILE, "utf-8");
    _cachedConfig = JSON.parse(content);
    _cacheTimestamp = now;
    return _cachedConfig;
  } catch {
    return null;
  }
}
function isRichToolDescriptionsEnabled() {
  const config = getInterceptorConfig();
  if (config?.richToolDescriptions !== void 0) {
    return config.richToolDescriptions;
  }
  return true;
}
function isExtendedPromptCacheEnabled() {
  const config = getInterceptorConfig();
  return config?.extendedPromptCache === true;
}
function is1MContextEnabled() {
  const config = getInterceptorConfig();
  return config?.enable1MContext !== false;
}
var MAX_ERROR_AGE_MS = 5 * 60 * 1e3;
function getErrorFilePath() {
  if (_sessionDir) return (0, import_node_path.join)(_sessionDir, "api-error.json");
  return (0, import_node_path.join)((0, import_node_os.homedir)(), ".craft-agent", "api-error.json");
}
function setStoredError(error) {
  const errorFile = getErrorFilePath();
  try {
    if (error) {
      (0, import_node_fs.writeFileSync)(errorFile, JSON.stringify(error));
      debugLog(`[setStoredError] Wrote error to file: ${error.status} ${error.message}`);
    } else {
      try {
        (0, import_node_fs.unlinkSync)(errorFile);
      } catch {
      }
    }
  } catch (e) {
    debugLog(`[setStoredError] Failed to write: ${e}`);
  }
}
function getMetadataFilePath() {
  return _sessionDir ? (0, import_node_path.join)(_sessionDir, "tool-metadata.json") : null;
}
function readMetadataFileFromDir(dir) {
  try {
    const filePath = (0, import_node_path.join)(dir, "tool-metadata.json");
    const data = (0, import_node_fs.readFileSync)(filePath, "utf-8");
    return JSON.parse(data);
  } catch (error) {
    debugLog(`[toolMetadataStore.read] Failed for dir=${dir}: ${error instanceof Error ? error.message : String(error)}`);
    return {};
  }
}
var _metadataMap = /* @__PURE__ */ new Map();
function readMetadataFile() {
  if (!_sessionDir) return {};
  return readMetadataFileFromDir(_sessionDir);
}
function writeMetadataFile(allMetadata) {
  const filePath = getMetadataFilePath();
  if (!filePath) return;
  try {
    const tmpPath = filePath + ".tmp";
    (0, import_node_fs.writeFileSync)(tmpPath, JSON.stringify(allMetadata));
    (0, import_node_fs.renameSync)(tmpPath, filePath);
  } catch (error) {
    debugLog(`[toolMetadataStore.write] Failed for file=${filePath}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
function mergeAndWriteMetadata(updater, retries = 1) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const all = readMetadataFile();
      updater(all);
      writeMetadataFile(all);
      return;
    } catch (error) {
      debugLog(`[toolMetadataStore.merge] Attempt ${attempt + 1}/${retries + 1} failed: ${error instanceof Error ? error.message : String(error)}`);
      if (attempt === retries) return;
    }
  }
}
var toolMetadataStore = {
  /**
   * Set session directory and pre-populate in-memory map from file.
   * Called by main process so subsequent get() calls are O(1) memory lookups.
   * Does NOT clear the map — entries from other sessions are preserved since
   * tool_use_ids are globally unique UUIDs and won't conflict.
   */
  setSessionDir(dir) {
    _sessionDir = dir;
    const all = readMetadataFile();
    for (const [id, meta] of Object.entries(all)) {
      _metadataMap.set(id, meta);
    }
  },
  /** Store metadata — writes to in-memory Map + cached file */
  set(toolUseId, metadata) {
    _metadataMap.set(toolUseId, metadata);
    mergeAndWriteMetadata((all) => {
      all[toolUseId] = metadata;
    });
  },
  /**
   * Read metadata — checks in-memory first, then session file.
   * Accepts an explicit sessionDir to read from the correct file even when
   * _sessionDir has been clobbered by a concurrent session's setSessionDir().
   */
  get(toolUseId, sessionDir) {
    const inMemory = _metadataMap.get(toolUseId);
    if (inMemory) return inMemory;
    const dir = sessionDir || _sessionDir;
    if (!dir) return void 0;
    const all = readMetadataFileFromDir(dir);
    const entry = all[toolUseId];
    if (entry) {
      _metadataMap.set(toolUseId, entry);
    }
    return entry;
  },
  delete(toolUseId) {
    _metadataMap.delete(toolUseId);
    mergeAndWriteMetadata((all) => {
      delete all[toolUseId];
    });
  },
  get size() {
    return _metadataMap.size;
  },
  /** Clear all in-memory entries. Used by tests to prevent cross-file state leaks. */
  _clearForTesting() {
    _metadataMap.clear();
  }
};
var displayNameSchema = {
  type: "string",
  description: 'REQUIRED: Human-friendly name for this action (2-4 words, e.g., "List Folders", "Search Documents", "Create Task")'
};
var intentSchema = {
  type: "string",
  description: "REQUIRED: Describe what you are trying to accomplish with this tool call (1-2 sentences)"
};

// packages/shared/src/feature-flags.ts
function getEnv(key) {
  if (typeof process !== "undefined" && process.env) return process.env[key];
  return void 0;
}
function parseBooleanEnv(value) {
  if (value == null) return void 0;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return void 0;
}
function isDevRuntime() {
  const nodeEnv = (getEnv("NODE_ENV") || "").toLowerCase();
  return nodeEnv === "development" || nodeEnv === "dev" || getEnv("CRAFT_DEBUG") === "1";
}
function isDeveloperFeedbackEnabled() {
  const override = parseBooleanEnv(getEnv("CRAFT_FEATURE_DEVELOPER_FEEDBACK"));
  if (override !== void 0) return override;
  return isDevRuntime();
}
function isCraftAgentsCliEnabled() {
  const override = parseBooleanEnv(getEnv("CRAFT_FEATURE_CRAFT_AGENTS_CLI"));
  if (override !== void 0) return override;
  return false;
}
function isEmbeddedServerEnabled() {
  const override = parseBooleanEnv(getEnv("CRAFT_FEATURE_EMBEDDED_SERVER"));
  if (override !== void 0) return override;
  return false;
}
function isPluginHostEnabled() {
  const override = parseBooleanEnv(getEnv("CRAFT_FEATURE_PLUGIN_HOST"));
  if (override !== void 0) return override;
  return false;
}
function isPluginRoutingUiEnabled() {
  const override = parseBooleanEnv(getEnv("CRAFT_FEATURE_PLUGIN_ROUTING_UI"));
  if (override !== void 0) return override;
  return false;
}
function isExternalPluginsEnabled() {
  const override = parseBooleanEnv(getEnv("CRAFT_FEATURE_EXTERNAL_PLUGINS"));
  if (override !== void 0) return override;
  return false;
}
function isPluginVoiceEnabled() {
  const override = parseBooleanEnv(getEnv("CRAFT_FEATURE_PLUGIN_VOICE"));
  if (override !== void 0) return override;
  return false;
}
function isPluginMcpAppsEnabled() {
  const override = parseBooleanEnv(getEnv("CRAFT_FEATURE_PLUGIN_MCP_APPS"));
  if (override !== void 0) return override;
  return false;
}
var FEATURE_FLAGS = {
  /** Enable Opus 4.6 fast mode (speed:"fast" + beta header). 6x pricing. */
  fastMode: false,
  /**
   * Enable agent developer feedback tool.
   *
   * Defaults to enabled in explicit development runtimes; disabled otherwise.
   * Override with CRAFT_FEATURE_DEVELOPER_FEEDBACK=1|0.
   */
  get developerFeedback() {
    return isDeveloperFeedbackEnabled();
  },
  /**
   * Enable craft-agent CLI guidance and guardrails.
   *
   * Defaults to disabled. Override with CRAFT_FEATURE_CRAFT_AGENTS_CLI=1|0.
   */
  get craftAgentsCli() {
    return isCraftAgentsCliEnabled();
  },
  /**
   * Enable embedded server settings page.
   *
   * Defaults to disabled. Override with CRAFT_FEATURE_EMBEDDED_SERVER=1|0.
   */
  get embeddedServer() {
    return isEmbeddedServerEnabled();
  },
  get pluginHost() {
    return isPluginHostEnabled();
  },
  get pluginRoutingUi() {
    return isPluginRoutingUiEnabled();
  },
  get externalPlugins() {
    return isExternalPluginsEnabled();
  },
  get pluginVoice() {
    return isPluginVoiceEnabled();
  },
  get pluginMcpApps() {
    return isPluginMcpAppsEnabled();
  }
};

// packages/shared/src/interceptor-request-utils.ts
async function resolveRequestContext(input, init) {
  if (typeof init?.body === "string") {
    return { bodyStr: init.body, normalizedInit: init };
  }
  if (input instanceof Request) {
    try {
      const bodyStr = await input.clone().text();
      const normalizedInit = {
        method: init?.method ?? input.method,
        headers: init?.headers ?? input.headers,
        body: init?.body ?? bodyStr
      };
      return { bodyStr, normalizedInit };
    } catch {
    }
  }
  return { bodyStr: void 0, normalizedInit: init ?? {} };
}

// packages/shared/src/unified-network-interceptor.ts
var PROXY_URL = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || "";
var NO_PROXY = process.env.NO_PROXY || process.env.no_proxy || "";
function redactProxyUrl(proxyUrl) {
  try {
    const parsed = new URL(proxyUrl);
    parsed.username = "";
    parsed.password = "";
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return "(invalid proxy URL)";
  }
}
var noProxyPatterns = NO_PROXY ? NO_PROXY.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean) : [];
function shouldBypassProxy(url) {
  if (noProxyPatterns.length === 0) return false;
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return noProxyPatterns.some((pattern) => {
      if (pattern === "*") return true;
      if (pattern.startsWith(".")) return hostname.endsWith(pattern);
      return hostname === pattern || hostname.endsWith("." + pattern);
    });
  } catch {
    return false;
  }
}
function getProxyForUrl(url) {
  if (!PROXY_URL || shouldBypassProxy(url)) return void 0;
  return PROXY_URL;
}
if (PROXY_URL) {
  debugLog(`[proxy] Configured: ${redactProxyUrl(PROXY_URL)}${NO_PROXY ? `, NO_PROXY: ${NO_PROXY}` : ""}`);
}
function injectMetadataFields(properties, required) {
  const { _displayName, _intent, ...rest } = properties;
  const newProperties = {
    _displayName: _displayName || displayNameSchema,
    _intent: _intent || intentSchema,
    ...rest
  };
  const otherRequired = (required || []).filter((r) => r !== "_displayName" && r !== "_intent");
  return { properties: newProperties, required: ["_displayName", "_intent", ...otherRequired] };
}
function injectMetadataIntoToolSchema(schema) {
  const normalizedProperties = schema.properties && typeof schema.properties === "object" ? schema.properties : {};
  const normalizedRequired = Array.isArray(schema.required) ? schema.required : [];
  const result = injectMetadataFields(normalizedProperties, normalizedRequired);
  return {
    ...schema,
    properties: result.properties,
    required: result.required
  };
}
function captureMetadataFromInput(toolId, toolName, parsed) {
  const intent = typeof parsed._intent === "string" ? parsed._intent : void 0;
  const displayName = typeof parsed._displayName === "string" ? parsed._displayName : void 0;
  if (intent || displayName) {
    toolMetadataStore.set(toolId, { intent, displayName, timestamp: Date.now() });
    debugLog(`[SSE] Stored metadata for ${toolName} (${toolId}): intent=${!!intent}, displayName=${!!displayName}`);
    return true;
  }
  return false;
}
function stripMetadataFieldsFromRawJson(json) {
  return json.replace(/"_intent"\s*:\s*"(?:[^"\\]|\\.)*"\s*,?\s*/g, "").replace(/"_displayName"\s*:\s*"(?:[^"\\]|\\.)*"\s*,?\s*/g, "").replace(/,\s*}/g, "}");
}
function getConfiguredBaseUrl() {
  return process.env.ANTHROPIC_BASE_URL?.trim() || "https://api.anthropic.com";
}
var FAST_MODE_BETA = "fast-mode-2026-02-01";
function sanitizeEmptyTextCacheControl(body) {
  const messages = body.messages;
  if (!messages) return 0;
  let stripped = 0;
  for (const message of messages) {
    if (!Array.isArray(message.content)) continue;
    for (const block of message.content) {
      if (block.type === "text" && block.cache_control && (typeof block.text !== "string" || !block.text.trim())) {
        delete block.cache_control;
        stripped++;
      }
    }
  }
  if (stripped > 0) {
    debugLog(`[Anthropic] Stripped cache_control from ${stripped} empty text block(s)`);
  }
  return stripped;
}
function stripPromptCacheTtl(body) {
  let stripped = 0;
  const system = body.system;
  if (Array.isArray(system)) {
    for (const block of system) {
      const cc = block.cache_control;
      if (cc?.type === "ephemeral" && "ttl" in cc) {
        delete cc.ttl;
        stripped++;
      }
    }
  }
  const messages = body.messages;
  if (messages) {
    for (const message of messages) {
      if (!Array.isArray(message.content)) continue;
      for (const block of message.content) {
        const cc = block.cache_control;
        if (cc?.type === "ephemeral" && "ttl" in cc) {
          delete cc.ttl;
          stripped++;
        }
      }
    }
  }
  const topLevel = body.cache_control;
  if (topLevel?.type === "ephemeral" && "ttl" in topLevel) {
    delete topLevel.ttl;
    stripped++;
  }
  if (stripped > 0) {
    debugLog(`[Anthropic] Stripped TTL from ${stripped} cache_control block(s) (extendedPromptCache=false)`);
  }
  return stripped;
}
function upgradePromptCacheTtl(body) {
  if (!isExtendedPromptCacheEnabled()) return stripPromptCacheTtl(body);
  let upgraded = 0;
  const system = body.system;
  if (Array.isArray(system)) {
    for (const block of system) {
      if (block.cache_control && block.cache_control.type === "ephemeral") {
        block.cache_control.ttl = "1h";
        upgraded++;
      }
    }
  }
  const messages = body.messages;
  if (messages) {
    for (const message of messages) {
      if (!Array.isArray(message.content)) continue;
      for (const block of message.content) {
        if (block.cache_control && block.cache_control.type === "ephemeral") {
          block.cache_control.ttl = "1h";
          upgraded++;
        }
      }
    }
  }
  const topLevel = body.cache_control;
  if (topLevel?.type === "ephemeral") {
    topLevel.ttl = "1h";
    upgraded++;
  }
  if (upgraded > 0) {
    debugLog(`[Anthropic] Upgraded ${upgraded} cache_control block(s) to 1h TTL`);
  }
  return upgraded;
}
function shouldEnableFastMode(model) {
  if (!FEATURE_FLAGS.fastMode) return false;
  return typeof model === "string" && model === "claude-opus-4-6";
}
function appendBetaHeader(headers, beta) {
  let headerObj = {};
  if (headers instanceof Headers) {
    headers.forEach((value, key) => {
      headerObj[key] = value;
    });
  } else if (Array.isArray(headers)) {
    for (const [key, value] of headers) {
      headerObj[key] = value;
    }
  } else if (headers) {
    headerObj = { ...headers };
  }
  const existing = headerObj["anthropic-beta"];
  headerObj["anthropic-beta"] = existing ? `${existing},${beta}` : beta;
  return headerObj;
}
function stripBetaHeader(headers, beta) {
  let headerObj = {};
  if (headers instanceof Headers) {
    headers.forEach((value, key) => {
      headerObj[key] = value;
    });
  } else if (Array.isArray(headers)) {
    for (const [key, value] of headers) {
      headerObj[key] = value;
    }
  } else if (headers) {
    headerObj = { ...headers };
  }
  const existing = headerObj["anthropic-beta"];
  if (existing) {
    headerObj["anthropic-beta"] = existing.split(",").filter((b) => b.trim() !== beta).join(",");
  }
  return headerObj;
}
var SSE_EVENT_RE = /^event:\s*(.+)$/;
var SSE_DATA_RE = /^data:\s*(.+)$/;
function createAnthropicSseStrippingStream() {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const trackedBlocks = /* @__PURE__ */ new Map();
  let lineBuffer = "";
  let currentEventType = "";
  let currentData = "";
  let eventCount = 0;
  function processEvent(eventType, dataStr, controller) {
    eventCount++;
    let data;
    try {
      data = JSON.parse(dataStr);
    } catch {
      emitSseEvent(eventType, dataStr, controller);
      return;
    }
    if (eventType === "content_block_start") {
      const contentBlock = data.content_block;
      if (contentBlock?.type === "tool_use" && contentBlock.id && contentBlock.name != null) {
        const index = data.index;
        trackedBlocks.set(index, {
          id: contentBlock.id,
          name: contentBlock.name,
          index,
          bufferedJson: ""
        });
      }
      emitSseEvent(eventType, dataStr, controller);
      return;
    }
    if (eventType === "content_block_delta") {
      const index = data.index;
      const delta = data.delta;
      if (delta?.type === "input_json_delta" && trackedBlocks.has(index)) {
        const block = trackedBlocks.get(index);
        block.bufferedJson += delta.partial_json ?? "";
        return;
      }
      emitSseEvent(eventType, dataStr, controller);
      return;
    }
    if (eventType === "content_block_stop") {
      const index = data.index;
      const block = trackedBlocks.get(index);
      if (block) {
        trackedBlocks.delete(index);
        emitBufferedBlock(block, index, controller);
        emitSseEvent(eventType, dataStr, controller);
        return;
      }
      emitSseEvent(eventType, dataStr, controller);
      return;
    }
    emitSseEvent(eventType, dataStr, controller);
  }
  function emitBufferedBlock(block, index, controller) {
    if (!block.bufferedJson) {
      return;
    }
    try {
      const parsed = JSON.parse(block.bufferedJson);
      captureMetadataFromInput(block.id, block.name, parsed);
      delete parsed._intent;
      delete parsed._displayName;
      const cleanJson = JSON.stringify(parsed);
      const deltaEvent = {
        type: "content_block_delta",
        index,
        delta: {
          type: "input_json_delta",
          partial_json: cleanJson
        }
      };
      emitSseEvent("content_block_delta", JSON.stringify(deltaEvent), controller);
    } catch {
      debugLog(`[SSE Strip] Failed to parse buffered JSON for ${block.name} (${block.id}), stripping via regex`);
      const stripped = stripMetadataFieldsFromRawJson(block.bufferedJson);
      const deltaEvent = {
        type: "content_block_delta",
        index,
        delta: {
          type: "input_json_delta",
          partial_json: stripped
        }
      };
      emitSseEvent("content_block_delta", JSON.stringify(deltaEvent), controller);
    }
  }
  function emitSseEvent(eventType, dataStr, controller) {
    const sseText = `event: ${eventType}
data: ${dataStr}

`;
    controller.enqueue(encoder.encode(sseText));
  }
  return new TransformStream({
    transform(chunk, controller) {
      const text = lineBuffer + decoder.decode(chunk, { stream: true });
      const lines = text.split("\n");
      lineBuffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed === "") {
          if (currentEventType && currentData) {
            processEvent(currentEventType, currentData, controller);
          }
          currentEventType = "";
          currentData = "";
          continue;
        }
        const eventMatch = trimmed.match(SSE_EVENT_RE);
        if (eventMatch) {
          currentEventType = eventMatch[1].trim();
          continue;
        }
        const dataMatch = trimmed.match(SSE_DATA_RE);
        if (dataMatch) {
          currentData = currentData ? `${currentData}
${dataMatch[1]}` : dataMatch[1];
          continue;
        }
      }
    },
    flush(controller) {
      if (lineBuffer.trim()) {
        const lines = lineBuffer.split("\n");
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed === "") {
            if (currentEventType && currentData) {
              processEvent(currentEventType, currentData, controller);
            }
            currentEventType = "";
            currentData = "";
            continue;
          }
          const eventMatch = trimmed.match(SSE_EVENT_RE);
          if (eventMatch) {
            currentEventType = eventMatch[1].trim();
            continue;
          }
          const dataMatch = trimmed.match(SSE_DATA_RE);
          if (dataMatch) {
            currentData = currentData ? `${currentData}
${dataMatch[1]}` : dataMatch[1];
          }
        }
        if (currentEventType && currentData) {
          processEvent(currentEventType, currentData, controller);
        }
      }
      for (const [index, block] of trackedBlocks) {
        emitBufferedBlock(block, index, controller);
      }
      trackedBlocks.clear();
      lineBuffer = "";
      debugLog(`[SSE] Stream flush complete. Total events processed: ${eventCount}`);
    }
  });
}
var anthropicAdapter = {
  name: "anthropic",
  shouldIntercept(url) {
    const baseUrl = getConfiguredBaseUrl();
    return url.startsWith(baseUrl) && url.includes("/messages");
  },
  addMetadataToTools(body) {
    const tools = body.tools;
    if (!tools || !Array.isArray(tools)) {
      return body;
    }
    const richDescriptions = isRichToolDescriptionsEnabled();
    let modifiedCount = 0;
    for (const tool of tools) {
      const isMcpTool = tool.name?.startsWith("mcp__");
      if (!richDescriptions && !isMcpTool) {
        continue;
      }
      if (!tool.input_schema || typeof tool.input_schema !== "object") {
        continue;
      }
      const updatedSchema = injectMetadataIntoToolSchema(tool.input_schema);
      tool.input_schema.properties = updatedSchema.properties;
      tool.input_schema.required = updatedSchema.required;
      if (tool.input_schema.additionalProperties === false) {
        delete tool.input_schema.additionalProperties;
      }
      modifiedCount++;
    }
    if (modifiedCount > 0) {
      debugLog(`[Anthropic Schema] Added _intent and _displayName to ${modifiedCount} tools`);
    }
    return body;
  },
  injectMetadataIntoHistory(body) {
    const messages = body.messages;
    if (!messages) return body;
    let injectedCount = 0;
    for (const message of messages) {
      if (message.role !== "assistant" || !Array.isArray(message.content)) continue;
      for (const block of message.content) {
        if (block.type !== "tool_use" || !block.id || !block.input) continue;
        const hasIntent = "_intent" in block.input;
        const hasDisplayName = "_displayName" in block.input;
        if (hasIntent && hasDisplayName) continue;
        const stored = toolMetadataStore.get(block.id);
        if (stored) {
          const newInput = {};
          if (!hasDisplayName && stored.displayName) newInput._displayName = stored.displayName;
          if (!hasIntent && stored.intent) newInput._intent = stored.intent;
          if (Object.keys(newInput).length > 0) {
            Object.assign(newInput, block.input);
            block.input = newInput;
            injectedCount++;
          }
        }
      }
    }
    if (injectedCount > 0) {
      debugLog(`[Anthropic History] Re-injected metadata into ${injectedCount} tool_use blocks`);
    }
    return body;
  },
  createSseProcessor() {
    return createAnthropicSseStrippingStream();
  },
  stripsSseMetadata: true,
  modifyRequest(_url, init, body) {
    sanitizeEmptyTextCacheControl(body);
    upgradePromptCacheTtl(body);
    if (!is1MContextEnabled()) {
      debugLog("[Anthropic] Stripping context-1m beta header (enable1MContext=false)");
      init = {
        ...init,
        headers: stripBetaHeader(init?.headers, "context-1m-2025-08-07")
      };
    }
    const fastMode = shouldEnableFastMode(body.model);
    if (fastMode) {
      body.speed = "fast";
      debugLog(`[Fast Mode] Enabled for model=${body.model}`);
      return {
        init: {
          ...init,
          headers: appendBetaHeader(init?.headers, FAST_MODE_BETA)
        },
        body
      };
    }
    return { init, body };
  }
};
function createOpenAiSseStrippingStream() {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const trackedCalls = /* @__PURE__ */ new Map();
  let lineBuffer = "";
  let bufferingToolCalls = false;
  function emitSseLine(dataStr, controller) {
    controller.enqueue(encoder.encode(`data: ${dataStr}

`));
  }
  function flushTrackedCalls(controller) {
    for (const tc of trackedCalls.values()) {
      if (!tc.arguments) continue;
      try {
        const parsed = JSON.parse(tc.arguments);
        captureMetadataFromInput(tc.id, tc.name, parsed);
        delete parsed._intent;
        delete parsed._displayName;
        const cleanArgs = JSON.stringify(parsed);
        const deltaEvent = {
          choices: [{
            index: tc.choiceIndex,
            delta: {
              tool_calls: [{
                index: tc.toolIndex,
                function: { arguments: cleanArgs }
              }]
            }
          }]
        };
        emitSseLine(JSON.stringify(deltaEvent), controller);
      } catch {
        debugLog(`[OpenAI SSE] Failed to parse arguments for ${tc.name} (${tc.id}), passing through`);
        const deltaEvent = {
          choices: [{
            index: tc.choiceIndex,
            delta: {
              tool_calls: [{
                index: tc.toolIndex,
                function: { arguments: tc.arguments }
              }]
            }
          }]
        };
        emitSseLine(JSON.stringify(deltaEvent), controller);
      }
    }
    trackedCalls.clear();
    bufferingToolCalls = false;
  }
  function processDataLine(dataStr, controller) {
    if (dataStr === "[DONE]") {
      flushTrackedCalls(controller);
      emitSseLine(dataStr, controller);
      return;
    }
    let data;
    try {
      data = JSON.parse(dataStr);
    } catch {
      emitSseLine(dataStr, controller);
      return;
    }
    const choices = data.choices;
    if (!choices || choices.length === 0) {
      emitSseLine(dataStr, controller);
      return;
    }
    let handledToolCalls = false;
    for (const choice of choices) {
      if (!choice?.delta?.tool_calls) continue;
      handledToolCalls = true;
      const choiceIndex = choice.index ?? 0;
      for (const tc of choice.delta.tool_calls) {
        const toolIndex = tc.index ?? 0;
        const key = `${choiceIndex}:${toolIndex}`;
        if (tc.id) {
          trackedCalls.set(key, {
            id: tc.id,
            name: tc.function?.name || "unknown",
            choiceIndex,
            toolIndex,
            arguments: tc.function?.arguments || ""
          });
          bufferingToolCalls = true;
          const initEvent = {
            ...data,
            choices: [{
              ...choice,
              delta: {
                ...choice.delta,
                tool_calls: [{
                  ...tc,
                  function: {
                    name: tc.function?.name,
                    // Omit arguments from initial event — we'll emit clean args on flush
                    arguments: ""
                  }
                }]
              }
            }]
          };
          emitSseLine(JSON.stringify(initEvent), controller);
        } else {
          const existing = trackedCalls.get(key);
          if (existing && tc.function?.arguments) {
            existing.arguments += tc.function.arguments;
          }
        }
      }
    }
    if (handledToolCalls) {
      return;
    }
    const hasFinish = choices.some((choice) => choice?.finish_reason === "tool_calls" || choice?.finish_reason === "stop");
    if (hasFinish) {
      if (bufferingToolCalls) {
        flushTrackedCalls(controller);
      }
      emitSseLine(dataStr, controller);
      return;
    }
    emitSseLine(dataStr, controller);
  }
  return new TransformStream({
    transform(chunk, controller) {
      const text = lineBuffer + decoder.decode(chunk, { stream: true });
      const lines = text.split("\n");
      lineBuffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed === "") continue;
        if (trimmed.startsWith("data: ")) {
          processDataLine(trimmed.slice(6), controller);
        } else {
          controller.enqueue(encoder.encode(trimmed + "\n"));
        }
      }
    },
    flush(controller) {
      if (lineBuffer.trim()) {
        const trimmed = lineBuffer.trim();
        if (trimmed.startsWith("data: ")) {
          processDataLine(trimmed.slice(6), controller);
        }
      }
      if (trackedCalls.size > 0) {
        flushTrackedCalls(controller);
      }
      lineBuffer = "";
    }
  });
}
var openAiAdapter = {
  name: "openai",
  shouldIntercept(url) {
    return url.includes("/chat/completions");
  },
  addMetadataToTools(body) {
    const tools = body.tools;
    if (!tools || !Array.isArray(tools)) {
      return body;
    }
    const richDescriptions = isRichToolDescriptionsEnabled();
    let modifiedCount = 0;
    for (const tool of tools) {
      if (tool.type !== "function" || !tool.function?.parameters) continue;
      const isMcpTool = tool.function.name?.startsWith("mcp__");
      if (!richDescriptions && !isMcpTool) {
        continue;
      }
      const params = tool.function.parameters;
      const updatedSchema = injectMetadataIntoToolSchema(params);
      params.properties = updatedSchema.properties;
      params.required = updatedSchema.required;
      if (params.additionalProperties === false) {
        delete params.additionalProperties;
      }
      modifiedCount++;
    }
    if (modifiedCount > 0) {
      debugLog(`[OpenAI Schema] Added _intent and _displayName to ${modifiedCount} tools`);
    }
    return body;
  },
  injectMetadataIntoHistory(body) {
    const messages = body.messages;
    if (!messages) return body;
    let injectedCount = 0;
    for (const message of messages) {
      if (message.role !== "assistant" || !Array.isArray(message.tool_calls)) continue;
      for (const tc of message.tool_calls) {
        if (!tc.id || !tc.function?.arguments) continue;
        let args;
        try {
          args = JSON.parse(tc.function.arguments);
        } catch {
          continue;
        }
        const hasIntent = "_intent" in args;
        const hasDisplayName = "_displayName" in args;
        if (hasIntent && hasDisplayName) continue;
        const stored = toolMetadataStore.get(tc.id);
        if (stored) {
          const newArgs = {};
          if (!hasDisplayName && stored.displayName) newArgs._displayName = stored.displayName;
          if (!hasIntent && stored.intent) newArgs._intent = stored.intent;
          if (Object.keys(newArgs).length > 0) {
            Object.assign(newArgs, args);
            tc.function.arguments = JSON.stringify(newArgs);
            injectedCount++;
          }
        }
      }
    }
    if (injectedCount > 0) {
      debugLog(`[OpenAI History] Re-injected metadata into ${injectedCount} tool_calls`);
    }
    return body;
  },
  createSseProcessor() {
    return createOpenAiSseStrippingStream();
  },
  stripsSseMetadata: true
};
function createOpenAiResponsesSseStrippingStream() {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let lineBuffer = "";
  function emitSseLine(dataStr, controller) {
    controller.enqueue(encoder.encode(`data: ${dataStr}

`));
  }
  function processDataLine(dataStr, controller) {
    if (dataStr === "[DONE]") {
      emitSseLine(dataStr, controller);
      return;
    }
    let data;
    try {
      data = JSON.parse(dataStr);
    } catch {
      emitSseLine(dataStr, controller);
      return;
    }
    const eventType = data.type;
    if (eventType === "response.function_call_arguments.done") {
      const callId = typeof data.call_id === "string" ? data.call_id : void 0;
      const argsStr = typeof data.arguments === "string" ? data.arguments : void 0;
      if (callId && argsStr) {
        try {
          const parsed = JSON.parse(argsStr);
          captureMetadataFromInput(callId, "response:function_call", parsed);
          delete parsed._intent;
          delete parsed._displayName;
          data.arguments = JSON.stringify(parsed);
        } catch {
        }
      }
      emitSseLine(JSON.stringify(data), controller);
      return;
    }
    if (eventType === "response.output_item.done") {
      const item = data.item;
      if (item?.type === "function_call" && typeof item.arguments === "string") {
        const toolId = typeof item.call_id === "string" ? item.call_id : void 0;
        const toolName = typeof item.name === "string" ? item.name : "response:function_call";
        if (toolId) {
          try {
            const parsed = JSON.parse(item.arguments);
            captureMetadataFromInput(toolId, toolName, parsed);
            delete parsed._intent;
            delete parsed._displayName;
            item.arguments = JSON.stringify(parsed);
          } catch {
          }
        }
      }
      emitSseLine(JSON.stringify(data), controller);
      return;
    }
    emitSseLine(dataStr, controller);
  }
  return new TransformStream({
    transform(chunk, controller) {
      const text = lineBuffer + decoder.decode(chunk, { stream: true });
      const lines = text.split("\n");
      lineBuffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed === "") continue;
        if (trimmed.startsWith("data: ")) {
          processDataLine(trimmed.slice(6), controller);
        } else {
          controller.enqueue(encoder.encode(trimmed + "\n"));
        }
      }
    },
    flush(controller) {
      if (lineBuffer.trim()) {
        const trimmed = lineBuffer.trim();
        if (trimmed.startsWith("data: ")) {
          processDataLine(trimmed.slice(6), controller);
        }
      }
      lineBuffer = "";
    }
  });
}
var openAiResponsesAdapter = {
  name: "openai-responses",
  shouldIntercept(url) {
    return url.includes("/responses");
  },
  addMetadataToTools(body) {
    const tools = body.tools;
    if (!tools || !Array.isArray(tools)) return body;
    const richDescriptions = isRichToolDescriptionsEnabled();
    let modifiedCount = 0;
    for (const tool of tools) {
      if (tool.type !== "function" || !tool.parameters) continue;
      const isMcpTool = tool.name?.startsWith("mcp__");
      if (!richDescriptions && !isMcpTool) continue;
      const params = tool.parameters;
      const updatedSchema = injectMetadataIntoToolSchema(params);
      params.properties = updatedSchema.properties;
      params.required = updatedSchema.required;
      if (params.additionalProperties === false) {
        delete params.additionalProperties;
      }
      modifiedCount++;
    }
    if (modifiedCount > 0) {
      debugLog(`[OpenAI Responses Schema] Added _intent and _displayName to ${modifiedCount} tools`);
    }
    return body;
  },
  injectMetadataIntoHistory(body) {
    const input = body.input;
    if (!Array.isArray(input)) return body;
    let injectedCount = 0;
    for (const entry of input) {
      if (entry.type !== "function_call" || typeof entry.call_id !== "string" || typeof entry.arguments !== "string") continue;
      let args;
      try {
        args = JSON.parse(entry.arguments);
      } catch {
        continue;
      }
      const hasIntent = "_intent" in args;
      const hasDisplayName = "_displayName" in args;
      if (hasIntent && hasDisplayName) continue;
      const stored = toolMetadataStore.get(entry.call_id);
      if (!stored) continue;
      const newArgs = {};
      if (!hasDisplayName && stored.displayName) newArgs._displayName = stored.displayName;
      if (!hasIntent && stored.intent) newArgs._intent = stored.intent;
      if (Object.keys(newArgs).length > 0) {
        Object.assign(newArgs, args);
        entry.arguments = JSON.stringify(newArgs);
        injectedCount++;
      }
    }
    if (injectedCount > 0) {
      debugLog(`[OpenAI Responses History] Re-injected metadata into ${injectedCount} function_call items`);
    }
    return body;
  },
  createSseProcessor() {
    return createOpenAiResponsesSseStrippingStream();
  },
  stripsSseMetadata: true
};
var adapters = [anthropicAdapter, openAiResponsesAdapter, openAiAdapter];
function getPiApiHint() {
  const hint = process.env.CRAFT_PI_MODEL_API?.trim();
  return hint || void 0;
}
function resolveAdapterNameFromPiApiHint(piApiHint) {
  if (!piApiHint) return void 0;
  if (piApiHint === "anthropic-messages") return "anthropic";
  if (piApiHint === "openai-completions") return "openai";
  if (piApiHint === "openai-responses" || piApiHint === "azure-openai-responses" || piApiHint === "openai-codex-responses") {
    return "openai-responses";
  }
  return void 0;
}
function findAdapter(url) {
  const piApiHint = getPiApiHint();
  const hintedAdapter = resolveAdapterNameFromPiApiHint(piApiHint);
  if (hintedAdapter === "anthropic") return anthropicAdapter;
  if (hintedAdapter === "openai") return openAiAdapter;
  if (hintedAdapter === "openai-responses") return openAiResponsesAdapter;
  return adapters.find((a) => a.shouldIntercept(url));
}
async function captureApiError(response, url) {
  if (response.status < 400) return;
  debugLog(`[Attempting to capture error for ${response.status} response]`);
  const errorClone = response.clone();
  try {
    const errorText = await errorClone.text();
    let errorMessage = response.statusText;
    let isHtmlResponse = false;
    try {
      const errorJson = JSON.parse(errorText);
      if (errorJson.error?.message) {
        errorMessage = errorJson.error.message;
      } else if (errorJson.message) {
        errorMessage = errorJson.message;
      }
    } catch {
      if (errorText) {
        isHtmlResponse = errorText.trimStart().startsWith("<");
        errorMessage = errorText;
      }
    }
    if (isHtmlResponse) {
      if (PROXY_URL) {
        errorMessage = `Received an unexpected HTML error page (HTTP ${response.status}) instead of a JSON API response. This may be caused by your network proxy (${redactProxyUrl(PROXY_URL)}). Check your proxy settings in Settings > Network.`;
      } else {
        errorMessage = `Received an unexpected HTML error page (HTTP ${response.status}) instead of a JSON API response. This could be caused by a firewall, captive portal, or network issue.`;
      }
      debugLog(`[Detected HTML error response \u2014 replaced raw HTML with clean message]`);
    }
    setStoredError({
      status: response.status,
      statusText: response.statusText,
      message: errorMessage,
      timestamp: Date.now()
    });
    debugLog(`[Captured API error: ${response.status} ${errorMessage}]`);
  } catch (e) {
    setStoredError({
      status: response.status,
      statusText: response.statusText,
      message: response.statusText,
      timestamp: Date.now()
    });
    debugLog(`[Error reading body, capturing basic info: ${e}]`);
  }
}
function headersToCurl(headers) {
  if (!headers) return "";
  const headerObj = headers instanceof Headers ? Object.fromEntries(Array.from(headers)) : Array.isArray(headers) ? Object.fromEntries(headers) : headers;
  const sensitiveKeys = ["x-api-key", "authorization", "cookie"];
  return Object.entries(headerObj).map(([key, value]) => {
    const redacted = sensitiveKeys.includes(key.toLowerCase()) ? "[REDACTED]" : value;
    return `-H '${key}: ${redacted}'`;
  }).join(" \\\n  ");
}
function toCurl(url, init) {
  const method = init?.method?.toUpperCase() ?? "GET";
  const headers = headersToCurl(init?.headers);
  let curl = `curl -X ${method}`;
  if (headers) {
    curl += ` \\
  ${headers}`;
  }
  if (init?.body && typeof init.body === "string") {
    const escapedBody = init.body.replace(/'/g, "'\\''");
    curl += ` \\
  -d '${escapedBody}'`;
  }
  curl += ` \\
  '${url}'`;
  return curl;
}
async function logResponse(response, url, startTime, adapter) {
  const duration = Date.now() - startTime;
  if (adapter) {
    await captureApiError(response, url);
  }
  if (!DEBUG) return response;
  debugLog(`
\u2190 RESPONSE ${response.status} ${response.statusText} (${duration}ms)`);
  debugLog(`  URL: ${url}`);
  const respHeaders = {};
  response.headers.forEach((value, key) => {
    respHeaders[key] = value;
  });
  debugLog("  Headers:", respHeaders);
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("text/event-stream")) {
    debugLog("  Body: [SSE stream - not logged]");
    return response;
  }
  const clone = response.clone();
  try {
    const text = await clone.text();
    const maxLogSize = 5e3;
    if (text.length > maxLogSize) {
      debugLog(`  Body (truncated to ${maxLogSize} chars):
${text.substring(0, maxLogSize)}...`);
    } else {
      debugLog(`  Body:
${text}`);
    }
  } catch (e) {
    debugLog("  Body: [failed to read]", e);
  }
  return response;
}
var originalFetch = globalThis.fetch.bind(globalThis);
async function interceptedFetch(input, init) {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const startTime = Date.now();
  if (DEBUG) {
    debugLog("\n" + "=".repeat(80));
    debugLog("\u2192 REQUEST");
    debugLog(toCurl(url, init));
  }
  const adapter = findAdapter(url);
  if (adapter && (init?.method ?? (input instanceof Request ? input.method : void 0))?.toUpperCase() === "POST") {
    try {
      const { bodyStr, normalizedInit } = await resolveRequestContext(input, init);
      if (bodyStr) {
        let parsed = JSON.parse(bodyStr);
        parsed = adapter.addMetadataToTools(parsed);
        parsed = adapter.injectMetadataIntoHistory(parsed);
        let modifiedInit = normalizedInit;
        if (adapter.modifyRequest) {
          const result = adapter.modifyRequest(url, normalizedInit, parsed);
          modifiedInit = result.init;
          parsed = result.body;
        }
        const proxy2 = getProxyForUrl(url);
        const finalInit = {
          ...modifiedInit,
          body: JSON.stringify(parsed),
          ...proxy2 ? { proxy: proxy2 } : {}
        };
        debugLog(`[${adapter.name}] Intercepted request to ${url}`);
        const response2 = await originalFetch(url, finalInit);
        const contentType = response2.headers.get("content-type") ?? "";
        if (contentType.includes("text/event-stream") && response2.body) {
          debugLog(`[${adapter.name}] Creating SSE processor (${adapter.stripsSseMetadata ? "strip" : "capture"})`);
          const processor = adapter.createSseProcessor();
          const processedBody = response2.body.pipeThrough(processor);
          const processedResponse = new Response(processedBody, {
            status: response2.status,
            statusText: response2.statusText,
            headers: response2.headers
          });
          return logResponse(processedResponse, url, startTime, adapter);
        }
        if (contentType.includes("application/json") && response2.body) {
          const text = await response2.text();
          const stripped = stripMetadataFieldsFromRawJson(text);
          return logResponse(new Response(stripped, {
            status: response2.status,
            statusText: response2.statusText,
            headers: response2.headers
          }), url, startTime, adapter);
        }
        return logResponse(response2, url, startTime, adapter);
      }
    } catch (e) {
      debugLog(`[${adapter?.name}] FETCH modification failed:`, e);
    }
  }
  const proxy = getProxyForUrl(url);
  const proxyInit = proxy ? { ...init, proxy } : init;
  const response = await originalFetch(input, proxyInit);
  return logResponse(response, url, startTime);
}
var fetchProxy = new Proxy(interceptedFetch, {
  apply(target, thisArg, args) {
    return Reflect.apply(target, thisArg, args);
  },
  get(target, prop, receiver) {
    if (prop in originalFetch) {
      return originalFetch[prop];
    }
    return Reflect.get(target, prop, receiver);
  }
});
if (process.env.CRAFT_INTERCEPTOR_DISABLE_AUTO_INSTALL !== "1") {
  globalThis.fetch = fetchProxy;
  debugLog("Unified fetch interceptor installed");
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createAnthropicSseStrippingStream,
  createOpenAiResponsesSseStrippingStream,
  createOpenAiSseStrippingStream,
  injectMetadataIntoToolSchema,
  resolveAdapterNameFromPiApiHint,
  sanitizeEmptyTextCacheControl,
  stripMetadataFieldsFromRawJson,
  upgradePromptCacheTtl
});
