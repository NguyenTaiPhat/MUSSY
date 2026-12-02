import { create } from "zustand";

interface PwaStoreState {
  deferredPrompt: null;
  isStandalone: boolean;
  promptInstall: () => Promise<boolean>;
}

export const usePwaStore = create<PwaStoreState>(() => ({
  deferredPrompt: null,
  isStandalone: true,
  promptInstall: async () => false,
}));

export function PwaRegister() {
  return null;
}
