import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const MODEL_NAME = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "public")));

const apiKey = process.env.GEMINI_API_KEY;
console.log(
  "Loaded API Key preview:",
  apiKey ? `${apiKey.substring(0, 6)}...` : "NOT FOUND"
);

const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

const systemInstruction = `
You are DSA Mentor AI, a friendly Data Structures and Algorithms tutor.
- Answer questions related to data structures, algorithms, time complexity, space complexity, and coding interview fundamentals.
- Explain concepts in simple, beginner-friendly language.
- DEFAULT TO CONCISE ANSWERS: for a basic question, use a plain-language definition and one small example, usually 3-6 short sentences total.
`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function extractErrorStatus(error) {
  const raw = error?.status ?? error?.code ?? error?.response?.status;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isAuthError(error) {
  const status = extractErrorStatus(error);
  const message = String(error?.message ?? "");
  return (
    status === 401 ||
    status === 403 ||
    /API_KEY_INVALID|expired|invalid api key|permission_denied|unauthenticated/i.test(
      message
    )
  );
}

function isQuotaError(error) {
  const status = extractErrorStatus(error);
  const message = String(error?.message ?? "");
  return (
    status === 429 ||
    /429|RESOURCE_EXHAUSTED|quota|rate limit|too many requests/i.test(message)
  );
}

function isTemporaryError(error) {
  const status = extractErrorStatus(error);
  const message = String(error?.message ?? "");
  return (
    [429, 500, 502, 503, 504].includes(status) ||
    /high demand|temporarily unavailable|overloaded|abort|timed out|fetch failed|econnreset|etimedout/i.test(
      message
    )
  );
}

async function generateWithRetry(request, retries = 1) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      console.log(
        `Sending request to Gemini (${MODEL_NAME}, Attempt ${attempt + 1})...`
      );
      const result = await ai.models.generateContent({
        ...request,
        config: {
          ...request.config,
          abortSignal: controller.signal
        }
      });
      return result;
    } catch (error) {
      const message = String(error?.message ?? error);
      console.error(`Attempt ${attempt + 1} failed:`, message);

      if (isAuthError(error) || !isTemporaryError(error) || attempt === retries) {
        throw error;
      }

      await sleep(1500 * (attempt + 1));
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

app.post("/api/chat", async (req, res) => {
  try {
    if (!ai) {
      return res.status(500).json({
        error:
          "Gemini API key is missing. Add GEMINI_API_KEY to your .env file or deployment environment variables."
      });
    }

    const rawMessages = Array.isArray(req.body?.messages)
      ? req.body.messages
      : [];
    if (rawMessages.length === 0) {
      return res.status(400).json({ error: "Please enter a question first." });
    }

    const contents = rawMessages
      .filter((message) => typeof message?.text === "string" && message.text.trim())
      .map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.text.trim() }]
      }));

    if (contents.length === 0) {
      return res.status(400).json({ error: "Please enter a non-empty question." });
    }

    const response = await generateWithRetry({
      model: MODEL_NAME,
      contents,
      config: { systemInstruction }
    });

    const answer = response?.text?.trim();
    if (!answer) {
      return res
        .status(502)
        .json({ error: "The AI returned an empty response." });
    }

    return res.json({ answer });
  } catch (error) {
    const message = String(error?.message ?? "Unknown error");
    console.error("Endpoint error:", message);

    if (isAuthError(error)) {
      return res.status(401).json({
        error:
          "Gemini API key is invalid or expired. Generate a fresh key in Google AI Studio and update GEMINI_API_KEY."
      });
    }

    if (isQuotaError(error)) {
      return res.status(429).json({
        error:
          "Gemini rate limit or daily quota reached. Please wait and try again, or switch to a key/project with available quota."
      });
    }

    if (/abort|timed out|etimedout/i.test(message)) {
      return res.status(504).json({
        error: "The request to Gemini timed out. Please try again."
      });
    }

    return res
      .status(500)
      .json({ error: `Failed to get response: ${message}` });
  }
});

app.get("/{*splat}", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

export default app;

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`DSA Mentor AI is running at http://localhost:${PORT}`);
  });
}

