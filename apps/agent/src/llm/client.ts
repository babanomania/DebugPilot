import OpenAI from "openai";
import type { ZodType, z } from "zod";
import { env } from "../env.js";

export const openai = new OpenAI({ apiKey: env.openaiApiKey });

export interface StructuredCallOptions<T extends ZodType> {
  system: string;
  user: string;
  schema: T;
  /** Defaults to env.model; every LLM node passes this through, never hardcodes an id. */
  model?: string;
}

/**
 * Every LLM node in the pipeline goes through this: structured JSON output,
 * validated against a zod schema, temperature <= 0.3, one retry with the
 * validation error fed back on failure (CLAUDE.md §7). Callers decide the
 * fallback if the retry also fails.
 */
export async function callStructured<T extends ZodType>(
  options: StructuredCallOptions<T>
): Promise<z.infer<T>> {
  const { system, user, schema, model = env.model } = options;

  const attempt = async (extraUser?: string): Promise<z.infer<T>> => {
    const response = await openai.chat.completions.create({
      model,
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: extraUser ? `${user}\n\n${extraUser}` : user }
      ]
    });

    const content = response.choices[0]?.message.content;
    if (!content) {
      throw new Error("LLM returned empty content");
    }

    const parsed: unknown = JSON.parse(content);
    return schema.parse(parsed);
  };

  try {
    return await attempt();
  } catch (firstError) {
    const errorText =
      firstError instanceof Error ? firstError.message : String(firstError);
    return attempt(
      `Your previous response was invalid: ${errorText}\nReturn ONLY valid JSON matching the required schema, with no additional commentary.`
    );
  }
}
