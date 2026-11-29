import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';
import type { Transport } from '../../src/lib/ai/gateway';

/** A fake Gemini for tests: no network, no cost. */
export function reply(
  body: unknown,
  usage: { input?: number; output?: number; thinking?: number } = {}
): GenerateContentResponse {
  return {
    text: typeof body === 'string' ? body : JSON.stringify(body),
    candidates: [{ finishReason: 'STOP' }],
    usageMetadata: {
      promptTokenCount: usage.input ?? 100,
      candidatesTokenCount: usage.output ?? 20,
      thoughtsTokenCount: usage.thinking ?? 0,
    },
  } as unknown as GenerateContentResponse;
}

export function fakeGemini(
  answer: (params: GenerateContentParameters, call: number) => GenerateContentResponse | Promise<GenerateContentResponse>
) {
  const calls: GenerateContentParameters[] = [];
  const transport: Transport = async (params) => {
    calls.push(params);
    return answer(params, calls.length);
  };
  return { calls, transport };
}
