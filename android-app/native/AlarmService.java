// An alarm reminder ringing (round 10, 5 Dec): Butler's chime on a loop as an alarm (so it rings on silent too) with
// vibration, and a notification that opens full screen (AlarmActivity) even on the lock screen, with Dismiss and
// Snooze 5 min. It stops by itself after 10 minutes; the notification stays, and tapping it opens the task.
package app.butler.home;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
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
import android.os.VibrationEffect;
import android.os.Vibrator;
import org.json.JSONObject;

public class AlarmService extends Service {
    static final String START = "app.butler.home.ALARM_START";
    static final String STOP = "app.butler.home.ALARM_STOP";
    static final String SNOOZE = "app.butler.home.ALARM_SNOOZE";
    static final String CHANNEL = "butler_alarm";
    static final int NOTE = 7300;
    static final long LONGEST_MS = 10 * 60 * 1000L;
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

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? STOP : intent.getAction();
        if (START.equals(a)) {
            try { ringing = new JSONObject(intent.getStringExtra("item")); } catch (Exception e) { ringing = new JSONObject(); }
            begin();
            return START_NOT_STICKY;
        }
        if (SNOOZE.equals(a) && ringing != null) Ring.snooze(this, ringing);
        if (STOP.equals(a) || SNOOZE.equals(a)) {
            finishUp(SNOOZE.equals(a) ? "Snoozed: it rings again in 5 minutes" : null);
            return START_NOT_STICKY;
        }
        return START_NOT_STICKY;
    }

    private void begin() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Alarms", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(null, null); // the service plays the sound itself, on a loop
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
            .setContentIntent(fullP)
            .addAction(new Notification.Action.Builder(null, "Snooze 5 min", action(this, SNOOZE, 7302)).build())
            .addAction(new Notification.Action.Builder(null, "Dismiss", action(this, STOP, 7303)).build());
        Notification n = b.build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTE, n);
        } catch (Exception e) { Ring.show(this, ringing); stopSelf(); return; }
        play();
        try { startActivity(full); } catch (Exception e) { /* Android shows the full-screen notification instead */ }
        handler.postDelayed(() -> finishUp("Rang for 10 minutes: tap to open it"), LONGEST_MS);
    }

    private void play() {
        stopSound();
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            player.setDataSource(this, Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.butler_ring));
            player.setLooping(true);
            player.prepare();
            player.start();
        } catch (Exception e) { player = null; }
        try {
            vibrator = getSystemService(Vibrator.class);
            long[] pattern = { 0, 600, 600 };
            if (vibrator != null) {
                if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createWaveform(pattern, 1));
                else vibrator.vibrate(pattern, 1);
            }
        } catch (Exception e) { /* no vibration */ }
    }

    private void stopSound() {
        if (player != null) { try { player.stop(); player.release(); } catch (Exception e) { /* gone */ } player = null; }
        if (vibrator != null) { try { vibrator.cancel(); } catch (Exception e) { /* gone */ } vibrator = null; }
    }

    // Stopped (Dismiss, Snooze or 10 minutes on): quiet and the full screen closes; after Snooze or 10 minutes a plain
    // reminder stays to tap (note: its line), after Dismiss nothing.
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
