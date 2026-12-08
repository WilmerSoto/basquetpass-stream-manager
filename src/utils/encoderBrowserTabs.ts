import type { Stream } from "@/types/Stream";

export function getPrototypeEncoderTabs(
  streams: Pick<Stream, "title" | "encoderNumbers">[],
  encoderUrls: Record<string, string>,
) {
  const tabs: { number: string; url: string; match: string }[] = [];

  for (const stream of streams) {
    for (const number of stream.encoderNumbers) {
      if (!Object.hasOwn(encoderUrls, number)) continue;
      const url = URL.canParse(encoderUrls[number])
        ? new URL(encoderUrls[number])
        : null;
      if (!url || !["http:", "https:"].includes(url.protocol)) continue;
      if (tabs.some((tab) => tab.number === number)) continue;

      tabs.push({ number, url: url.href, match: stream.title });
      if (tabs.length === 2) return tabs;
    }
  }

  return tabs;
}
