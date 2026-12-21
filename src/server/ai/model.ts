import { createOpenAI } from "@ai-sdk/openai";
import { APICallError, generateText, Output } from "ai";
import { NonRetriableError } from "inngest";
import type { z } from "zod";
import { env } from "@/lib/env";

const openai = createOpenAI({ apiKey: env.OPENAI_API_KEY });

const REQUEST_TIMEOUT_MS = 280_000;

export async function generateObject<T>(opts: {
  instructions: string;
  prompt: string;
  schema: z.ZodType<T>;
}): Promise<T> {
  try {
    const { output } = await generateText({
      model: openai(env.OPENAI_MODEL),
      instructions: opts.instructions,
      prompt: opts.prompt,
      output: Output.object({ schema: opts.schema }),
      abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      providerOptions: { openai: { store: false } },
    });
    return output as T;
  } catch (error) {
    if (APICallError.isInstance(error)) {
      if (error.statusCode === 401) {
        throw new NonRetriableError("OpenAI rejected the API key.");
      }
      if (error.statusCode && [400, 403, 404].includes(error.statusCode)) {
        throw new NonRetriableError(
          `OpenAI rejected the request for ${env.OPENAI_MODEL}: ${error.message}`,
        );
      }
    }
    throw error;
  }
}
