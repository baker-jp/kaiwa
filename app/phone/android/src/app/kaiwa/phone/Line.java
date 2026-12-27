package app.kaiwa.phone;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.*;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONArray;
import org.json.JSONObject;

/** The private line to the PC. Finds it at home or away, locks every frame, comes back by itself, keeps her pictures on the phone. */
final class Line {
  interface Ear { void word(String t, JSONObject m); void sound(int n, boolean end, byte[] pcm); void net(String s); }
  private static Line it;
  static synchronized Line get(Context c) { if (it == null) it = new Line(c.getApplicationContext()); return it; }

  private final Context ctx; private final SharedPreferences keep; private final File box;
  volatile Ear ear; volatile boolean want, thin; volatile String net = "finding"; private volatile Wire wire; private Thread loop; private int lastCount;
  private final Map<Integer, Want> wants = new ConcurrentHashMap<>(); private final Set<String> asked = Collections.synchronizedSet(new HashSet<>()); volatile boolean pageChanged;

  private Line(Context c) {
    ctx = c; keep = c.getSharedPreferences("line", 0); box = new File(c.getFilesDir(), "her"); box.mkdirs();
    ConnectivityManager cm = c.getSystemService(ConnectivityManager.class); metered(cm);
    cm.registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() { // from Wi-Fi to mobile: do not wait until the old line is noticed to be dead
      private Network now;
      @Override public void onAvailable(Network n) { boolean other = now != null && !now.equals(n); now = n; metered(cm); Wire w = wire; if (other && w != null) w.close(); synchronized (Line.this) { Line.this.notifyAll(); } }
      @Override public void onLost(Network n) { now = null; Wire w = wire; if (w != null) w.close(); }
    });
  }
  private void metered(ConnectivityManager cm) { boolean t = cm.isActiveNetworkMetered(); if (t != thin) { thin = t; Wire w = wire; if (w != null) say("{\"t\":\"thin\",\"on\":" + t + "}"); } }

  boolean paired() { return keep.contains("key"); }
  void pair(String host, int port, String key) { if (Base64.decode(key, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP).length != 16) return; keep.edit().putString("key", key).putString("hosts", host).putInt("port", port).apply(); Wire w = wire; if (w != null) w.close(); net("finding"); synchronized (this) { notifyAll(); } }
  synchronized void open() { want = true; if (loop == null || !loop.isAlive()) { loop = new Thread(this::run, "line"); loop.start(); } else notifyAll(); }
  void close() { want = false; Wire w = wire; if (w != null) { say("{\"t\":\"bye\"}"); w.finish(); } synchronized (this) { notifyAll(); } }
  void say(String json) { Wire w = wire; if (w != null) w.put(0, json.getBytes(StandardCharsets.UTF_8), true); }
  void mic(byte[] frame) { Wire w = wire; if (w != null) w.put(1, frame, false); }
  boolean up() { return wire != null; }
  private void net(String s) { net = s; Ear e = ear; if (e != null) e.net(s); }

  private void run() {
    int fails = 0;
    while (want) {
      if (!paired()) { net("unpaired"); nap(60000); continue; }
      if (fails == 0) net("finding");
      Wire w = null;
      try { w = dial(); fails = 0; wire = w; w.talk(); } catch (Refused r) { net("unpaired"); nap(8000); continue; } catch (Exception e) { android.util.Log.i("kaiwa", "line: " + e); }
      finally { wire = null; if (w != null) w.close(); for (Want x : wants.values()) x.done(null); wants.clear(); asked.clear(); }
      if (!want) break;
      fails++; if (fails > 3) net("off"); else net("finding"); nap(fails < 3 ? 250 : fails < 8 ? 1000 : 4000);
    }
  }
  private synchronized void nap(long ms) { try { wait(ms); } catch (InterruptedException e) { /* on */ } }
  private static final class Refused extends IOException { }

  private Wire dial() throws Exception { // knocks at every known address at once and takes the first that opens
    String[] hosts = keep.getString("hosts", "").split(","); int port = keep.getInt("port", 47410); byte[] key = Base64.decode(keep.getString("key", ""), Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
    LinkedBlockingQueue<Object> got = new LinkedBlockingQueue<>(); java.util.concurrent.atomic.AtomicBoolean won = new java.util.concurrent.atomic.AtomicBoolean(); int n = 0;
    for (String h : hosts) { if (h.isEmpty()) continue; n++; new Thread(() -> { Socket s = new Socket(); try { s.setTcpNoDelay(true); s.connect(new InetSocketAddress(h, port), 4000); Wire w = new Wire(s, key); if (won.compareAndSet(false, true)) got.add(w); else s.close(); } catch (Exception e) { try { s.close(); } catch (IOException x) { /* gone */ } got.add(e); } }).start(); }
    boolean no = false; Exception last = new IOException("no address"); while (n-- > 0) { Object o = got.take(); if (o instanceof Wire) return (Wire) o; last = (Exception) o; no |= last instanceof Refused; }
    if (no) throw new Refused(); String h = search(id(key), port); if (h == null) throw last; Socket s = new Socket(); s.setTcpNoDelay(true); s.connect(new InetSocketAddress(h, port), 3000); Wire w = new Wire(s, key); keep.edit().putString("hosts", h + "," + keep.getString("hosts", "")).apply(); return w;
  }
  private String search(String id, int port) { // the router gave the PC a new address: ask around in the house
    try (DatagramSocket d = new DatagramSocket()) { d.setBroadcast(true); d.setSoTimeout(700); byte[] q = ("kaiwa?" + id).getBytes(); for (NetworkInterface i : Collections.list(NetworkInterface.getNetworkInterfaces())) for (InterfaceAddress a : i.getInterfaceAddresses()) if (a.getBroadcast() != null) d.send(new DatagramPacket(q, q.length, a.getBroadcast(), port)); byte[] b = new byte[64]; DatagramPacket p = new DatagramPacket(b, 64); d.receive(p); return new String(b, 0, p.getLength()).startsWith("kaiwa!") ? p.getAddress().getHostAddress() : null; } catch (Exception e) { return null; }
  }
  private static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x)); return s.toString(); }
  private static byte[] unhex(String s) { byte[] b = new byte[s.length() / 2]; for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(s.substring(i * 2, i * 2 + 2), 16); return b; }
  private static String id(byte[] key) throws Exception { MessageDigest d = MessageDigest.getInstance("SHA-256"); d.update("kaiwa id".getBytes()); d.update(key); return hex(d.digest()).substring(0, 16); }
  private static SecretKeySpec mix(byte[] key, String way, byte[] a, byte[] b) throws Exception { Mac m = Mac.getInstance("HmacSHA256"); m.init(new SecretKeySpec(key, "HmacSHA256")); m.update(way.getBytes()); m.update(a); m.update(b); return new SecretKeySpec(m.doFinal(), "AES"); }

  /** One connection. A thread of its own writes, so the microphone never waits for the network. */
  private final class Wire {
    final Socket s; final DataInputStream in; final OutputStream out; final SecretKeySpec kin, kout; long nin, nout; final LinkedBlockingDeque<byte[]> q = new LinkedBlockingDeque<>(); volatile boolean dead, last; final Cipher open = Cipher.getInstance("AES/GCM/NoPadding"), lock = Cipher.getInstance("AES/GCM/NoPadding"); int mics;
    Wire(Socket s, byte[] key) throws Exception {
      this.s = s; s.setSoTimeout(12000); byte[] a = new byte[16]; new SecureRandom().nextBytes(a); out = s.getOutputStream(); out.write(("GET /line?i=" + id(key) + "&n=" + hex(a) + " HTTP/1.1\r\nHost: pc\r\nConnection: Upgrade\r\nUpgrade: kaiwa\r\n\r\n").getBytes()); in = new DataInputStream(new BufferedInputStream(s.getInputStream(), 65536));
      StringBuilder h = new StringBuilder(); while (h.length() < 4000 && h.indexOf("\r\n\r\n") < 0) { int c = in.read(); if (c < 0) throw new EOFException(); h.append((char) c); } if (h.indexOf(" 403 ") > 0 && h.indexOf(" 403 ") < 12) { s.close(); throw new Refused(); } int i = h.indexOf("X-N: "); if (h.indexOf(" 101 ") < 0 || i < 0) throw new IOException("not her: " + h); byte[] b = unhex(h.substring(i + 5, i + 37)); kin = mix(key, "down", a, b); kout = mix(key, "up", a, b);
    }
    private GCMParameterSpec n(long i) { return new GCMParameterSpec(128, ByteBuffer.allocate(12).putLong(4, i).array()); }
    void put(int kind, byte[] d, boolean must) { if (dead || (!must && mics > 40)) return; byte[] f = new byte[d.length + 1]; f[0] = (byte) kind; System.arraycopy(d, 0, f, 1, d.length); if (!must) synchronized (q) { mics++; } q.add(f); } // a jam: old sound is worth nothing
    void talk() throws Exception {
      Thread t = new Thread(this::write, "line-out"); t.setPriority(Thread.MAX_PRIORITY); t.start(); put(0, ("{\"t\":\"hi\",\"name\":" + JSONObject.quote(Build.MODEL) + ",\"thin\":" + thin + "}").getBytes(StandardCharsets.UTF_8), true);
      while (!dead) { int len = in.readInt(); if (len < 17 || len > 4000000) throw new IOException("length"); byte[] f = new byte[len]; in.readFully(f); open.init(Cipher.DECRYPT_MODE, kin, n(nin++)); byte[] p = open.doFinal(f); got(p); }
    }
    private void write() { try { byte[] ping = "{\"t\":\"ping\"}".getBytes(); while (!dead) { byte[] f = q.poll(4, TimeUnit.SECONDS); if (f == null) { if (last) break; f = new byte[ping.length + 1]; System.arraycopy(ping, 0, f, 1, ping.length); } if (f[0] == 1) synchronized (q) { mics--; } lock.init(Cipher.ENCRYPT_MODE, kout, n(nout++)); byte[] c = lock.doFinal(f), o = new byte[c.length + 4]; ByteBuffer.wrap(o).putInt(c.length).put(c); out.write(o); if (last && q.isEmpty()) break; if (nout % 128 == 0) { put(0, ping, true); } } } catch (Exception e) { /* the reader notices */ } close(); }
    void finish() { last = true; }
    void close() { dead = true; try { s.close(); } catch (IOException e) { /* gone */ } }
  }

  private void got(byte[] p) throws Exception {
    Ear e = ear; if (p[0] == 1) { if (e != null) { int n = ((p[1] & 255) << 8) | (p[2] & 255); byte[] d = Arrays.copyOfRange(p, 5, p.length); e.sound(n, p[3] == 1, p[4] == 1 ? Pack.open(d) : d); } return; }
    if (p[0] == 2) { Want w = wants.get(ByteBuffer.wrap(p, 1, 4).getInt()); if (w != null) w.add(p, 5, p.length - 5); return; }
    JSONObject m = new JSONObject(new String(p, 1, p.length - 1, StandardCharsets.UTF_8)); String t = m.optString("t");
    if (t.equals("pong")) return; if (t.equals("file")) { Want w = wants.get(m.optInt("k")); if (w != null) w.head(m); return; } if (t.equals("asleep")) { net("asleep"); return; }
    if (t.equals("ok")) { JSONArray h = m.optJSONArray("homes"); LinkedHashSet<String> all = new LinkedHashSet<>(); if (h != null) for (int i = 0; i < h.length(); i++) all.add(h.getString(i)); for (String x : keep.getString("hosts", "").split(",")) if (all.size() < 6 && !x.isEmpty()) all.add(x); keep.edit().putString("hosts", String.join(",", all)).putInt("port", m.optInt("port", 47410)).apply(); net("on"); for (String f : new String[] { "/phone.html", "/phone.js", "/phone.css" }) fresh(f); }
    if (e != null) e.word(t, m);
  }

  /* ---- her pictures and pages: shown from the phone at once, looked up again in the background ---- */
  private final class Want {
    final String path; final int k; final CountDownLatch ok = new CountDownLatch(1); byte[] all; private String h; private int size = -1, n; private ByteArrayOutputStream o;
    Want(String path) { this.path = path; synchronized (Line.this) { k = ++lastCount; } }
    void head(JSONObject m) { if (m.optBoolean("no") || m.optBoolean("same")) { done(null); return; } h = m.optString("h"); size = m.optInt("size"); o = new ByteArrayOutputStream(size); if (size == 0) done(new byte[0]); }
    void add(byte[] b, int at, int len) { if (o == null) return; o.write(b, at, len); n += len; if (n >= size) { all = o.toByteArray(); try { File f = file(path), t = new File(box, f.getName() + ".part"); boolean had = f.exists(); try (FileOutputStream w = new FileOutputStream(t)) { w.write(all); } t.renameTo(f); keep.edit().putString("h" + f.getName(), h).apply(); if (had && path.startsWith("/phone.")) { pageChanged = true; Ear e = ear; if (e != null) e.word("newpage", null); } } catch (IOException e) { /* full */ } done(all); } }
    void done(byte[] b) { if (b != null) all = b; wants.remove(k); ok.countDown(); }
  }
  private File file(String path) { try { return new File(box, hex(MessageDigest.getInstance("SHA-1").digest(path.getBytes(StandardCharsets.UTF_8)))); } catch (Exception e) { throw new RuntimeException(e); } }
  private Want fresh(String path) { if (wire == null || !asked.add(path)) return null; Want w = new Want(path); wants.put(w.k, w); try { JSONObject m = new JSONObject().put("t", "get").put("k", w.k).put("p", path); File f = file(path); if (f.exists()) m.put("h", keep.getString("h" + f.getName(), "")); say(m.toString()); } catch (Exception e) { w.done(null); } return w; }
  byte[] read(String path) { // called by the web view, on a thread that may wait
    boolean now = path.contains("?now="); String p = now ? path.substring(0, path.indexOf('?')) : path; File f = file(p); if (!now && f.exists()) { fresh(p); return bytes(f); } if (!now) try (InputStream i = ctx.getAssets().open("page" + p)) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[65536]; for (int k; (k = i.read(b)) > 0; ) o.write(b, 0, k); return o.toByteArray(); } catch (IOException e) { android.util.Log.i("kaiwa", "not in the app: " + p + " " + e); }
    long end = System.currentTimeMillis() + 60000; while (System.currentTimeMillis() < end) { if (wire != null && net.equals("on")) { if (now) asked.remove(p); Want w = fresh(p); if (w == null) { if (f.exists()) return bytes(f); asked.remove(p); w = fresh(p); } if (w != null) { try { w.ok.await(60, TimeUnit.SECONDS); } catch (InterruptedException e) { return null; } if (w.all != null) return w.all; if (wire != null) return f.exists() ? bytes(f) : null; } } try { Thread.sleep(60); } catch (InterruptedException e) { return null; } } return null;
  }
  private static byte[] bytes(File f) { try (DataInputStream i = new DataInputStream(new FileInputStream(f))) { byte[] b = new byte[(int) f.length()]; i.readFully(b); return b; } catch (IOException e) { return null; } }
}
