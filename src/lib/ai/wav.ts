/*
 * Gemini speech arrives as raw sound samples ("audio/L16;rate=24000"), which a
 * browser cannot play. Putting a 44-byte WAV header in front makes it playable.
 */
export function toPlayableAudio(base64: string, mimeType: string): { data: string; mimeType: string } {
  if (!/audio\/(l16|pcm)/i.test(mimeType)) return { data: base64, mimeType };
  const pcm = Buffer.from(base64, 'base64');
  const rate = Number(/rate=(\d+)/.exec(mimeType)?.[1] ?? 24000);
  const channels = 1;
  const bytesPerSample = 2; // L16 = 16-bit
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8, 'ascii');
  header.writeUInt32LE(16, 16); // size of the format block
  header.writeUInt16LE(1, 20); // uncompressed
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * channels * bytesPerSample, 28);
  header.writeUInt16LE(channels * bytesPerSample, 32);
  header.writeUInt16LE(bytesPerSample * 8, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return { data: Buffer.concat([header, pcm]).toString('base64'), mimeType: 'audio/wav' };
}
