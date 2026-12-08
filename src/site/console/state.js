// Whether the ~ console is open. Kept tiny and in the main bundle; the
// console itself loads on first open (see ConsoleHost in App.jsx).
import { useSyncExternalStore } from "react";

let state = { open: false, loaded: false };
const listeners = new Set();

function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function useConsole() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

export const openConsole = () => set({ open: true, loaded: true });
export const closeConsole = () => set({ open: false });
export const toggleConsole = () => (state.open ? closeConsole() : openConsole());
export const consoleOpen = () => state.open;
