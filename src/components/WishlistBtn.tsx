import { useWishlist } from "../hooks/useWishlist";
import { toast } from "../hooks/useToast";
import { haptic } from "../lib/haptic";
import { metrica } from "../lib/metrica";

interface Props {
  productId: number;
  className?: string;
}

export function WishlistBtn({ productId, className = "" }: Props) {
  const { toggle, has } = useWishlist();
  const saved = has(productId);

  return (
    <button
      className={`wishlist-btn ${saved ? "wishlist-btn-saved" : ""} ${className}`}
      onClick={e => {
        e.preventDefault(); e.stopPropagation();
        const willSave = !saved;
        toggle(productId);
        haptic.tap();
        if (willSave) {
          metrica.wishlistAdd(productId);
          toast.success("Добавлено в избранное", "♥");
        } else toast.info("Убрано из избранного", "♡");
      }}
      aria-label={saved ? "Убрать из избранного" : "В избранное"}
    >
      <svg width="18" height="18" viewBox="0 0 24 24"
        fill={saved ? "currentColor" : "none"}
        stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round"
      >
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    </button>
  );
}
