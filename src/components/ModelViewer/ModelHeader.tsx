import { Link } from "react-router-dom";
import { WishlistBtn } from "../WishlistBtn";
import { ScreenshotBtn } from "../ScreenshotBtn";
import { formatPrice } from "../../lib/utils";
import type { Product } from "../../types";

interface Props {
  product: Product;
  backUrl: string;
}

export function ModelHeader({ product, backUrl }: Props) {
  return (
    <header className="model-header">
      <Link to={backUrl} className="back-btn" aria-label="Назад">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </Link>
      <div style={{ display: "flex", gap: 8 }}>
        <WishlistBtn productId={product.id} />
        <ScreenshotBtn productName={product.name} productPrice={formatPrice(product.price)} />
      </div>
    </header>
  );
}
