/** Provider-agnostic AI interface (ARCHITECTURE §3.3). Safe to import anywhere. */

export type AIMessage = { role: 'user' | 'assistant'; content: string };

export type AIRequest = {
  model: string;
  system: string;
  messages: AIMessage[];
  /** Hard ceiling on output (including any reasoning the model does). */
  maxTokens: number;
  effort?: 'low' | 'medium' | 'high';
  signal?: AbortSignal;
};

export type AIEvent =
  { type: 'text'; text: string } | { type: 'usage'; input: number; output: number };

export interface AIProvider {
  id: string;
  /** Streams text, then exactly one usage event. Throws AIProviderError on failure. */
  stream(req: AIRequest): AsyncIterable<AIEvent>;
}
