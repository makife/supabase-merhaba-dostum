export function needsHlsPlayback(url: string, nativeHlsSupport: boolean): boolean {
  return /\.m3u8(?:[?#]|$)/i.test(url) && !nativeHlsSupport;
}