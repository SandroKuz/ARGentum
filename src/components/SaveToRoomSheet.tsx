import { useEffect, useRef, useState } from "react";
import { House } from "lucide-react";
import { useRooms } from "../hooks/useRooms";
import { toast } from "../hooks/useToast";

/**
 * SaveToRoomSheet — bottom-sheet picker for "save to room".
 *
 * Opens from the post-AR action row. Shows existing rooms (tap to add the
 * current product to that room) + an inline "+ Новая комната" entry that
 * expands into a name input. Default name "Моя комната N" so the buyer can
 * one-tap save without naming anything — naming is optional.
 *
 * Master-prompt: simple, "для дурака", zero tech jargon. The sheet says
 * "Сохрани в комнату" and shows photo collages for each room — same Pinterest
 * pattern as /rooms board.
 */
interface Props {
  open:          boolean;
  productId:     number;
  productName:   string;
  onClose:       () => void;
}

export function SaveToRoomSheet({ open, productId, productName, onClose }: Props) {
  const { rooms, createRoom, addProductToRoom } = useRooms();
  const [creating, setCreating]   = useState(false);
  const [newName, setNewName]     = useState("");
  const inputRef                  = useRef<HTMLInputElement>(null);

  // Reset internal UI state when the sheet opens, then focus the create-input
  // if it's auto-expanded (no rooms yet).
  useEffect(() => {
    if (!open) return;
    setCreating(rooms.length === 0);
    setNewName("");
  }, [open, rooms.length]);

  useEffect(() => {
    if (creating) {
      // RAF so the layout has settled before focus, otherwise iOS doesn't
      // pop the keyboard.
      const id = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [creating]);

  if (!open) return null;

  const handleAddToExisting = (roomId: string, roomName: string) => {
    addProductToRoom(roomId, productId);
    toast.success(`Сохранено в «${roomName}»`);
    onClose();
  };

  const handleCreate = () => {
    const defaultName = `Моя комната ${rooms.length + 1}`;
    const room = createRoom(newName || defaultName);
    addProductToRoom(room.id, productId);
    toast.success(`Сохранено в «${room.name}»`);
    onClose();
  };

  return (
    <div className="sts-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Сохранить в комнату">
      <div className="sts-sheet" onClick={e => e.stopPropagation()}>
        <button className="sts-close" onClick={onClose} aria-label="Закрыть">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>

        <header className="sts-head">
          <p className="sts-eyebrow">Доска вдохновения</p>
          <h3 className="sts-title">Сохрани в комнату</h3>
          <p className="sts-sub">«{productName}»</p>
        </header>

        <div className="sts-list">
          {rooms.map(room => {
            const count = room.productIds.length;
            const alreadyIn = room.productIds.includes(productId);
            return (
              <button
                key={room.id}
                className={`sts-row ${alreadyIn ? "sts-row--in" : ""}`}
                onClick={() => handleAddToExisting(room.id, room.name)}
                disabled={alreadyIn}
              >
                <span className="sts-row-icon" aria-hidden>
                  {alreadyIn ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ) : <House size={18} strokeWidth={1.8} />}
                </span>
                <span className="sts-row-text">
                  <span className="sts-row-name">{room.name}</span>
                  <span className="sts-row-sub">
                    {alreadyIn
                      ? "Уже в этой комнате"
                      : count === 0 ? "Пусто" : `${count} ${pluralItems(count)}`}
                  </span>
                </span>
                {!alreadyIn && (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                )}
              </button>
            );
          })}

          {creating ? (
            <div className="sts-create">
              <input
                ref={inputRef}
                type="text"
                value={newName}
                placeholder={`Моя комната ${rooms.length + 1}`}
                maxLength={48}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") handleCreate(); }}
                className="sts-create-input"
                aria-label="Название комнаты"
              />
              <button className="sts-create-go" onClick={handleCreate}>Создать</button>
            </div>
          ) : (
            <button className="sts-add-new" onClick={() => setCreating(true)}>
              <span className="sts-add-icon" aria-hidden>+</span>
              <span>Новая комната</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function pluralItems(n: number): string {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "товар";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "товара";
  return "товаров";
}
