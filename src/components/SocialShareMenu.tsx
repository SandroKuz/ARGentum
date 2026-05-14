/**
 * SocialShareMenu — channel-specific share with pre-filled copy.
 *
 * Generic navigator.share works on mobile but desktop falls back to clipboard
 * with the same copy for every platform. This component opens platform-specific
 * deep links (VK / TG / WhatsApp / X / FB) with copy tuned to each platform's
 * cultural norms — short hook for TG, longer story for VK, hashtag-aware for X.
 *
 * Per-channel deep links:
 *   VK:    https://vk.com/share.php?url=...&title=...
 *   TG:    https://t.me/share/url?url=...&text=...
 *   WA:    https://wa.me/?text=...   (URL must be IN the text)
 *   X:     https://twitter.com/intent/tweet?url=...&text=...
 *   FB:    https://www.facebook.com/sharer/sharer.php?u=...
 *
 * Each share fires metrica.share(channel) for funnel analysis.
 */
import { useState } from "react";
import { metrica } from "../lib/metrica";
import { toast } from "../hooks/useToast";

interface Props {
  productName: string;
  productId: number;
  /** Optional ref code to append (?ref=base36). Forwards buyer referral credit. */
  refCode?: string;
}

type Channel = "vk" | "telegram" | "whatsapp" | "twitter" | "facebook" | "copy" | "native";

interface CopyVariant {
  short: string;   // 1-liner for VK/TG buttons, Twitter (280 char budget)
  medium: string;  // 2-3 sentences for WA/copy/native — feels personal
}

function makeCopy(name: string): CopyVariant {
  return {
    short: `Примерь «${name}» в AR прямо в комнате — без приложения`,
    medium: `Прикольный сервис: примерь «${name}» в AR прямо у себя в комнате, без приложения, прямо в браузере. ardesign.by`,
  };
}

export function SocialShareMenu({ productName, productId, refCode }: Props) {
  const [open, setOpen] = useState(false);

  const url = (() => {
    const u = new URL(`${window.location.origin}/m/${productId}`);
    if (refCode) u.searchParams.set("ref", refCode);
    return u.toString();
  })();

  const copy = makeCopy(productName);

  function shareTo(channel: Channel) {
    metrica.share(channel);
    let href = "";

    switch (channel) {
      case "vk":
        href = `https://vk.com/share.php?url=${encodeURIComponent(url)}&title=${encodeURIComponent(copy.short)}`;
        break;
      case "telegram":
        href = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(copy.short)}`;
        break;
      case "whatsapp":
        href = `https://wa.me/?text=${encodeURIComponent(`${copy.medium} ${url}`)}`;
        break;
      case "twitter":
        // X has 280 chars; url eats ~30, leave breathing room
        href = `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(`${copy.short} · ardesign #AR`)}`;
        break;
      case "facebook":
        href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
        break;
      case "copy":
        navigator.clipboard.writeText(`${copy.medium}\n${url}`).then(
          () => toast.success("Ссылка скопирована", "📎"),
          () => toast.error("Не удалось скопировать"),
        );
        setOpen(false);
        return;
      case "native":
        if (navigator.share) {
          navigator.share({ title: "ARdesign", text: copy.medium, url }).catch(() => {});
        }
        setOpen(false);
        return;
    }
    window.open(href, "_blank", "noopener,noreferrer,width=600,height=500");
    setOpen(false);
  }

  return (
    <div className="social-share">
      <button
        type="button"
        className="social-share-trigger"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-label="Поделиться"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
        </svg>
        Поделиться
      </button>

      {open && (
        <div className="social-share-menu" role="dialog" aria-label="Каналы для поделиться">
          <button type="button" className="social-share-item social-share--vk"      onClick={() => shareTo("vk")}>VK</button>
          <button type="button" className="social-share-item social-share--tg"      onClick={() => shareTo("telegram")}>Telegram</button>
          <button type="button" className="social-share-item social-share--wa"      onClick={() => shareTo("whatsapp")}>WhatsApp</button>
          <button type="button" className="social-share-item social-share--x"       onClick={() => shareTo("twitter")}>X</button>
          <button type="button" className="social-share-item social-share--fb"      onClick={() => shareTo("facebook")}>Facebook</button>
          <button type="button" className="social-share-item social-share--copy"    onClick={() => shareTo("copy")}>Скопировать ссылку</button>
          {typeof navigator !== "undefined" && "share" in navigator && (
            <button type="button" className="social-share-item social-share--native" onClick={() => shareTo("native")}>Системное меню</button>
          )}
        </div>
      )}
    </div>
  );
}
