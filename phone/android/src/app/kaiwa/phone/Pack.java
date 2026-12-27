package app.kaiwa.phone;

/** A quarter of the data on a connection that is paid by the megabyte (IMA ADPCM, each piece stands alone). The same as in phone/line.cjs. */
final class Pack {
  private static final int[] STEP = { 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767 }, TURN = { -1, -1, -1, -1, 2, 4, 6, 8 };
  private int p, i;
  private int move(int c) { int s = STEP[i], d = s >> 3; if ((c & 4) != 0) d += s; if ((c & 2) != 0) d += s >> 1; if ((c & 1) != 0) d += s >> 2; p = Math.max(-32768, Math.min(32767, p + ((c & 8) != 0 ? -d : d))); i = Math.max(0, Math.min(88, i + TURN[c & 7])); return p; }
  /** Microphone samples to one frame: a mark (1 = packed) and the data. */
  byte[] close(short[] x, int n) { byte[] o = new byte[4 + (n + 1) / 2]; o[0] = 1; o[1] = (byte) p; o[2] = (byte) (p >> 8); o[3] = (byte) i; for (int k = 0; k < n; k++) { int d = x[k] - p, c = 0, s = STEP[i]; if (d < 0) { c = 8; d = -d; } if (d >= s) { c |= 4; d -= s; } if (d >= s >> 1) { c |= 2; d -= s >> 1; } if (d >= s >> 2) c |= 1; move(c); o[4 + (k >> 1)] |= (byte) ((k & 1) != 0 ? c << 4 : c); } return o; }
  static byte[] open(byte[] b) { Pack s = new Pack(); s.p = (short) ((b[0] & 255) | (b[1] << 8)); s.i = Math.min(88, b[2] & 255); int n = (b.length - 3) * 2; byte[] o = new byte[n * 2]; for (int k = 0; k < n; k++) { int v = s.move((k & 1) != 0 ? (b[3 + (k >> 1)] >> 4) & 15 : b[3 + (k >> 1)] & 15); o[k * 2] = (byte) v; o[k * 2 + 1] = (byte) (v >> 8); } return o; }
}
