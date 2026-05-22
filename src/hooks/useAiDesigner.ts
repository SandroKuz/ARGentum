import { useState } from "react";
import { apiFetch } from "../lib/api";
import { metrica } from "../lib/metrica";
import { toast } from "./useToast";

type AiState = "idle" | "thinking" | "done";

export interface AiRecommendation {
  style: string;
  colors: string[];
  tip?: string;
  emoji: string;
}

export function useAiDesigner() {
  const [aiState, setAiState] = useState<AiState>("idle");
  const [aiRec, setAiRec] = useState<AiRecommendation | null>(null);

  const handleAiDesigner = async (
    productName?: string,
    category?: string,
    currentColor?: string,
  ) => {
    setAiState("thinking");
    metrica.aiDesigner();
    try {
      const rec = await apiFetch<AiRecommendation>("/api/ai/design", {
        method: "POST",
        body: JSON.stringify({ product_name: productName, category, current_color: currentColor }),
      });
      setAiRec(rec);
      setAiState("done");
    } catch {
      setAiState("idle");
      toast.info("AI-дизайнер пока недоступен — попробуйте позже");
    }
  };

  return { aiState, setAiState, aiRec, handleAiDesigner };
}
