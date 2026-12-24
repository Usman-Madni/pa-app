// An alarm reminder's full screen (round 10, 5 Dec): over the lock screen, the title and when, and big buttons that
// AlarmService does: Snooze (round 12: this phone's minutes, gone once its snoozes are used up), Complete (a task:
// ticked as a widget's tick is), Dismiss; and Details opens the task or event in Butler. Built in code, in Butler's
// colours, so it needs no layout file.
package app.butler.home;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

public class AlarmActivity extends Activity {
    private static final List<WeakReference<AlarmActivity>> open = new ArrayList<>();

    static void closeAll() {
        synchronized (open) {
            for (WeakReference<AlarmActivity> w : open) { AlarmActivity a = w.get(); if (a != null) a.runOnUiThread(a::finish); }
            open.clear();
        }
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        JSONObject x = AlarmService.ringing;
        if (x == null) { finish(); return; }
        synchronized (open) { open.add(new WeakReference<>(this)); }
        float dp = getResources().getDisplayMetrics().density;
        int teal = Color.parseColor("#0f5c57");
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(teal);
        int pad = (int) (28 * dp);
        root.setPadding(pad, pad, pad, pad);
        TextView title = new TextView(this);
        title.setText(x.optString("title", "Reminder"));
        title.setTextColor(Color.WHITE);
        title.setTextSize(30);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        TextView body = new TextView(this);
        body.setText(x.optString("body", ""));
        body.setTextColor(Color.parseColor("#d7ece9"));
        body.setTextSize(18);
        body.setGravity(Gravity.CENTER);
        body.setPadding(0, (int) (12 * dp), 0, (int) (48 * dp));
        root.addView(title);
        root.addView(body);
        if (AlarmService.canSnooze(this)) root.addView(button(AlarmService.snoozeLabel(this), Color.parseColor("#1d7a73"), Color.WHITE, dp, () -> send(AlarmService.SNOOZE)));
        if (AlarmService.canComplete()) root.addView(button("Complete", Color.parseColor("#1d7a73"), Color.WHITE, dp, () -> send(AlarmService.COMPLETE)));
        root.addView(button("Dismiss", Color.WHITE, teal, dp, () -> send(AlarmService.STOP)));
        Button openIt = button("Details", Color.TRANSPARENT, Color.WHITE, dp, () -> {
            send(AlarmService.STOP);
            try { Ring.opens(this, x).send(); } catch (Exception e) { /* Butler opens next time */ }
        });
        root.addView(openIt);
        setContentView(root);
    }

    private Button button(String text, int bg, int fg, float dp, Runnable go) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(20);
        b.setTextColor(fg);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(bg);
        shape.setCornerRadius(32 * dp);
        b.setBackground(shape);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (int) (64 * dp));
        lp.topMargin = (int) (14 * dp);
        b.setLayoutParams(lp);
        b.setOnClickListener((v) -> go.run());
        return b;
    }

    private void send(String action) {
        try {
            Intent ask = action.equals(AlarmService.COMPLETE) ? AlarmService.askScreen(this) : null; // on screen already, so it may open one
            if (ask != null) startActivity(ask);
            else AlarmService.action(this, action, action.equals(AlarmService.SNOOZE) ? 7312 : action.equals(AlarmService.COMPLETE) ? 7314 : 7313).send();
        } catch (Exception e) { /* gone */ }
        finish();
    }

    @Override
    protected void onDestroy() {
        synchronized (open) { open.removeIf((w) -> w.get() == null || w.get() == this); }
        super.onDestroy();
    }
}
