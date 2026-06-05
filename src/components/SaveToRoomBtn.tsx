import { useEffect, useState } from "react";
import { SaveToRoomSheet } from "./SaveToRoomSheet";
import { isProductInAnyRoom } from "../lib/rooms";

/**
 * SaveToRoomBtn — post-AR action chip that opens the SaveToRoomSheet.
 *
 * Sits next to the share-bonus + screenshot row on ModelPage. Reads as a
 * peer of "поделиться" / "история". Shows a brand-coral house icon; if the
 * product is already filed in at least one room the chip flips to a green
 * check + "Сохранено" so the buyer knows the click is unnecessary.
 */
interface Props {
  productId:   number;
  productName: string;
}

export function SaveToRoomBtn({ productId, productName }: Props) {
  const [open, setOpen]   = useState(false);
  const [saved, setSaved] = useState(false);

  // Refresh "saved" state when the sheet closes (just-added) and on mount.
  useEffect(() => {
    setSaved(isProductInAnyRoom(productId));
  }, [productId, open]);

  return (
    <>
      <button
        className={`stb ${saved ? "stb--saved" : ""}`}
        onClick={() => setOpen(true)}
        aria-label="Сохранить в комнату"
      >
        {saved ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
        )}
        <span>{saved ? "Сохранено" : "В комнату"}</span>
      </button>
      <SaveToRoomSheet
        open={open}
        productId={productId}
        productName={productName}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
