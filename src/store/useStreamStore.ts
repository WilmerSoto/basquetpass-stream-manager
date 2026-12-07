import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Stream } from "@/types/Stream";

interface StreamStore {
  streams: Stream[];
  addStream: (stream: Omit<Stream, "id">) => void;
  updateStream: (id: string, updateData: Partial<Omit<Stream, "id">>) => void;
  moveStream: (id: string, targetId: string) => void;
  removeStream: (id: string) => void;
  clearAllStreams: () => void;
  getStreamById: (id: string) => Stream | undefined;
}

export const useStreamStore = create<StreamStore>()(
  persist(
    (set, get) => ({
      streams: [],

      // C - CREATE
      addStream: (newStream) =>
        set((state) => ({
          streams: [
            ...state.streams,
            {
              ...newStream,
              id: crypto.randomUUID(),
              encoders: newStream.encoders ?? [],
            },
          ],
        })),

      // U - UPDATE
      updateStream: (id, updatedData) =>
        set((state) => ({
          streams: state.streams.map((stream) =>
            stream.id === id ? { ...stream, ...updatedData } : stream,
          ),
        })),

      moveStream: (id, targetId) =>
        set((state) => {
          const from = state.streams.findIndex((stream) => stream.id === id);
          const to = state.streams.findIndex((stream) => stream.id === targetId);
          if (from === -1 || to === -1 || from === to) return state;

          const streams = [...state.streams];
          const [stream] = streams.splice(from, 1);
          streams.splice(to, 0, stream);
          return { streams };
        }),

      // D - DELETE
      removeStream: (id) =>
        set((state) => ({
          streams: state.streams.filter((stream) => stream.id !== id),
        })),

      // D - DELETE ALL
      clearAllStreams: () => set({ streams: [] }),

      // R - READ (Lectura puntual fuera del renderizado reactivo)
      getStreamById: (id) => get().streams.find((stream) => stream.id === id),
    }),
    {
      name: "basquetpass-streams-v1",
    },
  ),
);
