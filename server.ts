import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === "MY_GEMINI_API_KEY" || key === "YOUR_API_KEY") {
    return null;
  }
  return key;
}

function createAiClient(): GoogleGenAI | null {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/ai/status", (_req, res) => {
    const available = Boolean(getApiKey());
    res.json({ available });
  });

  app.post("/api/ai/make-game", async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "AI is off because no Gemini API key is configured on the server.",
      });
    }
    const idea = String(req.body?.idea ?? "").trim();
    const dimension = req.body?.dimension === "3d" ? "3d" : "2d";
    if (!idea) {
      return res.status(400).json({ error: "Please describe your game idea first." });
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Create a beginner-friendly ${dimension.toUpperCase()} game design in JSON for this idea: "${idea}".
For 2D, world coordinates are x in [40..760], y in [40..460], ground floor around y=420, player starts around x=100, y=360.
For 3D, world coordinates are x in [-16..16], y >= 0 (y is vertical height, 0 is floor), z in [-16..16], player starts at x=0, y=0, z=8.
Include 1 player, 2-4 platforms/obstacles, 3-5 coins, 1-2 enemies, and 1 goal, plus 3-5 simple When/Then rules and 1-2 short story dialogues.`,
        config: {
          systemInstruction:
            "You are SparkForge Game Designer. Output clean JSON strictly matching the schema so beginners can play immediately.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              mode2d: { type: Type.STRING },
              backgroundColor: { type: Type.STRING },
              skyColor: { type: Type.STRING },
              objects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    kind: { type: Type.STRING },
                    shape: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    z: { type: Type.NUMBER },
                    width: { type: Type.NUMBER },
                    height: { type: Type.NUMBER },
                    depth: { type: Type.NUMBER },
                    color: { type: Type.STRING },
                    behavior: { type: Type.STRING },
                  },
                  required: ["name", "kind", "shape", "x", "y", "z", "width", "height", "depth", "color", "behavior"],
                },
              },
              dialogues: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING },
                    text: { type: Type.STRING },
                    trigger: { type: Type.STRING },
                  },
                  required: ["speaker", "text", "trigger"],
                },
              },
            },
            required: ["title", "mode2d", "backgroundColor", "skyColor", "objects", "dialogues"],
          },
        },
      });
      const parsed = JSON.parse(response.text ?? "{}");
      return res.json(parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to generate game";
      return res.status(500).json({ error: msg });
    }
  });

  app.post("/api/ai/level", async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "AI is off because no Gemini API key is configured on the server.",
      });
    }
    const prompt = String(req.body?.prompt ?? "").trim();
    const dimension = req.body?.dimension === "3d" ? "3d" : "2d";
    if (!prompt) {
      return res.status(400).json({ error: "Please describe the level you want to make." });
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Generate a ${dimension.toUpperCase()} game level layout for: "${prompt}".
For 2D: x in [40..760], y in [60..440]. For 3D: x in [-16..16], y >= 0, z in [-16..16].
Return a scene name and 6-12 objects (player, platforms, obstacles, coins, enemies, goal).`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sceneName: { type: Type.STRING },
              objects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    kind: { type: Type.STRING },
                    shape: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    z: { type: Type.NUMBER },
                    width: { type: Type.NUMBER },
                    height: { type: Type.NUMBER },
                    depth: { type: Type.NUMBER },
                    color: { type: Type.STRING },
                    behavior: { type: Type.STRING },
                  },
                  required: ["name", "kind", "shape", "x", "y", "z", "width", "height", "depth", "color", "behavior"],
                },
              },
            },
            required: ["sceneName", "objects"],
          },
        },
      });
      return res.json(JSON.parse(response.text ?? "{}"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to generate level";
      return res.status(500).json({ error: msg });
    }
  });

  app.post("/api/ai/story", async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "AI is off because no Gemini API key is configured on the server.",
      });
    }
    const theme = String(req.body?.theme ?? "").trim();
    if (!theme) {
      return res.status(400).json({ error: "Please describe your story theme." });
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Write a friendly short game story, quest description, and 3 dialogue lines for: "${theme}".`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              description: { type: Type.STRING },
              questText: { type: Type.STRING },
              dialogues: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING },
                    text: { type: Type.STRING },
                    trigger: { type: Type.STRING },
                  },
                  required: ["speaker", "text", "trigger"],
                },
              },
            },
            required: ["description", "questText", "dialogues"],
          },
        },
      });
      return res.json(JSON.parse(response.text ?? "{}"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to write story";
      return res.status(500).json({ error: msg });
    }
  });

  app.post("/api/ai/chat", async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "AI is off because no Gemini API key is configured on the server.",
      });
    }
    const question = String(req.body?.question ?? "").trim();
    const projectSummary = String(req.body?.projectSummary ?? "");
    if (!question) {
      return res.status(400).json({ error: "Please enter a question." });
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `User question: "${question}"\nCurrent project summary: ${projectSummary}`,
        config: {
          systemInstruction:
            "You are the SparkForge AI Helper. Explain everything in plain, beginner-friendly language without programming jargon. Give concrete step-by-step instructions using SparkForge's Objects, Behaviors, and When/Then blocks. Keep answers concise (under 140 words).",
        },
      });
      return res.json({ reply: response.text ?? "Try adding a Player and a Goal, then press Play!" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "AI Helper error";
      return res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV === "production") {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SparkForge running at http://localhost:${PORT}`);
  });
}

startServer();
