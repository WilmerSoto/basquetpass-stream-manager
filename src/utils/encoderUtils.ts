export function isEncoderUrl(value: string): boolean {
  if (!/^https?:\/\//i.test(value)) return false;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function getEncoderUrl(
  encoderUrls: Record<string, string>,
  number: string,
): string | undefined {
  return Object.hasOwn(encoderUrls, number) ? encoderUrls[number] : undefined;
}
