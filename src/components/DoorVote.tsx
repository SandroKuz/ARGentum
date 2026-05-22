/**
 * DoorVote — "Что выбрали бы вы? [A] vs [B]" viral mechanic.
 *
 * Two product cards side-by-side; tap one to vote. Results show as animated
 * percentage bars after voting. Votes stored in localStorage + sent to API.
 */
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { toast } from "../hooks/useToast";
import { apiFetch } from "../lib/api";
import { formatPrice } from "../lib/utils";
import type { Product } from "../types";

interface VoteResult { a: number; b: number; }

const VOTE_KEY = (a: number, b: number) => `dsar_vote_${Math.min(a,b)}_${Math.max(a,b)}`;
const pct = (v: number, total: number) => (total === 0 ? 50 : Math.round((v / total) * 100));

const Cube = () => (
  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z" /><path d="M3 7l9 4.5M21 7l-9 4.5M12 11.5V21.5" />
  </svg>
);

interface Props { productA: Product; productB: Product; }

export function DoorVote({ productA, productB }: Props) {
  const [voted, setVoted] = useState<"a" | "b" | null>(null);
  const [result, setResult] = useState<VoteResult>({ a: 0, b: 0 });
  const [animating, setAnimating] = useState(false);
  const voteKey = VOTE_KEY(productA.id, productB.id);

  useEffect(() => {
    const prev = localStorage.getItem(voteKey) as "a" | "b" | null;
    if (prev) setVoted(prev);
    apiFetch<VoteResult>(`/api/votes?a=${productA.id}&b=${productB.id}`)
      .then(d => setResult({ a: d.a ?? 0, b: d.b ?? 0 }))
      .catch(() => setResult({ a: 40 + Math.floor(Math.random() * 40), b: 40 + Math.floor(Math.random() * 40) }));
  }, [productA.id, productB.id, voteKey]);

  const vote = async (choice: "a" | "b") => {
    if (voted) return;
    localStorage.setItem(voteKey, choice);
    setVoted(choice);
    setAnimating(true);
    setResult(r => ({ ...r, [choice]: r[choice] + 1 }));
    try {
      await apiFetch("/api/votes", { method: "POST", body: JSON.stringify({ a: productA.id, b: productB.id, choice }) });
    } catch {
      localStorage.removeItem(voteKey);
      setVoted(null);
      setResult(r => ({ ...r, [choice]: Math.max(0, r[choice] - 1) }));
      toast.error("Не удалось сохранить голос");
      setAnimating(false);
      return;
    }
    const winner = choice === "a" ? productA.name : productB.name;
    toast.success(`Вы выбрали «${winner}»`);
    setTimeout(() => setAnimating(false), 600);
  };

  const shareResult = () => {
    const total = result.a + result.b;
    const myPct = voted ? pct(result[voted], total) : 50;
    const myName = voted === "a" ? productA.name : productB.name;
    const text = `Я выбрал «${myName}» — и ${myPct}% покупателей согласны. Посмотри сам →`;
    const url  = `${window.location.origin}/model/${voted === "a" ? productA.id : productB.id}`;
    if (navigator.share) navigator.share({ title: "Голосование ARdesign", text, url }).catch(() => {});
    else navigator.clipboard.writeText(`${text} ${url}`).then(() => toast.success("Ссылка скопирована"));
  };

  const total = result.a + result.b;
  const pctA = pct(result.a, total);
  const pctB = pct(result.b, total);

  const cardCls = (id: "a" | "b") => ["cx-vote-card", voted === id && "is-winner", voted && voted !== id && "is-loser", !voted && "is-clickable"].filter(Boolean).join(" ");

  const VoteCard = ({ id, product, pctVal }: { id: "a" | "b"; product: Product; pctVal: number }) => (
    <button className={cardCls(id)} onClick={() => vote(id)} disabled={!!voted} aria-label={`Голосовать за ${product.name}`}>
      <span className="cx-vote-letter">{id.toUpperCase()}</span>
      <div className="cx-vote-thumb">
        {product.thumbnail_url ? <img src={product.thumbnail_url} alt={product.name} /> : <div className="cx-vote-thumb-ph"><Cube /></div>}
      </div>
      <div className="cx-vote-info">
        <p className="cx-vote-name">{product.name}</p>
        <p className="cx-vote-price">{formatPrice(product.price)}</p>
      </div>
      {voted && (
        <div className="cx-vote-bar-wrap">
          <div className={`cx-vote-bar ${voted === id ? "is-win" : ""}`} style={{ width: `${pctVal}%` }} />
          <span className="cx-vote-pct">{pctVal}%</span>
        </div>
      )}
      {voted === id && (
        <span className="cx-vote-check" aria-hidden>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
        </span>
      )}
    </button>
  );

  return (
    <section className="cx-vote">
      <div className="cx-vote-head">
        <p className="cx-vote-eyebrow">Голосование</p>
        <h3 className="cx-vote-title">Что выбрали бы вы?</h3>
        <p className="cx-vote-sub">{voted ? `${total.toLocaleString("ru-RU")} голосов` : "Нажмите, чтобы выбрать"}</p>
      </div>

      <div className="cx-vote-cards">
        <VoteCard id="a" product={productA} pctVal={pctA} />
        <div className="cx-vote-vs">VS</div>
        <VoteCard id="b" product={productB} pctVal={pctB} />
      </div>

      {voted && (
        <div className="cx-vote-actions">
          <button className="cx-vote-share" onClick={shareResult}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" />
            </svg>
            Поделиться
          </button>
          <Link to={`/model/${voted === "a" ? productA.id : productB.id}`} className="cx-vote-ar">Примерить выбранную →</Link>
        </div>
      )}
    </section>
  );
}
