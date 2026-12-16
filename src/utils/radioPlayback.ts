export function needsHlsPlayback(url: string, nativeHlsSupport: boolean): boolean {
  return /\.m3u8(?:[?#]|$)/i.test(url) && !nativeHlsSupport;
}

// Automatic match completion/exit must not replace or restart a live radio.
// An explicit request for background music retains the existing source switch.
export function keepRadioOnMusicResume(radioPlaying: boolean, musicOnly = false): boolean {
  return radioPlaying && !musicOnly;
}