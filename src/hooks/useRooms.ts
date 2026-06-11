import { useCallback, useEffect, useState } from "react";
import {
  readRooms,
  createRoom    as _createRoom,
  renameRoom    as _renameRoom,
  deleteRoom    as _deleteRoom,
  addProductToRoom    as _addProductToRoom,
  removeProductFromRoom as _removeProductFromRoom,
  type SavedRoom,
} from "../lib/rooms";

/**
 * useRooms — React binding around the localStorage rooms layer.
 *
 * Re-reads on three triggers:
 *   1. mount
 *   2. window 'storage' event   — cross-tab updates from other instances
 *   3. custom 'ard-rooms-updated' event — same-tab updates fired by lib/rooms
 *
 * Returns rooms + bound action creators. Actions write through to localStorage
 * and update component state in the same tick so the UI feels instant.
 */
export function useRooms() {
  const [rooms, setRooms] = useState<SavedRoom[]>(() => readRooms());

  useEffect(() => {
    const refresh = () => setRooms(readRooms());
    window.addEventListener("storage", refresh);
    window.addEventListener("ard-rooms-updated", refresh as EventListener);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("ard-rooms-updated", refresh as EventListener);
    };
  }, []);

  const createRoom = useCallback((name: string) => {
    const room = _createRoom(name);
    setRooms(readRooms());
    return room;
  }, []);

  const renameRoom = useCallback((id: string, name: string) => {
    _renameRoom(id, name);
    setRooms(readRooms());
  }, []);

  const deleteRoom = useCallback((id: string) => {
    _deleteRoom(id);
    setRooms(readRooms());
  }, []);

  const addProductToRoom = useCallback((roomId: string, productId: number) => {
    _addProductToRoom(roomId, productId);
    setRooms(readRooms());
  }, []);

  const removeProductFromRoom = useCallback((roomId: string, productId: number) => {
    _removeProductFromRoom(roomId, productId);
    setRooms(readRooms());
  }, []);

  return {
    rooms,
    createRoom,
    renameRoom,
    deleteRoom,
    addProductToRoom,
    removeProductFromRoom,
  };
}
