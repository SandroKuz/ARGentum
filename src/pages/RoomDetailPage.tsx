import { useEffect, useMemo, useState } from "react";
import { House } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useRooms } from "../hooks/useRooms";
import { getProducts, shareRoom } from "../lib/api";
import { ALL_CATEGORIES } from "../lib/categories";
import { artForCategory } from "../lib/category-art";
import { EmptyState } from "../components/EmptyState";
import { MetaTags } from "../components/MetaTags";
import { toast } from "../hooks/useToast";
import type { SavedRoom } from "../lib/rooms";

/** Кнопка «Поделиться» — генерирует публичный URL и шарит через Web Share API. */
function ShareRoomButton({ room }: { room: SavedRoom }) {
  const [busy, setBusy] = useState(false);
  const onShare = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await shareRoom(room.name, room.productIds);
      const payload = {
        title: `Комната «${room.name}» — ARdesign`,
        text: `Смотри мою комнату: ${room.productIds.length} товаров. Примерь у себя дома в AR.`,
        url: r.url,
      };
      try {
        if (navigator.share && navigator.canShare?.(payload)) await navigator.share(payload);
        else { await navigator.clipboard.writeText(r.url); toast.success("Ссылка скопирована"); }
      } catch { /* user cancelled */ }
    } catch {
      toast.error("Не удалось создать ссылку");
    } finally { setBusy(false); }
  };
  return (
    <button type="button" className="link-btn" onClick={onShare} disabled={busy} style={{ color: "#ff8a7e" }}>
      {busy ? "Создаём…" : "Поделиться"}
    </button>
  );
}
import type { Product } from "../types";

/**
 * RoomDetailPage — single saved room view at /rooms/:id.
 *
 * Edit-in-place: tap the name to rename. Each product card has a small ×
 * to remove from this room. The room header has a delete-room control
 * with confirm. Bottom CTA pushes back into the AR quest ("Добавить ещё").
 *
 * Mirrors the dark Pinterest language from RoomsPage / WishlistPage so the
 * journey reads as one moodboard surface.
 */
export function RoomDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { rooms, renameRoom, deleteRoom, removeProductFromRoom } = useRooms();
  const room = useMemo(() => rooms.find(r => r.id === id), [rooms, id]);

  const [productsById, setProductsById] = useState<Map<number, Product>>(new Map());
  const [loading, setLoading] = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(room?.name ?? "");

  useEffect(() => { if (room) setNameDraft(room.name); }, [room?.id, room?.name]);

  useEffect(() => {
    let alive = true;
    Promise.all(ALL_CATEGORIES.map(c => getProducts(c.slug)))
      .then(lists => {
        if (!alive) return;
        const map = new Map<number, Product>();
        lists.flat().forEach(p => map.set(p.id, p));
        setProductsById(map);
      })
      .catch(() => { /* ignore */ })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  // If the room ID was bad (deleted from another tab, manual URL), bail home.
  useEffect(() => {
    if (!loading && !room && rooms.length >= 0) {
      // grace period: rooms might still be reading from localStorage
      const t = window.setTimeout(() => {
        if (!rooms.find(r => r.id === id)) navigate("/rooms", { replace: true });
      }, 80);
      return () => window.clearTimeout(t);
    }
  }, [loading, room, rooms, id, navigate]);

  if (!room) return null;

  const items = room.productIds
    .map(pid => productsById.get(pid))
    .filter((p): p is Product => !!p);

  const commitRename = () => {
    setEditingName(false);
    if (nameDraft.trim() && nameDraft.trim() !== room.name) {
      renameRoom(room.id, nameDraft.trim());
      toast.success("Название обновлено");
    } else {
      setNameDraft(room.name);
    }
  };

  const handleDeleteRoom = () => {
    const ok = window.confirm(`Удалить «${room.name}»? Товары останутся в избранном.`);
    if (!ok) return;
    deleteRoom(room.id);
    toast.info("Комната удалена");
    navigate("/rooms", { replace: true });
  };

  return (
    <div className="page rooms-page room-detail-page">
      <MetaTags
        title={`${room.name} — ARdesign`}
        description={`Сохранённая комната «${room.name}» — собранный интерьер из примерок ARdesign`}
      />

      <header className="page-header">
        <Link to="/rooms" className="back-btn" aria-label="К комнатам" viewTransition>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>

        {editingName ? (
          <input
            className="room-name-input"
            value={nameDraft}
            onChange={e => setNameDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={e => { if (e.key === "Enter") commitRename(); if (e.key === "Escape") { setNameDraft(room.name); setEditingName(false); } }}
            maxLength={48}
            autoFocus
          />
        ) : (
          <button
            className="page-title room-name-btn"
            onClick={() => setEditingName(true)}
            aria-label="Переименовать комнату"
          >
            {room.name}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 6, opacity: .45 }}>
              <path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
            </svg>
          </button>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <ShareRoomButton room={room} />
          <button className="link-btn" onClick={handleDeleteRoom} style={{ color: "#ff3b30" }}>Удалить</button>
        </div>
      </header>

      <main className="page-body rooms-body">
        {items.length === 0 ? (
          <EmptyState
            icon={<House size={40} strokeWidth={1.4} aria-hidden="true" />}
            title="Комната пуста"
            sub="Примерь товар у себя дома и сохрани его сюда"
            ctaHref="/entrance"
            ctaLabel="Открыть каталог"
          />
        ) : (
          <>
            <p className="room-count-line">{items.length} {pluralItems(items.length)} в комнате</p>
            <div className="room-items-grid">
              {items.map(p => (
                <div key={p.id} className="room-item">
                  <Link to={`/model/${p.id}`} className="room-item-link" viewTransition>
                    <img
                      src={p.thumbnail_url || artForCategory(p.category).thumb}
                      alt={p.name}
                      loading="lazy"
                      onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
                    />
                    <span className="room-item-name">{p.name}</span>
                  </Link>
                  <button
                    className="room-item-remove"
                    onClick={() => { removeProductFromRoom(room.id, p.id); toast.info("Убрано из комнаты"); }}
                    aria-label={`Убрать «${p.name}» из комнаты`}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>

            <Link to="/entrance" className="room-add-more">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Добавить ещё
            </Link>
          </>
        )}
      </main>
    </div>
  );
}

function pluralItems(n: number): string {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "товар";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "товара";
  return "товаров";
}
