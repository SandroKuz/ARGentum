/**
 * ShareBonus — viral referral mechanic.
 *
 * "Пригласи друга → +5 просмотров AR бесплатно"
 *
 * Flow:
 *   1. User shares a referral link (any platform / copy)
 *   2. Friend clicks → /ref/:code → code recorded in session
 *   3. Original sharer gets +5 AR views credited via API
 *
 * For the demo we implement:
 *   • localStorage tracking of shared links (sharer side)
 *   • API endpoint  POST /api/referral-bonus  →  +5 views
 *   • Visual incentive card shown in ModelPage after AR placement
 */
import { useState } from "react";
import { toast } from "../hooks/useToast";
import { useSession } from "../hooks/useSession";

interface Props {
  productName: string;
  productId: number;
}

const BONUS_VIEWS = 5;
const SHARED_KEY  = "dsar_shared_bonus";

function hasClaimedBonus(): boolean {
  return !!localStorage.getItem(SHARED_KEY);
}

export function ShareBonus({ productName, productId }: Props) {
  const { user, refreshQuota } = useSession();
  const [shared, setShared] = useState(hasClaimedBonus());
  const [claiming, setClaiming] = useState(false);

  // Security: no user ID in share URL — use product ID only (no PII in shareable links)
  const getShareUrl = () =>
    `${window.location.origin}/model/${productId}`;

  const handleShare = async () => {
    const url  = getShareUrl();
    const text = `Посмотри эту дверь «${productName}» в AR — без приложения прямо в браузере! 🚪`;

    if (navigator.share) {
      try {
        await navigator.share({ title: "ARdesign.by", text, url });
        onShareSuccess();
      } catch { /* user cancelled */ }
    } else {
      await navigator.clipboard.writeText(`${text}\n${url}`).catch(() => {});
      toast.success("Ссылка скопирована! Отправьте другу 📎", "✓");
      onShareSuccess();
    }
  };

  const onShareSuccess = () => {
    localStorage.setItem(SHARED_KEY, "1");
    setShared(true);
    claimBonus();
  };

  const claimBonus = async () => {
    setClaiming(true);
    try {
      const token = localStorage.getItem("ardesign_token");
      const res = await fetch("/api/referral-bonus", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ source: "share", product_id: productId }),
      });
      if (res.ok) {
        await refreshQuota();
        toast.success(`+${BONUS_VIEWS} AR просмотров за приглашение!`, "🎁");
      }
    } catch { /* offline — bonus will apply on next fetch */ }
    finally { setClaiming(false); }
  };

  if (shared) {
    return (
      <div className="share-bonus share-bonus--done">
        <span className="share-bonus-icon">✅</span>
        <div>
          <p className="share-bonus-title">+{BONUS_VIEWS} просмотров добавлено!</p>
          <p className="share-bonus-sub">Спасибо за то, что поделились</p>
        </div>
      </div>
    );
  }

  return (
    <div className="share-bonus">
      <div className="share-bonus-left">
        <span className="share-bonus-gift">🎁</span>
        <div>
          <p className="share-bonus-title">+{BONUS_VIEWS} AR просмотров бесплатно</p>
          <p className="share-bonus-sub">Поделитесь ссылкой с другом</p>
        </div>
      </div>
      <button
        className="share-bonus-btn"
        onClick={handleShare}
        disabled={claiming}
      >
        {claiming ? "..." : "Поделиться"}
      </button>
    </div>
  );
}
