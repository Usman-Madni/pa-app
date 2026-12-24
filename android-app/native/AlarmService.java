// An alarm reminder ringing (round 10, 5 Dec): Butler's chime as an alarm (so it rings on silent too) with vibration,
// and a notification that opens full screen (AlarmActivity) even on the lock screen. It stops by itself after 10
// minutes; the notification stays, and tapping it opens the task.
// Round 12 (12 Dec): a "short" one plays its sound once (the screen stays until answered), a long one on a loop; the
// sound is this phone's choice (one of its alarm sounds, or Butler's chime) and vibration can be off (Widgets' data
// "alarm", sent by Butler's page). Snooze goes when this phone's snoozes are used up.
// (24 Dec, version 15) Complete writes the tick down here and now (TickActivity.note), with no screen in between:
// Android 12 and later block one opened from a notification's button this way, and the tick was lost. Butler's own page
// then ticks it. One that asks something opens Butler straight from the button (completeButton).
package app.butler.home;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.os.VibrationEffect;
import android.os.Vibrator;
import org.json.JSONObject;

public class AlarmService extends Service {
    static final String START = "app.butler.home.ALARM_START";
    static final String STOP = "app.butler.home.ALARM_STOP";
    static final String SNOOZE = "app.butler.home.ALARM_SNOOZE";
    static final String COMPLETE = "app.butler.home.ALARM_COMPLETE";
    static final String CHANNEL = "butler_alarm";
    static final int NOTE = 7300;
    static final long LONGEST_MS = 10 * 60 * 1000L;
    static final long SHORT_MS = 8000; // a short sound plays at most this long
    static volatile JSONObject ringing = null; // what's ringing now (AlarmActivity shows it)

    private MediaPlayer player;
    private Vibrator vibrator;
    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override public IBinder onBind(Intent intent) { return null; }

    static PendingIntent action(Context c, String a, int code) {
        Intent i = new Intent(c, AlarmService.class).setAction(a);
        // a plain start (the service is already running in front while it rings; one pressed after it stopped just ends)
        return PendingIntent.getService(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // Snooze is offered while this phone's snoozes aren't used up; Complete only for a task.
    static boolean canSnooze(Context c) { JSONObject x = ringing; return x != null && Ring.canSnooze(c, x); }
    static boolean canComplete() { JSONObject x = ringing; return x != null && !x.optString("task", "").isEmpty(); }
    static String snoozeLabel(Context c) { return "Snooze " + Ring.snoozeMin(c) + " min"; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? STOP : intent.getAction();
        if (START.equals(a)) {
            try { ringing = new JSONObject(intent.getStringExtra("item")); } catch (Exception e) { ringing = new JSONObject(); }
            begin();
            return START_NOT_STICKY;
        }
        if (SNOOZE.equals(a) && ringing != null && Ring.canSnooze(this, ringing)) {
            Ring.snooze(this, ringing);
            finishUp("Snoozed: it rings again in " + Ring.snoozeMin(this) + " minutes");
            return START_NOT_STICKY;
        }
        if (COMPLETE.equals(a) && ringing != null) {
            TickActivity.note(this, ringing.optString("task", ""), ringing.optString("title", ""));
            finishUp(null);
            return START_NOT_STICKY;
        }
        if (STOP.equals(a) || SNOOZE.equals(a)) finishUp(null);
        return START_NOT_STICKY;
    }

    // What Complete does: a tick to write down (this service), or, for a task that asks something when ticked, the screen
    // itself, opened by the button (allowed, unlike one opened from here), which stops the alarm and opens Butler.
    static PendingIntent completeButton(Context c, int code) {
        Intent t = askScreen(c);
        return t == null ? action(c, COMPLETE, code) : PendingIntent.getActivity(c, code, t, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    // The screen for a task that asks something, or null for one that doesn't.
    static Intent askScreen(Context c) {
        JSONObject x = ringing;
        if (x == null || !x.optBoolean("ask")) return null;
        return new Intent(Intent.ACTION_VIEW, Uri.parse("app.butler.home://tick?id=" + Uri.encode(x.optString("task", "")) + "&ask=1"))
            .setClass(c, TickActivity.class)
            .putExtra("title", x.optString("title", ""))
            .putExtra(TickActivity.ALARM, true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    // (21 Dec, version 14) Whether to open the full screen now. Locked or dark: always (Android's full-screen
    // notification does it too). In use: Android only shows a pop-up, unless Butler may appear on top of other apps;
    // then this phone's choice (alarm "inUse": "all", "long" or "none") says which ones open over what you're doing.
    static boolean opensFull(Context c, JSONObject x) {
        PowerManager pm = c.getSystemService(PowerManager.class);
        KeyguardManager km = c.getSystemService(KeyguardManager.class);
        boolean inUse = pm != null && pm.isInteractive() && (km == null || !km.isKeyguardLocked());
        if (!inUse) return true;
        String mode = Ring.prefsOf(c).optString("inUse", "all");
        if ("none".equals(mode) || ("long".equals(mode) && "short".equals(Ring.kindOf(x)))) return false;
        return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c);
    }

    private void begin() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Alarms", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(null, null); // the service plays the sound itself
            if (nm != null) nm.createNotificationChannel(ch);
            b = new Notification.Builder(this, CHANNEL);
        } else b = new Notification.Builder(this);
        Intent full = new Intent(this, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        PendingIntent fullP = PendingIntent.getActivity(this, 7301, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String body = ringing.optString("body", "");
        b.setSmallIcon(R.drawable.ic_stat_butler)
            .setContentTitle(ringing.optString("title", "Reminder"))
            .setContentText(body)
            .setWhen(System.currentTimeMillis())
            .setShowWhen(true)
            .setCategory(Notification.CATEGORY_ALARM)
            .setOngoing(true)
            .setFullScreenIntent(fullP, true)
            .setContentIntent(fullP);
        if (canSnooze(this)) b.addAction(new Notification.Action.Builder(null, snoozeLabel(this), action(this, SNOOZE, 7302)).build());
        if (canComplete()) b.addAction(new Notification.Action.Builder(null, "Complete", completeButton(this, 7304)).build());
        b.addAction(new Notification.Action.Builder(null, "Dismiss", action(this, STOP, 7303)).build());
        Notification n = b.build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTE, n);
        } catch (Exception e) { Ring.show(this, ringing); stopSelf(); return; }
        play("short".equals(Ring.kindOf(ringing)));
        if (opensFull(this, ringing)) {
            try { startActivity(full); } catch (Exception e) { /* Android shows the full-screen notification instead */ }
        }
        handler.postDelayed(() -> finishUp("Rang for 10 minutes: tap to open it"), LONGEST_MS);
    }

    // This phone's sound (or Butler's chime), once for a short one and on a loop for a long one; vibration unless off.
    private void play(boolean once) {
        stopSound();
        JSONObject p = Ring.prefsOf(this);
        JSONObject snd = p.optJSONObject("sound");
        String uri = snd == null ? "" : snd.optString("uri", "");
        Uri chime = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.butler_ring);
        for (Uri u : uri.isEmpty() ? new Uri[] { chime } : new Uri[] { Uri.parse(uri), chime }) {
            try {
                player = new MediaPlayer();
                player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                player.setDataSource(this, u);
                player.setLooping(!once);
                player.prepare();
                player.start();
                break;
            } catch (Exception e) { if (player != null) { try { player.release(); } catch (Exception e2) { /* gone */ } } player = null; } // a sound that's gone: the chime
        }
        if (once) handler.postDelayed(this::stopSound, SHORT_MS);
        if (!p.optBoolean("vibrate", true)) return;
        try {
            vibrator = getSystemService(Vibrator.class);
            long[] pattern = { 0, 600, 600 };
            if (vibrator != null) {
                if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(once ? VibrationEffect.createWaveform(new long[] { 0, 600, 400, 600 }, -1) : VibrationEffect.createWaveform(pattern, 1));
                else vibrator.vibrate(once ? new long[] { 0, 600, 400, 600 } : pattern, once ? -1 : 1);
            }
        } catch (Exception e) { /* no vibration */ }
    }

    private void stopSound() {
        if (player != null) { try { player.stop(); player.release(); } catch (Exception e) { /* gone */ } player = null; }
        if (vibrator != null) { try { vibrator.cancel(); } catch (Exception e) { /* gone */ } vibrator = null; }
    }

    // Stopped (Dismiss, Snooze, Complete or 10 minutes on): quiet and the full screen closes; after Snooze or 10 minutes
    // a plain reminder stays to tap (note: its line), after Dismiss or Complete nothing.
    private void finishUp(String note) {
        handler.removeCallbacksAndMessages(null);
        stopSound();
        JSONObject was = ringing;
        ringing = null;
        AlarmActivity.closeAll();
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true);
        if (was != null && note != null) {
            try { JSONObject x = new JSONObject(was.toString()); x.put("body", note); Ring.show(this, x); } catch (Exception e) { /* none */ }
        }
        stopSelf();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        stopSound();
        super.onDestroy();
    }
}
