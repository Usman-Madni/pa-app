// Butler's reminders, rung by Butler's own Android code (round 10, 5 Dec). Butler's page works out what rings and when
// (Reminders.ringAll in PA App.html, the same list it gave the notification plugin before) and sends it with the
// widgets' rows ("ring" in Widgets' data: [{id, at, title, body, link, alarm, task, ask}]), from the open app and from the hidden
// refresh about every 15 minutes. This side only sets an alarm for each and, when one goes off, makes the notification
// then (so its time is when it rang) or, for an alarm, starts AlarmService (full screen, Butler's chime on a loop,
// Dismiss and Snooze 5 min). Tapping either opens its task or event in Butler (link). Never sort, filter or date
// reminders here. Round 12 (12 Dec): alarm is "short" (full screen, the sound once) or true (long: the sound on a loop);
// snooze follows this phone's settings (Widgets' data "alarm": snoozeMin, snoozeTimes: 0 for until dismissed).
package app.butler.home;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

public class Ring extends BroadcastReceiver {
    static final String PREFS = "butler_ring";
    static final String GO = "app.butler.home.RING";
    static final String CHANNEL = "butler-ring"; // the reminders' channel Butler has used since round 2 (its chime set on it)

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static JSONArray list(Context c) {
        try { return new JSONArray(prefs(c).getString("list", "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    static JSONObject find(Context c, int id) {
        JSONArray l = list(c);
        for (int i = 0; i < l.length(); i++) { JSONObject x = l.optJSONObject(i); if (x != null && x.optInt("id") == id) return x; }
        JSONArray s = snoozed(c);
        for (int i = 0; i < s.length(); i++) { JSONObject x = s.optJSONObject(i); if (x != null && x.optInt("id") == id) return x; }
        return null;
    }

    static JSONArray snoozed(Context c) {
        try { return new JSONArray(prefs(c).getString("snoozed", "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    private static PendingIntent pending(Context c, int id) {
        Intent i = new Intent(c, Ring.class).setAction(GO).putExtra("id", id);
        return PendingIntent.getBroadcast(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void set(AlarmManager am, long at, PendingIntent p) {
        try { am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p); }
        catch (SecurityException e) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p); }
    }

    // Butler sent a new list (Widgets.save): the old alarms go, each one still to come is set. Also after a restart.
    static void plan(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        JSONObject data = Widgets.data(c);
        JSONArray l = data.optJSONArray("ring");
        if (l == null) l = list(c); // a restart: what was sent last
        SharedPreferences p = prefs(c);
        String old = p.getString("ids", "");
        for (String s : old.split(",")) { if (!s.isEmpty()) try { am.cancel(pending(c, Integer.parseInt(s))); } catch (NumberFormatException e) { /* none */ } }
        StringBuilder ids = new StringBuilder();
        long now = System.currentTimeMillis();
        for (int i = 0; i < l.length(); i++) {
            JSONObject x = l.optJSONObject(i);
            if (x == null || x.optLong("at", 0) <= now) continue;
            set(am, x.optLong("at"), pending(c, x.optInt("id")));
            if (ids.length() > 0) ids.append(',');
            ids.append(x.optInt("id"));
        }
        JSONArray s = snoozed(c); // a snoozed alarm keeps its own time
        JSONArray keep = new JSONArray();
        for (int i = 0; i < s.length(); i++) {
            JSONObject x = s.optJSONObject(i);
            if (x == null || x.optLong("at", 0) <= now) continue;
            keep.put(x);
            set(am, x.optLong("at"), pending(c, x.optInt("id")));
            ids.append(ids.length() > 0 ? "," : "").append(x.optInt("id"));
        }
        p.edit().putString("list", l.toString()).putString("snoozed", keep.toString()).putString("ids", ids.toString()).apply();
        if (l.length() > 0) HiddenRefresh.every(c); // reminders added elsewhere reach this phone with Butler closed
    }

    // This phone's alarm settings, as Butler sent them (round 12).
    static JSONObject prefsOf(Context c) { JSONObject p = Widgets.data(c).optJSONObject("alarm"); return p == null ? new JSONObject() : p; }
    static int snoozeMin(Context c) { int m = prefsOf(c).optInt("snoozeMin", 5); return m > 0 ? m : 5; }
    // Whether it can be snoozed again (snoozes: how many times it has been so far).
    static boolean canSnooze(Context c, JSONObject x) { int most = prefsOf(c).optInt("snoozeTimes", 0); return most <= 0 || x.optInt("snoozes", 0) < most; }
    // "short" or "long" for a full-screen one, "" for a plain reminder (alarm true has always been long).
    static String kindOf(JSONObject x) { Object a = x.opt("alarm"); return "short".equals(a) ? "short" : Boolean.TRUE.equals(a) || "true".equals(String.valueOf(a)) ? "long" : ""; }

    // Snooze: the same alarm again in this phone's snooze minutes (its own number, so a new list from Butler leaves it
    // be), counting the snoozes.
    static void snooze(Context c, JSONObject x) {
        try {
            JSONObject y = new JSONObject(x.toString());
            y.put("at", System.currentTimeMillis() + snoozeMin(c) * 60 * 1000L);
            y.put("snoozes", x.optInt("snoozes", 0) + 1);
            int base = x.optInt("base", x.optInt("id"));
            y.put("base", base);
            y.put("id", (base ^ (0x5000000 + y.optInt("snoozes"))) & 0x7fffffff); // a number of its own for each snooze
            JSONArray s = snoozed(c);
            s.put(y);
            prefs(c).edit().putString("snoozed", s.toString()).apply();
            AlarmManager am = c.getSystemService(AlarmManager.class);
            if (am != null) set(am, y.optLong("at"), pending(c, y.optInt("id")));
        } catch (Exception e) { /* it rang once */ }
    }

    static PendingIntent opens(Context c, JSONObject x) { return Widgets.open(c, x.optString("link", "view=today"), 8000 + (x.optInt("id") % 100000)); }

    @Override
    public void onReceive(Context c, Intent intent) {
        if (!GO.equals(intent.getAction())) { plan(c); return; } // the phone restarted, or the app was updated
        JSONObject x = find(c, intent.getIntExtra("id", 0));
        if (x == null) return;
        if (!kindOf(x).isEmpty()) {
            Intent s = new Intent(c, AlarmService.class).setAction(AlarmService.START).putExtra("item", x.toString());
            try {
                if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s); else c.startService(s);
                return;
            } catch (Exception e) { /* Android refused: ring it as a reminder at least */ }
        }
        show(c, x);
    }

    // A reminder: made now, so the time on it is when it rang.
    static void show(Context c, JSONObject x) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            if (nm.getNotificationChannel(CHANNEL) == null) { // Butler makes it with its chime; if not yet, the same here
                NotificationChannel ch = new NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_HIGH);
                ch.setSound(Uri.parse("android.resource://" + c.getPackageName() + "/" + R.raw.butler_ring),
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
                nm.createNotificationChannel(ch);
            }
            b = new Notification.Builder(c, CHANNEL);
        } else b = new Notification.Builder(c);
        String body = x.optString("body", "");
        b.setSmallIcon(R.drawable.ic_stat_butler)
            .setContentTitle(x.optString("title", "Reminder"))
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setWhen(System.currentTimeMillis())
            .setShowWhen(true)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(opens(c, x));
        try { nm.notify(x.optInt("id"), b.build()); } catch (SecurityException e) { /* notifications turned off */ }
    }
}
