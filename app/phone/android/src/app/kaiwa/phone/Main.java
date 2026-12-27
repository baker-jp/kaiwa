package app.kaiwa.phone;

import android.Manifest;
import android.app.*;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.*;
import android.util.Rational;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.util.*;

/** Her on the screen. Swiped away during a call she goes on in a small window. */
public final class Main extends Activity implements Talk.Page {
  private Talk talk; private WebView web; private boolean ready, small; private int top, bottom; private final List<String> waits = new ArrayList<>();

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); talk = Talk.get(this); setVolumeControlStream(android.media.AudioManager.STREAM_VOICE_CALL); getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false); else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION); if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
    if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true); page(); talk.show(this); pair(getIntent());
  }
  private void page() {
    ready = false; web = new WebView(this); web.setBackgroundColor(0xff17151d); WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100); s.setMediaPlaybackRequiresUserGesture(false); web.setOverScrollMode(View.OVER_SCROLL_NEVER); web.setVerticalScrollBarEnabled(false); web.setOnLongClickListener(v -> true); web.setHapticFeedbackEnabled(false);
    web.addJavascriptInterface(new Door(), "Phone"); web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) { Uri u = q.getUrl(); if (!"kaiwa.app".equals(u.getHost())) return none(); String p = u.getEncodedPath() + (u.getEncodedQuery() == null ? "" : "?" + u.getEncodedQuery()); byte[] b = talk.line.read(p); if (b == null) return none(); return new WebResourceResponse(kind(u.getPath()), "utf-8", 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(b)); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) { return !"kaiwa.app".equals(q.getUrl().getHost()); }
      @Override public void onPageFinished(WebView v, String u) { ready = true; insets(); for (String j : waits) v.evaluateJavascript(j, null); waits.clear(); if (small) v.evaluateJavascript("from({t:'small',on:true})", null); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) { ((ViewGroup) v.getParent()).removeView(v); v.destroy(); page(); } return true; } // Android took her picture away to save memory: draw her again, the call goes on
    });
    web.setWebChromeClient(new WebChromeClient() { @Override public boolean onConsoleMessage(ConsoleMessage m) { android.util.Log.i("kaiwa", "page: " + m.message() + " " + m.lineNumber()); return true; } });
    web.setOnApplyWindowInsetsListener((v, i) -> { float d = getResources().getDisplayMetrics().density; if (Build.VERSION.SDK_INT >= 30) { android.graphics.Insets x = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()); top = Math.round(x.top / d); bottom = Math.round(x.bottom / d); } else { top = Math.round(i.getSystemWindowInsetTop() / d); bottom = Math.round(i.getSystemWindowInsetBottom() / d); } insets(); return i; });
    setContentView(web, new ViewGroup.LayoutParams(-1, -1)); web.loadUrl("https://kaiwa.app/phone.html");
  }
  private void insets() { if (ready) web.evaluateJavascript("document.body.style.setProperty('--top','" + top + "px');document.body.style.setProperty('--bottom','" + bottom + "px')", null); }
  private static WebResourceResponse none() { return new WebResourceResponse("text/plain", "utf-8", 404, "none", Collections.emptyMap(), new ByteArrayInputStream(new byte[0])); }
  private static String kind(String p) { int i = p.lastIndexOf('.'); switch (i < 0 ? "" : p.substring(i + 1)) { case "html": return "text/html"; case "js": return "text/javascript"; case "css": return "text/css"; case "png": return "image/png"; case "jpg": return "image/jpeg"; case "webp": return "image/webp"; case "moc3": return "application/octet-stream"; default: return "application/json"; } }

  private final class Door { // the page's buttons
    @JavascriptInterface public void call(boolean v) { talk.ui.post(() -> { if (v) begin(); else talk.end(true); }); }
    @JavascriptInterface public void mute(boolean v) { talk.ui.post(() -> talk.mute(v)); }
    @JavascriptInterface public void speaker(boolean v) { talk.ui.post(() -> talk.speaker(v)); }
    @JavascriptInterface public void send(String j) { if (j != null && j.length() < 4000) talk.line.say(j); }
    @JavascriptInterface public String state() { return talk.state(); }
  }
  private void begin() {
    List<String> l = new ArrayList<>(); if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) l.add(Manifest.permission.RECORD_AUDIO); if (Build.VERSION.SDK_INT >= 33 && !getPreferences(0).getBoolean("asked", false) && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) l.add(Manifest.permission.POST_NOTIFICATIONS);
    if (!l.isEmpty()) { getPreferences(0).edit().putBoolean("asked", true).apply(); requestPermissions(l.toArray(new String[0]), 1); return; } startForegroundService(new Intent(this, Call.class));
  }
  @Override public void onRequestPermissionsResult(int q, String[] p, int[] r) { if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) begin(); else if (!shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO) && p.length > 0) new AlertDialog.Builder(this).setMessage("電話するには、マイクを使えるようにしてください。").setPositiveButton("設定を開く", (d, w) -> startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)))).setNegativeButton("やめる", null).show(); }

  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); pair(i); }
  private void pair(Intent i) { // from the page behind the QR code
    Uri u = i == null ? null : i.getData(); if (u == null || !"kaiwa".equals(u.getScheme())) return; i.setData(null); String h = u.getQueryParameter("h"), k = u.getQueryParameter("k"); int port; try { port = Integer.parseInt(String.valueOf(u.getQueryParameter("p"))); } catch (NumberFormatException e) { return; }
    if (h == null || k == null || !h.matches("(?:10|127|192\\.168|172\\.(?:1[6-9]|2\\d|3[01])|100\\.(?:6[4-9]|[7-9]\\d|1[01]\\d|12[0-7]))(?:\\.\\d{1,3}){1,3}") || !k.matches("[\\w-]{22}")) return; // only a PC in the house or in his own private network
    if (!talk.line.paired()) { talk.line.pair(h, port, k); return; } new AlertDialog.Builder(this).setTitle("別のパソコンにつなぐ？").setMessage(h + " のKaiwaにつなぎ直します。").setPositiveButton("つなぐ", (d, w) -> talk.line.pair(h, port, k)).setNegativeButton("やめる", null).show();
  }

  /* ---- the small window ---- */
  private PictureInPictureParams shape() { PictureInPictureParams.Builder b = new PictureInPictureParams.Builder().setAspectRatio(new Rational(3, 4)).setActions(Arrays.asList(new RemoteAction(Icon.createWithResource(this, talk.muted ? R.drawable.micoff : R.drawable.mic), "ミュート", "ミュート", Call.press(this, Call.MUTE)), new RemoteAction(Icon.createWithResource(this, R.drawable.hang), "切る", "切る", Call.press(this, Call.HANG)))); if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(talk.on).setSeamlessResizeEnabled(true); return b.build(); }
  @Override public void changed() { try { setPictureInPictureParams(shape()); } catch (IllegalStateException e) { /* this phone has no small window */ } if (!talk.on && isInPictureInPictureMode()) moveTaskToBack(true); }
  @Override protected void onUserLeaveHint() { if (talk.on && Build.VERSION.SDK_INT < 31) try { enterPictureInPictureMode(shape()); } catch (IllegalStateException e) { /* the call goes on without it */ } }
  @Override public void onPictureInPictureModeChanged(boolean in, Configuration c) { small = in; js("window.from&&from({t:'small',on:" + in + "})"); }
  @Override public void onBackPressed() { if (talk.on) try { enterPictureInPictureMode(shape()); return; } catch (IllegalStateException e) { /* then away */ } moveTaskToBack(true); }

  @Override protected void onStart() { super.onStart(); talk.seen = true; talk.line.open(); web.onResume(); if (talk.line.pageChanged && !talk.on) { talk.line.pageChanged = false; web.reload(); ready = false; } talk.tell(); }
  @Override protected void onStop() { super.onStop(); talk.seen = false; web.onPause(); if (!talk.on) talk.ui.postDelayed(() -> { if (!talk.seen && !talk.on) talk.line.close(); }, 20000); }
  @Override protected void onDestroy() { talk.show(null); web.destroy(); super.onDestroy(); }
  @Override public void js(String s) { if (s.equals("newpage")) { if (!talk.on) { talk.line.pageChanged = false; ready = false; web.reload(); } return; } if (ready) web.evaluateJavascript(s, null); else if (waits.size() < 60 && !s.startsWith("lv")) waits.add(s); }
}
