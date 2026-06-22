import { useState } from "react";
import { apiFetch, recolorProduct } from "../lib/api";
import { metrica } from "../lib/metrica";
import { toast } from "./useToast";

type AiState = "idle" | "thinking" | "done";

export interface AiRecommendation {
  style: string;
  colors: string[];
  tip?: string;
  emoji: string;
  /** Nano Banana — фотореалистичная картинка товара в первом рекомендованном
   *  цвете. Заполняется автоматически если productId передан. */
  recolor_image_url?: string;
}

export function useAiDesigner() {
  const [aiState, setAiState] = useState<AiState>("idle");
  const [aiRec, setAiRec] = useState<AiRecommendation | null>(null);

  /**
   * @param productId — если передан, после style+colors сразу запускаем
   *   Nano Banana с первым рекомендованным цветом. Картинка приходит в
   *   aiRec.recolor_image_url, UI должен её показать поверх старого фото.
   */
  const handleAiDesigner = async (
    productName?: string,
    category?: string,
    currentColor?: string,
    productId?: number,
  ) => {
    setAiState("thinking");
    metrica.aiDesigner();
    try {
      const rec = await apiFetch<AiRecommendation>("/api/ai/design", {
        method: "POST",
        body: JSON.stringify({ product_name: productName, category, current_color: currentColor }),
      });
      // Сразу показываем текст-совет (быстро), потом дорисовываем картинку.
      setAiRec(rec);
      setAiState("done");

      // Nano Banana — фоновая генерация картинки в первом рекомендованном
      // цвете. Не блокирует показ совета. Если за 25с не вернулось — снимаем
      // pending-индикатор (вместо бесконечного «Подбираю фото…»).
      if (productId && rec.colors?.[0]) {
        try {
          const recolor = recolorProduct(productId, rec.colors[0]);
          const timeout = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("timeout")), 25_000),
          );
          const r = await Promise.race([recolor, timeout]);
          setAiRec(prev => prev ? { ...prev, recolor_image_url: r.image_url } : prev);
        } catch {
          // Картинка не пришла — помечаем pending как «отказ», чтобы UI скрыл индикатор.
          setAiRec(prev => prev ? { ...prev, recolor_image_url: "" } : prev);
        }
      } else {
        // Нет productId — pending-индикатор не нужен.
        setAiRec(prev => prev ? { ...prev, recolor_image_url: "" } : prev);
      }
    } catch {
      setAiState("idle");
      toast.info("AI-дизайнер пока недоступен — попробуйте позже");
    }
  };

  return { aiState, setAiState, aiRec, handleAiDesigner };
}
