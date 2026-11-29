/**
 * PROJECT NZ — AI GATEWAY
 * Build: 0.4.0
 * Runtime: Cloudflare Workers
 *
 * Frontend:
 * https://arafatahb.github.io/Project.NZ/
 *
 * AI Provider: Cloudflare Workers AI
 * Model: @cf/zai-org/glm-4.7-flash
 */

const CONFIG = {
  PROJECT: "PROJECT NZ",
  VERSION: "0.4.0",

  ALLOWED_ORIGINS: [
    "https://arafatahb.github.io"
  ],

  MODEL: "@cf/zai-org/glm-4.7-flash",

  MAX_MESSAGES: 30,
  MAX_MESSAGE_LENGTH: 12000,
  MAX_REQUEST_SIZE: 100000
};

// Standard JSON response with CORS headers.
function json(data, status = 200, origin = null) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  };

  if (origin && CONFIG.ALLOWED_ORIGINS.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
    headers["Vary"] = "Origin";
  }

  return new Response(JSON.stringify(data), {
    status,
    headers
  });
}

// Extract generated text from common Workers AI response shapes.
function extractText(result) {
  if (typeof result === "string") {
    return result.trim();
  }

  if (typeof result?.response === "string") {
    return result.response.trim();
  }

  if (typeof result?.output === "string") {
    return result.output.trim();
  }

  if (typeof result?.text === "string") {
    return result.text.trim();
  }

  const content = result?.choices?.[0]?.message?.content;

  if (typeof content === "string") {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .map(item => typeof item === "string" ? item : item?.text || "")
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  return "";
}

// Validate incoming chat messages.
function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return {
      error: "Please provide at least one chat message."
    };
  }

  if (messages.length > CONFIG.MAX_MESSAGES) {
    return {
      error: `Maximum ${CONFIG.MAX_MESSAGES} messages are allowed.`
    };
  }

  const validRoles = ["system", "user", "assistant"];

  const cleaned = [];

  for (const item of messages) {
    if (!item || typeof item !== "object") {
      return { error: "Invalid message format." };
    }

    if (!validRoles.includes(item.role)) {
      return { error: "Invalid message role." };
    }

    if (typeof item.content !== "string") {
      return { error: "Message content must be text." };
    }

    const content = item.content.trim();

    if (!content) {
      continue;
    }

    if (content.length > CONFIG.MAX_MESSAGE_LENGTH) {
      return {
        error: "A message is too long."
      };
    }

    cleaned.push({
      role: item.role,
      content
    });
  }

  if (!cleaned.some(item => item.role === "user")) {
    return {
      error: "At least one user message is required."
    };
  }

  return { messages: cleaned };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");

    try {
      // 1. Check website origin.
      if (
        origin &&
        !CONFIG.ALLOWED_ORIGINS.includes(origin)
      ) {
        return json({
          success: false,
          error: "Website origin is not authorized."
        }, 403);
      }

      // 2. Handle CORS preflight before other request handling.
      if (request.method === "OPTIONS") {
        if (!origin) {
          return new Response(null, { status: 204 });
        }

        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Max-Age": "86400",
            "Vary": "Origin"
          }
        });
      }

      // 3. Health check.
      if (request.method === "GET") {
        return json({
          success: true,
          project: CONFIG.PROJECT,
          version: CONFIG.VERSION,
          status: "online",
          model: CONFIG.MODEL,
          aiBinding: Boolean(env.AI)
        }, 200, origin);
      }

      // 4. Only POST is accepted for chat.
      if (request.method !== "POST") {
        return json({
          success: false,
          error: "Method not allowed."
        }, 405, origin);
      }

      // 5. Confirm AI binding exists.
      if (!env.AI || typeof env.AI.run !== "function") {
        console.error("Workers AI binding is missing.");

        return json({
          success: false,
          error: "Workers AI binding is not configured."
        }, 500, origin);
      }

      // 6. Check request size.
      const contentLength = Number(
        request.headers.get("Content-Length") || 0
      );

      if (contentLength > CONFIG.MAX_REQUEST_SIZE) {
        return json({
          success: false,
          error: "Request is too large."
        }, 413, origin);
      }

      // 7. Parse JSON.
      let body;

      try {
        body = await request.json();
      } catch {
        return json({
          success: false,
          error: "Invalid JSON request."
        }, 400, origin);
      }

      // 8. Accept either messages[] or a single message/prompt.
      let incomingMessages = body.messages;

      if (!incomingMessages) {
        const singleMessage =
          body.message ?? body.prompt;

        if (typeof singleMessage === "string") {
          incomingMessages = [
            {
              role: "user",
              content: singleMessage
            }
          ];
        }
      }

      const validation = validateMessages(incomingMessages);

      if (validation.error) {
        return json({
          success: false,
          error: validation.error
        }, 400, origin);
      }

      // 9. Run GLM 4.7 Flash with streaming enabled.
const stream = await env.AI.run(
  CONFIG.MODEL,
  {
    messages: validation.messages,
    stream: true
  }
);

// 10. Collect all streamed text into one answer.
let answer = "";
let buffer = "";
const decoder = new TextDecoder();

for await (const chunk of stream) {
  buffer += decoder.decode(chunk, { stream: true });

  const lines = buffer.split(/\r?\n/);
  buffer = lines.pop() || "";

  for (const line of lines) {
    if (!line.startsWith("data:")) continue;

    const data = line.slice(5).trim();

    if (!data || data === "[DONE]") continue;

    try {
      const parsed = JSON.parse(data);
      answer += parsed.response || "";
    } catch {
      // Ignore incomplete or invalid SSE data.
    }
  }
}

// Process any remaining buffered data.
buffer += decoder.decode();

if (buffer.startsWith("data:")) {
  const data = buffer.slice(5).trim();

  if (data && data !== "[DONE]") {
    try {
      const parsed = JSON.parse(data);
      answer += parsed.response || "";
    } catch {
      // Ignore invalid final data.
    }
  }
}

// 11. Check whether the AI returned an answer.
if (!answer.trim()) {
  console.error("AI returned an empty or unrecognized response.");

  return json({
    success: false,
    error: "The AI returned an empty response."
  }, 502, origin);
}

// 12. Return the complete answer as JSON.
return json({
  success: true,
  response: answer,
  reply: answer,
  text: answer,
  project: "PROJECT NZ",
  model: CONFIG.MODEL
}, 200, origin);

      // 11. Return compatible response fields.
      return json({
        success: true,
        response: answer,
        reply: answer,
        text: answer,
        project: CONFIG.PROJECT,
        model: CONFIG.MODEL
      }, 200, origin);

    } catch (error) {
      console.error("PROJECT NZ Worker error:", error);

      return json({
        success: false,
        error: "The AI service could not process your request.",
        details: error instanceof Error
          ? error.message
          : "Unknown server error."
      }, 500, origin);
    }
  }
};
        
