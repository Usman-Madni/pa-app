// A widget's tick circle pressed (round 8): app.butler.home://tick?id=<task>[&ask=1]. It has no screen and closes at
// once. A task Butler marked "ask" (ticking it asks something: a bill, rent, a log entry, a new expiry date), or any
// task while Butler is on screen, opens Butler to tick it there (open?tick=…). Any other is noted as being ticked
// (its row shows a filled tick) and handed to Butler's hidden page (HiddenTick), which ticks it with Butler's
// own code and saves it. Nothing here decides anything about the task itself.
package app.butler.home;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

public class TickActivity extends Activity {
    static final String CHANNEL = "butler_widget";

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Uri u = getIntent() == null ? null : getIntent().getData();
        String id = u == null ? null : u.getQueryParameter("id");
        if (id != null && !id.isEmpty()) {
            if ("1".equals(u.getQueryParameter("ask")) || MainActivity.onScreen) openButler(this, id);
            else {
                Widgets.addTick(this, id, getIntent().getStringExtra("title"));
                Widgets.refreshAll(this);
                HiddenTick.schedule(this);
            }
        }
        finish();
        overridePendingTransition(0, 0);
    }

    static void openButler(Context c, String id) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("app.butler.home://open?tick=" + Uri.encode(id)));
        i.setPackage(c.getPackageName());
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
    }

    // Butler couldn't tick it (signed out, or the file couldn't be read): say so; a tap opens Butler to tick it there.
    static void couldNot(Context c, String id, String title) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Widgets", NotificationManager.IMPORTANCE_DEFAULT));
            b = new Notification.Builder(c, CHANNEL);
        } else b = new Notification.Builder(c);
        int code = 7300 + (id.hashCode() & 0xff);
        b.setSmallIcon(R.drawable.ic_stat_butler)
            .setContentTitle("Not ticked yet" + (title == null || title.isEmpty() ? "" : ": " + title))
            .setContentText("Butler couldn't save it (sign in, and be online). Tap to tick it in Butler.")
            .setAutoCancel(true)
            .setContentIntent(Widgets.open(c, "tick=" + Uri.encode(id), code));
        try { nm.notify(code, b.build()); } catch (SecurityException e) { /* notifications turned off */ }
    }
}
