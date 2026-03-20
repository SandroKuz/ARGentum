import { useSession } from "../hooks/useSession";

export function QuotaBanner() {
  const { quota } = useSession();

  if (!quota || quota.plan === "pro" || quota.limit === null) return null;

  const remaining = quota.remaining ?? 0;
  const pct = ((quota.used / quota.limit) * 100).toFixed(0);

  return (
    <div className="quota-banner">
      <div className="quota-bar">
        <div className="quota-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="quota-text">
        {remaining > 0
          ? `Осталось ${remaining} из ${quota.limit} AR-просмотров`
          : "Лимит исчерпан — оформите Pro"}
      </span>
    </div>
  );
}
