import type { Stream } from "@/types/Stream";

export interface EncoderTab {
  number: string;
  url: string;
  matchId: string;
  match: string;
}

export function getEncoderTabs(
  streams: Pick<Stream, "id" | "title" | "encoderNumbers">[],
  encoderUrls: Record<string, string>,
) {
  const tabs = new Map<string, EncoderTab>();

  for (const stream of streams) {
    for (const number of stream.encoderNumbers) {
      if (!Object.hasOwn(encoderUrls, number)) continue;
      const url = URL.canParse(encoderUrls[number])
        ? new URL(encoderUrls[number])
        : null;
      if (!url || !["http:", "https:"].includes(url.protocol)) continue;
      if (tabs.has(number)) continue;

      tabs.set(number, {
        number,
        url: url.href,
        matchId: stream.id,
        match: stream.title,
      });
    }
  }

  return [...tabs.values()];
}

export function getEncoderTabChanges(
  previous: EncoderTab[],
  next: EncoderTab[],
) {
  const previousUrls = new Map(
    previous.map(({ number, url }) => [number, url]),
  );
  const nextUrls = new Map(next.map(({ number, url }) => [number, url]));

  return {
    close: previous.filter(({ number, url }) => nextUrls.get(number) !== url),
    open: next.filter(({ number, url }) => previousUrls.get(number) !== url),
  };
}

export function getActiveEncoderNumber(
  selected: string | null,
  previous: EncoderTab[],
  next: EncoderTab[],
): string | null {
  if (next.some(({ number }) => number === selected)) return selected;
  const index = previous.findIndex(({ number }) => number === selected);
  return next[Math.min(Math.max(0, index), next.length - 1)]?.number ?? null;
}
