import { create } from "zustand";

/** Focus timer "Deep focus": while on, live notification toasts are not shown (they still land in the list). */
interface FocusModeState {
  deepFocus: boolean;
  setDeepFocus: (on: boolean) => void;
}

export const useFocusModeStore = create<FocusModeState>((set) => ({
  deepFocus: false,
  setDeepFocus: (on) => set({ deepFocus: on }),
}));
