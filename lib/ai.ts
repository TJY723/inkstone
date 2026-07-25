import fs from "node:fs";
import path from "node:path";

export type AIConnectionConfig = {
  baseUrl: string;
  proxyUrl?: string;
  requestTimeout: number;
  maxRetries: number;
};

export type AIChatRequest = {
  model: string;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  temperature?: number;
  top_p?: number;
  presence_penalty?: number;
  frequency_penalty?: number;
  max_tokens?: number;
  stop?: string[];
  stream?: boolean;
  response_format?: { type: "json_object" };
  thinking?: { type: "enabled" | "disabled" };
  reasoning_effort?: string;
};

export type AIErrorInfo = {
  code: string;
  friendly: string;
  technical: string;
  retryable: boolean;
  suggestions: string[];
};

const envPath = path.join(process.cwd(), ".env.local");
const keyName = "DEEPSEEK_API_KEY";

function parseEnv(content: string) {
  const values = new Map<string, string>();
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index < 1) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values.set(key, value.replaceAll("\\n", "\n"));
  }
  return values;
}

function serializeEnv(values: Map<string, string>) {
  return [...values.entries()]
    .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
    .join("\n")
    .concat("\n");
}

export function getStoredApiKey() {
  if (process.env[keyName]) return process.env[keyName] || "";
  if (!fs.existsSync(envPath)) return "";
  const value = parseEnv(fs.readFileSync(envPath, "utf8")).get(keyName) || "";
  if (value) process.env[keyName] = value;
  return value;
}

export function maskApiKey(value: string) {
  if (!value) return "未设置";
  if (value.length < 8) return `${value.slice(0, 2)}-••••`;
  return `${value.slice(0, 3)}-${"•".repeat(12)}${value.slice(-4)}`;
}

export function saveApiKey(value: string) {
  const key = value.trim();
  if (!key) throw new Error("API Key 不能为空");
  if (key.length < 8) throw new Error("API Key 长度异常，请检查后重试");
  const values = fs.existsSync(envPath) ? parseEnv(fs.readFileSync(envPath, "utf8")) : new Map<string, string>();
  values.set(keyName, key);
  fs.writeFileSync(envPath, serializeEnv(values), { encoding: "utf8", mode: 0o600 });
  process.env[keyName] = key;
  return maskApiKey(key);
}

export function deleteApiKey() {
  const values = fs.existsSync(envPath) ? parseEnv(fs.readFileSync(envPath, "utf8")) : new Map<string, string>();
  values.delete(keyName);
  if (values.size > 0) fs.writeFileSync(envPath, serializeEnv(values), { encoding: "utf8", mode: 0o600 });
  else if (fs.existsSync(envPath)) fs.unlinkSync(envPath);
  delete process.env[keyName];
}

export function normalizeBaseUrl(value: string) {
  const url = new URL(value.trim());
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Base URL 仅支持 HTTP 或 HTTPS");
  if (url.username || url.password) throw new Error("Base URL 不得包含用户名或密码");
  if (url.protocol === "http:" && !["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
    throw new Error("非本机自定义接口必须使用 HTTPS");
  }
  return url.toString().replace(/\/+$/, "");
}

function safeTechnical(value: unknown, secret?: string) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return secret ? text.replaceAll(secret, "[API_KEY_REDACTED]") : text;
}

export function classifyAIError(status: number, payload: unknown, secret?: string): AIErrorInfo {
  const technical = safeTechnical(payload, secret).slice(0, 1800);
  if (status === 401 || status === 403) {
    return {
      code: `HTTP_${status}`,
      friendly: "API Key 无效、已失效，或当前账号没有访问权限。",
      technical,
      retryable: false,
      suggestions: ["更新或重新测试密钥", "确认模型访问权限", "检查 Base URL"]
    };
  }
  if (status === 402) {
    return {
      code: "HTTP_402",
      friendly: "账户余额不足或计费状态异常。",
      technical,
      retryable: false,
      suggestions: ["检查服务商余额", "切换其他连接"]
    };
  }
  if (status === 404) {
    return {
      code: "HTTP_404",
      friendly: "接口路径或模型不存在。",
      technical,
      retryable: false,
      suggestions: ["重新获取模型列表", "手动检查模型名", "检查 Base URL"]
    };
  }
  if (status === 408 || status === 504) {
    return {
      code: `HTTP_${status}`,
      friendly: "请求超时，模型未在限定时间内完成。",
      technical,
      retryable: true,
      suggestions: ["重试", "减少上下文", "降低最大输出 Token"]
    };
  }
  if (status === 429) {
    return {
      code: "HTTP_429",
      friendly: "请求过于频繁，服务端正在限流。",
      technical,
      retryable: true,
      suggestions: ["稍后重试", "切换模型", "减少并行调用"]
    };
  }
  if (status >= 500) {
    return {
      code: `HTTP_${status}`,
      friendly: "模型服务暂时不可用或资源不足。",
      technical,
      retryable: true,
      suggestions: ["重试", "切换模型", "保存当前未完成结果"]
    };
  }
  return {
    code: status ? `HTTP_${status}` : "NETWORK_ERROR",
    friendly: status ? "模型请求失败，请检查请求参数。" : "无法连接到模型服务。",
    technical,
    retryable: !status,
    suggestions: ["测试连接", "检查网络与 Base URL", "复制错误信息"]
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeout: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchModels(config: AIConnectionConfig) {
  const key = getStoredApiKey();
  if (!key) throw classifyAIError(401, "本机尚未保存 API Key");
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  try {
    const response = await fetchWithTimeout(`${baseUrl}/models`, {
      method: "GET",
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }
    }, config.requestTimeout);
    const text = await response.text();
    const payload = text ? JSON.parse(text) : {};
    if (!response.ok) throw classifyAIError(response.status, payload, key);
    if (!Array.isArray(payload.data)) throw classifyAIError(502, "模型列表响应缺少 data 数组", key);
    return payload.data.map((model: Record<string, unknown>) => ({
      id: String(model.id || ""),
      object: String(model.object || "model"),
      ownedBy: String(model.owned_by || "")
    })).filter((model: { id: string }) => model.id);
  } catch (error) {
    if (typeof error === "object" && error && "friendly" in error) throw error;
    throw classifyAIError(0, error instanceof Error ? error.message : error, key);
  }
}

export async function requestChat(config: AIConnectionConfig, body: AIChatRequest) {
  const key = getStoredApiKey();
  if (!key) throw classifyAIError(401, "本机尚未保存 API Key");
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  let lastError: AIErrorInfo | null = null;
  const attempts = Math.max(1, config.maxRetries + 1);
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetchWithTimeout(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          Accept: body.stream ? "text/event-stream" : "application/json"
        },
        body: JSON.stringify(body)
      }, config.requestTimeout);
      if (body.stream && response.ok) return { response, retryCount: attempt };
      const text = await response.text();
      let payload: unknown = {};
      try {
        payload = text ? JSON.parse(text) : {};
      } catch {
        payload = { raw: text };
      }
      if (!response.ok) {
        lastError = classifyAIError(response.status, payload, key);
        if (!lastError.retryable || attempt === attempts - 1) throw lastError;
        await new Promise((resolve) => setTimeout(resolve, Math.min(2500, 400 * 2 ** attempt)));
        continue;
      }
      return { payload: payload as Record<string, unknown>, retryCount: attempt };
    } catch (error) {
      if (typeof error === "object" && error && "friendly" in error) {
        lastError = error as AIErrorInfo;
      } else {
        lastError = classifyAIError(0, error instanceof Error ? error.message : error, key);
      }
      if (!lastError.retryable || attempt === attempts - 1) throw lastError;
      await new Promise((resolve) => setTimeout(resolve, Math.min(2500, 400 * 2 ** attempt)));
    }
  }
  throw lastError || classifyAIError(0, "未知错误", key);
}

export function estimateTokens(text: string) {
  const chinese = (text.match(/[\u3400-\u9fff]/g) || []).length;
  const other = Math.max(0, text.length - chinese);
  return Math.max(1, Math.ceil(chinese * 0.6 + other * 0.3));
}

export function estimateCost(model: string, inputTokens: number, outputTokens: number, cacheHitTokens = 0) {
  const pro = /pro/i.test(model);
  const inputRate = pro ? 3 : 1;
  const outputRate = pro ? 6 : 2;
  const cacheRate = pro ? 0.025 : 0.02;
  const missTokens = Math.max(0, inputTokens - cacheHitTokens);
  return ((missTokens * inputRate + cacheHitTokens * cacheRate + outputTokens * outputRate) / 1_000_000).toFixed(6);
}

export function safeJsonParse<T>(value: string): { ok: true; value: T } | { ok: false; error: string; raw: string } {
  const normalized = value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  if (!normalized) return { ok: false, error: "JSON 为空", raw: value };
  try {
    return { ok: true, value: JSON.parse(normalized) as T };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "JSON 格式错误", raw: value };
  }
}
