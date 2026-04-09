/**
 * WebSocket hook for live catalog updates.
 * Connects to /ws and triggers a callback when the server broadcasts
 * a catalog_update event (new product added, model optimized, etc.)
 *
 * Usage:
 *   useLiveCatalog(() => refetchProducts());
 *
 * Auto-reconnects with exponential backoff.
 */
import { useEffect, useRef, useCallback } from "react";

interface WsEvent { type: string; [k: string]: unknown }

export function useLiveCatalog(onUpdate: (event: WsEvent) => void) {
  const wsRef = useRef<WebSocket | null>(null);
  const retriesRef = useRef(0);
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const connect = useCallback(() => {
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data as string) as WsEvent;
        if (data.type !== "connected") {
          onUpdateRef.current(data);
        }
      } catch { /* ignore malformed */ }
    };

    ws.onopen = () => { retriesRef.current = 0; };

    ws.onclose = () => {
      // Exponential backoff: 1s, 2s, 4s, 8s, max 30s
      const delay = Math.min(1000 * Math.pow(2, retriesRef.current), 30000);
      retriesRef.current++;
      setTimeout(connect, delay);
    };

    ws.onerror = () => ws.close();
  }, []);

  useEffect(() => {
    connect();
    return () => {
      wsRef.current?.close();
    };
  }, [connect]);
}
