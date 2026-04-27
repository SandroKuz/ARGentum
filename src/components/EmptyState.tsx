import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface Props {
  icon?: ReactNode;
  title: string;
  sub?: string;
  ctaHref?: string;
  ctaLabel?: string;
}

/**
 * Page-level empty state. Replaces wishlist-empty / my-products-empty / referrals-empty
 * variants — all three followed the icon? + title + sub + optional CTA shape.
 */
export function EmptyState({ icon, title, sub, ctaHref, ctaLabel }: Props) {
  return (
    <div className="empty-state">
      {icon && <div className="empty-state-icon">{icon}</div>}
      <p className="empty-state-title">{title}</p>
      {sub && <p className="empty-state-sub">{sub}</p>}
      {ctaHref && ctaLabel && (
        <Link to={ctaHref} className="btn-primary empty-state-cta">{ctaLabel}</Link>
      )}
    </div>
  );
}
