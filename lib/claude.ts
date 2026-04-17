import Anthropic from "@anthropic-ai/sdk";

let _client: Anthropic | null = null;

function getClient(apiKey: string): Anthropic {
  if (!_client) _client = new Anthropic({ apiKey });
  return _client;
}

/** Ask claude-opus-4-7 with adaptive thinking. Returns the text response. */
export async function askClaude(apiKey: string, prompt: string, maxTokens = 1024): Promise<string> {
  const client = getClient(apiKey);
  const stream = await client.messages.stream({
    model: "claude-opus-4-7",
    max_tokens: maxTokens,
    thinking: { type: "adaptive" },
    messages: [{ role: "user", content: prompt }],
  });
  const msg = await stream.finalMessage();
  const textBlock = msg.content.find(b => b.type === "text");
  return textBlock ? textBlock.text : "";
}
