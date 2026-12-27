package app.kaiwa.phone;

import android.content.Context;
import android.content.Intent;
import android.media.*;
import android.media.audiofx.*;
import android.os.*;
import java.util.*;
import org.json.JSONObject;

/** One call with her: microphone, her voice, and what the screen has to know. Lives as long as the app, with or without a screen. */
final class Talk implements Line.Ear {
  interface Page { void js(String s); void changed(); }
  private static Talk it;
  static synchronized Talk get(Context c) { if (it == null) it = new Talk(c.getApplicationContext()); return it; }

  final Context ctx; final Line line; final Handler ui = new Handler(Looper.getMainLooper()); private final AudioManager am;
  volatile boolean on, up, muted, loud = true, seen; volatile long since; private volatile Page page; private final Map<String, String> last = new LinkedHashMap<>(); private String name = "Kaiwa";
  private Voice voice; private Mic mic; private PowerManager.WakeLock awake, near; private android.net.wifi.WifiManager.WifiLock wifi; private Object modes, focus; private int oldMode;
  private final AudioDeviceCallback plugs = new AudioDeviceCallback() { @Override public void onAudioDevicesAdded(AudioDeviceInfo[] l) { for (AudioDeviceInfo d : l) if (d.isSink() && headset(d.getType())) { loud = false; } route(); tell(); } @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] l) { for (AudioDeviceInfo d : l) if (d.isSink() && headset(d.getType())) loud = true; route(); tell(); } };

  private Talk(Context c) { ctx = c; am = c.getSystemService(AudioManager.class); line = Line.get(c); line.ear = this; }
  String name() { return name; }

  /* ---- the screen ---- */
  void show(Page p) { page = p; }
  String state() { StringBuilder s = new StringBuilder("{\"l\":[{\"t\":\"net\",\"s\":\"" + line.net + "\"}"); synchronized (last) { for (String m : last.values()) s.append(',').append(m); } return s.append(',').append(callState()).append("]}").toString(); }
  private String callState() { return "{\"t\":\"call\",\"on\":" + on + ",\"up\":" + up + ",\"since\":" + since + ",\"muted\":" + muted + ",\"loud\":" + loud + "}"; }
  void js(String s) { ui.post(() -> { Page p = page; if (p != null) p.js(s); }); }
  void from(String json) { js("window.from&&from(" + json + ")"); }
  void tell() { from(callState()); ui.post(() -> { Page p = page; if (p != null) p.changed(); if (on) Call.note(ctx); }); }

  /* ---- what comes over the line ---- */
  @Override public void net(String s) { from("{\"t\":\"net\",\"s\":\"" + s + "\"}"); }
  @Override public void word(String t, JSONObject m) {
    Voice v = voice;
    switch (t) {
      case "ok": if (on && !(up && m.optBoolean("again"))) line.say("{\"t\":\"call\",\"on\":true}"); if (!on && m.optBoolean("again")) line.say("{\"t\":\"call\",\"on\":false}"); return;
      case "up": ui.post(() -> { if (!on) { line.say("{\"t\":\"call\",\"on\":false}"); return; } if (up) return; up = true; since = System.currentTimeMillis(); tell(); }); return;
      case "hang": ui.post(() -> { if (on && up) end(false); }); return;
      case "piece": if (v != null) v.piece(m); from(m.toString()); return;
      case "last": if (v != null) v.last(m.optInt("id")); return;
      case "stop": if (v != null) v.stop(m.optInt("id")); return;
      case "duck": if (v != null) v.duck = m.optBoolean("on"); return;
      case "bell": case "ding": if (v != null) v.bell = 0; return;
      case "newpage": js("newpage"); return;
      case "cfg": { JSONObject c = m.optJSONObject("cfg"), k = c == null ? null : c.optJSONObject("card"); if (k != null && !k.optString("name").isEmpty()) name = k.optString("name"); break; }
      case "phase": case "rest": case "wear": case "hold": case "her": case "you": case "partial": case "show": break;
      default: return;
    }
    if (t.equals("cfg") || t.equals("phase") || t.equals("rest") || t.equals("wear")) synchronized (last) { try { JSONObject o = last.containsKey(t) && t.equals("cfg") ? new JSONObject(last.get(t)) : null; if (o != null) { JSONObject a = o.getJSONObject("cfg"), b = m.getJSONObject("cfg"); for (Iterator<String> i = b.keys(); i.hasNext(); ) { String x = i.next(); a.put(x, b.get(x)); } last.put(t, o.toString()); } else last.put(t, m.toString()); } catch (Exception e) { last.put(t, m.toString()); } }
    from(m.toString());
  }
  @Override public void sound(int n, boolean end, byte[] pcm) { Voice v = voice; if (v != null) v.sound(n, end, pcm); }

  /* ---- the call; all of this on the main thread ---- */
  void start() {
    if (on) return; on = true; up = false; muted = false; since = 0; loud = true; for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) if (headset(d.getType())) loud = false;
    oldMode = am.getMode(); am.setMode(AudioManager.MODE_IN_COMMUNICATION); AudioAttributes a = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build(); AudioFocusRequest f = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(a).setOnAudioFocusChangeListener(x -> { /* he may watch something while they talk */ }).build(); am.requestAudioFocus(f); focus = f;
    PowerManager pm = ctx.getSystemService(PowerManager.class); awake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kaiwa:call"); awake.acquire(12 * 3600 * 1000L); if (pm.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) near = pm.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "kaiwa:ear");
    wifi = ctx.getSystemService(android.net.wifi.WifiManager.class).createWifiLock(Build.VERSION.SDK_INT >= 29 ? android.net.wifi.WifiManager.WIFI_MODE_FULL_LOW_LATENCY : android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF, "kaiwa:call"); wifi.setReferenceCounted(false); wifi.acquire();
    am.registerAudioDeviceCallback(plugs, ui); if (Build.VERSION.SDK_INT >= 31) { AudioManager.OnModeChangedListener l = m -> { if (m == AudioManager.MODE_IN_CALL) end(true); }; am.addOnModeChangedListener(ctx.getMainExecutor(), l); modes = l; } // a real phone call is answered: she hangs up
    voice = new Voice(a); voice.start(); mic = new Mic(); mic.start(); route(); line.open(); if (line.net.equals("on")) line.say("{\"t\":\"call\",\"on\":true}"); tell();
    ui.postDelayed(late, 45000);
  }
  private final Runnable late = () -> { if (on && !up) end(true); };
  void end(boolean mine) {
    if (!on) return; on = false; up = false; ui.removeCallbacks(late); if (mine) line.say("{\"t\":\"call\",\"on\":false}"); Voice v = voice; Mic m = mic; voice = null; mic = null; if (m != null) m.end(); if (v != null) v.end();
    am.unregisterAudioDeviceCallback(plugs); if (Build.VERSION.SDK_INT >= 31) { am.clearCommunicationDevice(); if (modes != null) am.removeOnModeChangedListener((AudioManager.OnModeChangedListener) modes); } else { am.setSpeakerphoneOn(false); if (am.isBluetoothScoOn()) { am.setBluetoothScoOn(false); am.stopBluetoothSco(); } } modes = null; am.setMode(oldMode == AudioManager.MODE_IN_COMMUNICATION ? AudioManager.MODE_NORMAL : oldMode); if (focus != null) am.abandonAudioFocusRequest((AudioFocusRequest) focus);
    if (near != null && near.isHeld()) near.release(); if (awake != null && awake.isHeld()) awake.release(); if (wifi != null && wifi.isHeld()) wifi.release(); ctx.stopService(new Intent(ctx, Call.class)); tell(); if (!seen) ui.postDelayed(() -> { if (!on && !seen) line.close(); }, 1500);
  }
  void mute(boolean v) { muted = v; tell(); }
  void speaker(boolean v) { loud = v; route(); tell(); }
  private static boolean headset(int t) { return t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_USB_HEADSET || t == 26 /* BLE headset */; }
  private void route() { // loudspeaker like a video call; earphones when he has some in; else held to the ear
    if (!on) return; if (Build.VERSION.SDK_INT >= 31) { AudioDeviceInfo ear = null, set = null, spk = null; for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) { if (headset(d.getType())) set = d; else if (d.getType() == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) ear = d; else if (d.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) spk = d; } AudioDeviceInfo to = loud ? spk : set != null ? set : ear; if (to != null) am.setCommunicationDevice(to); held(!loud && set == null && ear != null); }
    else { boolean bt = false, wire = false; for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) { if (d.getType() == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) bt = true; else if (headset(d.getType())) wire = true; } if (!loud && bt) { am.startBluetoothSco(); am.setBluetoothScoOn(true); } else if (am.isBluetoothScoOn()) { am.setBluetoothScoOn(false); am.stopBluetoothSco(); } am.setSpeakerphoneOn(loud); held(!loud && !bt && !wire); }
  }
  private void held(boolean v) { if (near == null) return; if (v && !near.isHeld()) near.acquire(12 * 3600 * 1000L); else if (!v && near.isHeld()) near.release(); }

  /* ---- his voice ---- */
  private final class Mic extends Thread {
    private volatile boolean go = true; void end() { go = false; }
    @Override public void run() {
      android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_URGENT_AUDIO); AudioRecord r = null; List<AudioEffect> fx = new ArrayList<>();
      try {
        int min = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT); r = new AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, 16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, 6400)); int s = r.getAudioSessionId();
        if (AcousticEchoCanceler.isAvailable()) fx.add(AcousticEchoCanceler.create(s)); if (NoiseSuppressor.isAvailable()) fx.add(NoiseSuppressor.create(s)); if (AutomaticGainControl.isAvailable()) fx.add(AutomaticGainControl.create(s)); for (AudioEffect e : fx) if (e != null) e.setEnabled(true);
        r.startRecording(); short[] b = new short[512]; Pack p = new Pack(); while (go) { int n = 0; while (n < 512 && go) { int k = r.read(b, n, 512 - n); if (k <= 0) throw new IllegalStateException("mic " + k); n += k; } if (!up || !go) continue; if (muted) Arrays.fill(b, (short) 0); if (line.thin) line.mic(p.close(b, 512)); else { byte[] o = new byte[1025]; for (int i = 0; i < 512; i++) { o[1 + i * 2] = (byte) b[i]; o[2 + i * 2] = (byte) (b[i] >> 8); } line.mic(o); } }
      } catch (Exception e) { android.util.Log.e("kaiwa", "mic", e); } finally { for (AudioEffect e : fx) if (e != null) e.release(); if (r != null) r.release(); }
    }
  }

  /* ---- her voice: one sound that never stops during a call, so her first word needs no start-up ---- */
  private static final class Bit { int id, n; boolean react, first, last; String text; short[] d; int at; }
  private final class Voice extends Thread {
    private static final int B = 480; private final AudioAttributes a; private volatile boolean go = true; volatile boolean duck; volatile int bell = -1; private final ArrayDeque<Bit> q = new ArrayDeque<>(); private final Set<Integer> dead = new HashSet<>(); private Bit head; private int had = -1; private float gain = 1; private int ring;
    Voice(AudioAttributes a) { this.a = a; }
    void end() { go = false; }
    void piece(JSONObject m) { synchronized (q) { head = new Bit(); head.n = m.optInt("n"); head.id = m.optInt("id"); head.react = m.optBoolean("react"); head.text = m.optString("text"); head.first = true; if (!head.react) { int id = head.id; q.removeIf(b -> !b.react && b.id != id); had = id; } } }
    void sound(int n, boolean end, byte[] p) { synchronized (q) { if (head == null || head.n != n || (!head.react && dead.contains(head.id))) return; Bit b = new Bit(); b.id = head.id; b.n = n; b.react = head.react; b.text = head.text; b.first = head.first; head.first = false; b.d = new short[p.length / 2]; for (int i = 0; i < b.d.length; i++) b.d[i] = (short) ((p[i * 2] & 255) | (p[i * 2 + 1] << 8)); q.add(b); } }
    void last(int id) { synchronized (q) { if (dead.contains(id)) return; if (had == id) { Bit b = new Bit(); b.id = id; b.last = true; q.add(b); return; } } ui.postDelayed(() -> over(id), 1500); }
    void stop(int id) { synchronized (q) { dead.add(id); q.removeIf(b -> !b.react && b.id == id); duck = false; } }
    private void over(int id) { line.say("{\"t\":\"over\",\"id\":" + id + "}"); }
    @Override public void run() {
      android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_URGENT_AUDIO); AudioFormat f = new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(24000).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build(); int min = AudioTrack.getMinBufferSize(24000, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
      AudioTrack t = new AudioTrack.Builder().setAudioAttributes(a).setAudioFormat(f).setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY).setBufferSizeInBytes(Math.max(min, B * 2 * 4)).build(); long lag = t.getBufferSizeInFrames() / 24 + 20; short[] o = new short[B]; float shown = 0; int skip = 0; t.play();
      while (go) {
        Arrays.fill(o, (short) 0); int n = 0;
        synchronized (q) {
          while (n < B && !q.isEmpty()) { Bit b = q.peek(); if (b.last) { q.poll(); int id = b.id; ui.postDelayed(() -> over(id), lag); continue; } if (b.first && b.at == 0 && !b.react && !b.text.isEmpty()) { b.first = false; Bit x = b; ui.postDelayed(() -> { synchronized (q) { if (dead.contains(x.id)) return; } try { line.say(new JSONObject().put("t", "heard").put("id", x.id).put("text", x.text).toString()); } catch (Exception e) { /* cannot happen */ } }, lag + 120); } int k = Math.min(B - n, b.d.length - b.at); System.arraycopy(b.d, b.at, o, n, k); b.at += k; n += k; if (b.at >= b.d.length) q.poll(); }
        }
        boolean talks = n > 0; double s = 0; float to = duck ? .25f : 1; for (int i = 0; i < n; i++) { gain += (to - gain) * .002f; s += (double) o[i] * o[i]; o[i] = (short) (o[i] * gain); }
        if (!talks && on && !up) for (int i = 0; i < B; i++, ring++) { double x = ring % 60000 / 24000.0, v = 0; for (int k = 0; k < 2; k++) { double y = x - k * .34; if (y > 0) v += Math.sin(6.28318 * (k == 0 ? 659.3 : 784) * y) * Math.exp(-y * 4.5) * Math.min(1, y * 300); } o[i] = (short) (v * 4200); } // it rings until she picks up
        int c = bell; if (c >= 0) { for (int i = 0; i < B; i++, c++) { double y = c / 24000.0; o[i] = (short) Math.max(-32768, Math.min(32767, o[i] + Math.sin(6.28318 * 880 * y) * Math.exp(-y * 5) * 5000)); } bell = c > 24000 ? -1 : c; }
        t.write(o, 0, B); float lv = talks ? (float) Math.min(1, Math.max(0, Math.sqrt(s / B) / 32768 * 7 - .06)) : 0; if (seen && (lv > 0 || shown > 0) && (skip++ & 1) == 0) { shown = lv; String j = "lv(" + String.format(Locale.US, "%.2f", lv) + ")"; ui.postDelayed(() -> { Page p = page; if (p != null) p.js(j); }, lag - 20); }
      }
      t.stop(); t.release(); js("window.lv&&lv(0)");
    }
  }
}
