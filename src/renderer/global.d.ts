/// <reference types="vite/client" />
import type { XPApi } from '../core/ipc';

declare global {
  interface Window {
    /** Added by the preload script. */
    xp: XPApi;
  }
}

export {};
