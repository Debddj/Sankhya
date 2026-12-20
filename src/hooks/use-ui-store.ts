"use client";
import { create } from "zustand";
import type { TutorQuestionContext } from "@/lib/ai-types";

interface UIState {
  commandOpen: boolean;
  tutorOpen: boolean;
  calculatorOpen: boolean;
  syllabusOpen: boolean;
  activeNodeId: string | null;
  activeQuestion: TutorQuestionContext | null;
  setCommandOpen: (open: boolean) => void;
  setTutorOpen: (open: boolean) => void;
  setCalculatorOpen: (open: boolean) => void;
  setSyllabusOpen: (open: boolean) => void;
  setActiveNodeId: (id: string | null) => void;
  setActiveQuestion: (question: TutorQuestionContext | null) => void;
}

export const useUIStore = create<UIState>((set) => ({
  commandOpen: false,
  tutorOpen: false,
  calculatorOpen: false,
  syllabusOpen: false,
  activeNodeId: null,
  activeQuestion: null,
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setTutorOpen: (tutorOpen) => set({ tutorOpen }),
  setCalculatorOpen: (calculatorOpen) => set({ calculatorOpen }),
  setSyllabusOpen: (syllabusOpen) => set({ syllabusOpen }),
  setActiveNodeId: (activeNodeId) => set({ activeNodeId }),
  setActiveQuestion: (activeQuestion) => set({ activeQuestion }),
}));
