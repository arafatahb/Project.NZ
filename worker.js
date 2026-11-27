/*
 * PROJECT NZ — Cloudflare Worker AI gateway
 * Cloudflare Dashboard > Workers & Pages > Create Worker
 * Add a Workers AI binding named AI, then paste this file into the Worker editor.
 *
 * Set variable ALLOWED_ORIGIN to the exact site origin, e.g.
 * https://YOUR-USERNAME.github.io
 * Do not include /project-nz/ in the origin.
 */
const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 500;
const MAX_BODY_CHARS = 12000;

// Lightweight per-isolate throttling. It is best-effort, not a global security boundary.
const recentRequests = new Map();

function extractAIText(data) {
  // OpenAI Responses API
  if (typeof data.output_text === "string" &&
      data.output_text.trim()) {
    return data.output_text.trim();
  }

  // Responses API fallback
  if (Array.isArray(data.output)) {
    const texts = data.output
      .filter(item => item.type === "message")
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text);

    if (texts.length) return texts.join("\n");
  }

  // Chat Completions API
  const content = data.choices?.[0]?.message?.content;

  if (typeof content === "string" && content.trim()) {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .filter(item => item.type === "text")
      .map(item => item.text)
      .join("\n");
  }

  console.error("Unexpected AI response:", data);
  throw new Error("AI returned no readable text.");
}
function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": origin || "null",
      "Vary": "Origin"
    }
  });
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

export default {
  async fetch(request, env) {
    const allowedOrigin = (env.ALLOWED_ORIGIN || "").trim();
    const requestOrigin = request.headers.get("Origin") || "";

    if (!allowedOrigin) {
      return json({ error: "Worker setup incomplete: ALLOWED_ORIGIN is not configured." }, 503, requestOrigin);
    }
    if (requestOrigin !== allowedOrigin) {
      return json({ error: "This website origin is not allowed." }, 403, allowedOrigin);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(allowedOrigin) });
    }
    if (request.method !== "POST") {
      return json({ error: "Use POST for chat requests." }, 405, allowedOrigin);
    }
    if (!env.AI || typeof env.AI.run !== "function") {
      return json({ error: "Workers AI binding named AI is missing." }, 503, allowedOrigin);
    }

    // Best-effort per-IP throttle: 12 requests per minute per active Worker isolate.
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const now = Date.now();
    const recent = (recentRequests.get(ip) || []).filter((stamp) => now - stamp < 60_000);
    if (recent.length >= 12) {
      return json({ error: "Temporary request limit reached. Please wait one minute." }, 429, allowedOrigin);
    }
    recent.push(now);
    recentRequests.set(ip, recent);
    if (recentRequests.size > 5000) recentRequests.clear();

    const contentLength = Number(request.headers.get("Content-Length") || "0");
    if (contentLength > MAX_BODY_CHARS) {
      return json({ error: "Message payload is too large." }, 413, allowedOrigin);
    }

    let body;
    try {
      const raw = await request.text();
      if (raw.length > MAX_BODY_CHARS) return json({ error: "Message payload is too large." }, 413, allowedOrigin);
      body = JSON.parse(raw);
    } catch {
      return json({ error: "Request body must be valid JSON." }, 400, allowedOrigin);
    }

    if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
      return json({ error: "Send between 1 and 12 conversation messages." }, 400, allowedOrigin);
    }

    const messages = [];
    for (const item of body.messages) {
      if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") {
        return json({ error: "Each message needs a valid role and text content." }, 400, allowedOrigin);
      }
      const content = item.content.trim();
      if (!content || content.length > MAX_MESSAGE_CHARS) {
        return json({ error: "Each message must contain 1 to 500 characters." }, 400, allowedOrigin);
      }
      messages.push({ role: item.role, content });
    }

    const system = {
      role: "system",
      content: "You are NZ, a helpful, calm, professional personal AI assistant. Reply in the language the user uses. Understand English, Bangla (বাংলা), and common Banglish where possible. Be clear and age-appropriate. Do not request passwords, API keys, precise home addresses, or other sensitive personal information. If uncertain, say so. Keep answers useful and reasonably concise."
    };

    try {
      const result = await env.AI.run(MODEL, {
        messages: [system, ...messages],
        max_tokens: 500,
        temperature: 0.6
      });
      const reply = extractAIText(data);
        (typeof result?.output_text === "string" ? result.output_text : "");
      if (!reply.trim()) {
        return json({ error: "The model returned no text. Please try again." }, 502, allowedOrigin);
      }
      return json({ reply: reply.trim() }, 200, allowedOrigin);
    } catch (error) {
      console.error("Workers AI error:", error);
      return json({ error: "AI capacity or model error. Try again later; your local commands still work." }, 503, allowedOrigin);
    }
  }
};
