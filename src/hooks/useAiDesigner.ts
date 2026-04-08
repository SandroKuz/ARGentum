import { useState } from "react";

type AiState = "idle" | "thinking" | "done";

export const AI_RECOMMENDATIONS = [
  { style: "Скандинавский", colors: ["Белый ясень", "Дуб молочный"], emoji: "🪵" },
  { style: "Классический",  colors: ["Венге", "Тёмный дуб"],         emoji: "🏛" },
  { style: "Современный",   colors: ["Серый антрацит", "Графит"],     emoji: "◼" },
] as const;

export type AiRecommendation = typeof AI_RECOMMENDATIONS[number];

export function useAiDesigner() {
  const [aiState, setAiState] = useState<AiState>("idle");
  const [aiRec, setAiRec] = useState<AiRecommendation | null>(null);

  const handleAiDesigner = async () => {
    setAiState("thinking");
    await new Promise(r => setTimeout(r, 2800));
    const rec = AI_RECOMMENDATIONS[Math.floor(Math.random() * AI_RECOMMENDATIONS.length)];
    setAiRec(rec);
    setAiState("done");
  };

  return { aiState, setAiState, aiRec, handleAiDesigner };
}
