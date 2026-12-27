package app.kaiwa.phone;

import android.app.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.IBinder;

/** Keeps the call alive while he does something else on the phone. */
public final class Call extends Service {
  static final String HANG = "app.kaiwa.phone.HANG", MUTE = "app.kaiwa.phone.MUTE";
  static PendingIntent press(Context c, String what) { return PendingIntent.getService(c, what.hashCode(), new Intent(c, Call.class).setAction(what), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }
  static void note(Context c) { if (!Talk.get(c).on) return; c.getSystemService(NotificationManager.class).notify(1, build(c)); }
  private static Notification build(Context c) {
    Talk t = Talk.get(c); NotificationManager m = c.getSystemService(NotificationManager.class); if (m.getNotificationChannel("call") == null) { NotificationChannel h = new NotificationChannel("call", "通話", NotificationManager.IMPORTANCE_DEFAULT); h.setSound(null, null); h.enableVibration(false); m.createNotificationChannel(h); }
    PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, Main.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE), hang = press(c, HANG); Notification.Builder b = new Notification.Builder(c, "call").setSmallIcon(R.drawable.ring).setContentTitle(t.name()).setContentText(t.up ? "通話中" : "呼び出し中").setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).setCategory(Notification.CATEGORY_CALL).setColor(0xff2fae5a);
    if (t.up) b.setUsesChronometer(true).setWhen(t.since).setShowWhen(true); Icon mic = Icon.createWithResource(c, t.muted ? R.drawable.micoff : R.drawable.mic);
    if (Build.VERSION.SDK_INT >= 31) b.setStyle(Notification.CallStyle.forOngoingCall(new Person.Builder().setName(t.name()).setIcon(Icon.createWithResource(c, R.drawable.icon)).setImportant(true).build(), hang)); else b.addAction(new Notification.Action.Builder(mic, "切る", hang).build());
    b.addAction(new Notification.Action.Builder(mic, t.muted ? "ミュート解除" : "ミュート", press(c, MUTE)).build()); return b.build();
  }
  @Override public IBinder onBind(Intent i) { return null; }
  @Override public int onStartCommand(Intent i, int f, int id) {
    Talk t = Talk.get(this); String a = i == null ? null : i.getAction(); if (HANG.equals(a)) { t.end(true); stopSelf(); return START_NOT_STICKY; } if (MUTE.equals(a)) { t.mute(!t.muted); return START_NOT_STICKY; }
    if (Build.VERSION.SDK_INT >= 30) startForeground(1, build(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE); else startForeground(1, build(this)); if (!t.on) t.start(); return START_NOT_STICKY;
  }
  @Override public void onDestroy() { Talk t = Talk.get(this); if (t.on) t.end(true); }
}
