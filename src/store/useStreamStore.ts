import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Encoder, Stream } from "@/types/Stream";
import { isEncoderUrl } from "@/utils/encoderUtils";

type StreamInput = Omit<Stream, "id" | "encoderNumbers"> & {
  encoders: Encoder[];
};

type LegacyStream = Omit<Stream, "encoderNumbers"> & { encoders?: Encoder[] };

interface PersistedStreams {
  streams: Stream[];
  encoderUrls: Record<string, string>;
}

interface StreamStore extends PersistedStreams {
  addStream: (stream: StreamInput) => void;
  updateStream: (id: string, stream: StreamInput) => void;
  moveStream: (id: string, targetId: string) => void;
  removeStream: (id: string) => void;
  clearAllStreams: () => void;
  getStreamById: (id: string) => Stream | undefined;
}

function getEncoderChanges(encoders: Encoder[]) {
  return {
    encoderNumbers: encoders.map(({ number }) => number),
    encoderUrls: Object.fromEntries(
      encoders.map(({ number, url }) => [number, url]),
    ),
  };
}

function migrateStreams(persistedState: unknown): PersistedStreams {
  const { streams: legacyStreams = [] } = persistedState as {
    streams?: LegacyStream[];
  };
  const catalog = new Map<string, string>();

  for (const stream of legacyStreams) {
    for (const encoder of stream.encoders ?? []) {
      const number = encoder.number.trim();
      const url = encoder.url.trim();

      if (number && !catalog.has(number) && isEncoderUrl(url)) {
        catalog.set(number, url);
      }
    }
  }

  return {
    streams: legacyStreams.map(({ encoders = [], ...stream }) => ({
      ...stream,
      encoderNumbers: Array.from(
        new Set(
          encoders
            .map(({ number }) => number.trim())
            .filter((number) => catalog.has(number)),
        ),
      ),
    })),
    encoderUrls: Object.fromEntries(catalog),
  };
}

export const useStreamStore = create<StreamStore>()(
  persist(
    (set, get) => ({
      streams: [],
      encoderUrls: {},

      // C - CREATE
      addStream: ({ encoders, ...newStream }) => {
        const { encoderNumbers, encoderUrls } = getEncoderChanges(encoders);
        set((state) => ({
          streams: [
            ...state.streams,
            { ...newStream, id: crypto.randomUUID(), encoderNumbers },
          ],
          encoderUrls: { ...state.encoderUrls, ...encoderUrls },
        }));
      },

      // U - UPDATE
      updateStream: (id, { encoders, ...updatedData }) => {
        const { encoderNumbers, encoderUrls } = getEncoderChanges(encoders);
        set((state) => {
          if (!state.streams.some((stream) => stream.id === id)) return state;

          return {
            streams: state.streams.map((stream) =>
              stream.id === id
                ? { ...stream, ...updatedData, encoderNumbers }
                : stream,
            ),
            encoderUrls: { ...state.encoderUrls, ...encoderUrls },
          };
        });
      },

      moveStream: (id, targetId) =>
        set((state) => {
          const from = state.streams.findIndex((stream) => stream.id === id);
          const to = state.streams.findIndex(
            (stream) => stream.id === targetId,
          );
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
      version: 1,
      partialize: ({ streams, encoderUrls }) => ({ streams, encoderUrls }),
      migrate: migrateStreams,
    },
  ),
);
