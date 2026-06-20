import { env } from "../config/env";
import { AppError } from "../middlewares/error.middleware";
import { AiAnalysisPayload } from "../types";
import { z } from "zod";

const aiAnalysisSchema = z.object({
  compatibilityScore: z.number().min(0).max(100),
  strengths: z.array(z.string().min(1)),
  missingSkills: z.array(
    z.object({
      skill: z.string().min(1),
      importance: z.enum(["alta", "media", "baja"]),
      reason: z.string().min(1)
    })
  ),
  learningPath: z.array(
    z.object({
      step: z.number().int().positive(),
      title: z.string().min(1),
      description: z.string().min(1),
      estimatedTime: z.string().min(1),
      resources: z.array(z.string().min(1))
    })
  ),
  studentRecommendation: z.string().min(1),
  companySummary: z.string().min(1)
});

const promptTemplate = `Analiza el CV del estudiante y la oferta laboral. Devuelve unicamente JSON valido con esta estructura:
{
  "compatibilityScore": 0,
  "strengths": ["habilidad o experiencia que si cumple"],
  "missingSkills": [
    {
      "skill": "habilidad faltante",
      "importance": "alta | media | baja",
      "reason": "por que es importante para el puesto"
    }
  ],
  "learningPath": [
    {
      "step": 1,
      "title": "nombre del paso",
      "description": "que debe aprender o practicar",
      "estimatedTime": "tiempo estimado",
      "resources": ["tipo de recurso sugerido"]
    }
  ],
  "studentRecommendation": "mensaje positivo y constructivo para el estudiante",
  "companySummary": "resumen privado para la empresa sobre el candidato"
}

Regla importante:
No presentar las habilidades faltantes como rechazo. Deben mostrarse como una ruta de mejora para que el estudiante pueda prepararse y postular nuevamente si la oferta sigue disponible o se vuelve a publicar.`;

function extractJson(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    return trimmed;
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new AppError("LLM response did not contain valid JSON", 502);
  }

  return trimmed.slice(firstBrace, lastBrace + 1);
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

class LlmService {
  async analyze(params: {
    cvText: string;
    offerText: string;
  }): Promise<{ parsed: AiAnalysisPayload; rawResponse: string }> {
    if (!env.GROQ_API_KEY) {
      throw new AppError("GROQ_API_KEY is missing", 500);
    }

    let attempt = 0;
    let backoff = env.GROQ_INITIAL_BACKOFF_MS;
    let lastError: unknown;

    while (attempt < env.GROQ_MAX_RETRIES) {
      try {
        const response = await fetch(env.GROQ_API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${env.GROQ_API_KEY}`
          },
          body: JSON.stringify({
            model: env.GROQ_MODEL,
            temperature: 0.2,
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content: promptTemplate
              },
              {
                role: "user",
                content: `CV del estudiante:\n${params.cvText}\n\nOferta laboral:\n${params.offerText}`
              }
            ]
          })
        });

        if (!response.ok) {
          const errorBody = await response.text();
          if (response.status === 429) {
            backoff = Math.max(backoff, 5000);
          }
          throw new Error(`Groq error ${response.status}: ${errorBody}`);
        }

        const data = await response.json() as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const rawResponse = data.choices?.[0]?.message?.content ?? "";
        const parsed = aiAnalysisSchema.parse(JSON.parse(extractJson(rawResponse))) as AiAnalysisPayload;

        return { parsed, rawResponse };
      } catch (error) {
        lastError = error;
        attempt += 1;

        if (attempt >= env.GROQ_MAX_RETRIES) {
          break;
        }

        await sleep(backoff);
        backoff *= 2;
      }
    }

    throw new AppError(
      `Groq processing failed after ${env.GROQ_MAX_RETRIES} attempts: ${String(lastError)}`,
      502
    );
  }
}

export const llmService = new LlmService();
