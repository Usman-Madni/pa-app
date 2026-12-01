// Ticking on a widget (round 8): like the hidden refresh (HiddenRefresh), but Butler's page opens able to edit
// (PA App.html?widgets&tick=<ids>, no ?readonly) and ticks the tasks pressed (Hidden.tick), with its own code, then
// saves to OneDrive and sends the new rows. A job of its own, so it never shares a page with a refresh. Ticks pressed
// while it runs wait in Widgets.ticking and go next. One Butler couldn't tick (or didn't answer about) gets a
// notification that opens Butler to tick it there. Nothing here decides anything about a task.
package app.butler.home;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import android.text.TextUtils;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.json.JSONObject;

public class HiddenTick extends HiddenRefresh {
    static final String EDIT_PAGE = "https://usman-madni.github.io/pa-app/PA%20App.html?widgets";
    static final int TICK = 1112866819;
    static volatile boolean running;
    private final List<String> ids = new ArrayList<>();
    private JSONObject titles = new JSONObject();

    // As soon as the phone is online (not while one is already running: it starts the next when it's done).
    static void schedule(Context c) {
        if (running) return;
        JobScheduler s = c.getSystemService(JobScheduler.class);
        if (s == null) return;
        s.schedule(new JobInfo.Builder(TICK, new ComponentName(c, HiddenTick.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .build());
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        titles = Widgets.ticking(this);
        ids.clear();
        for (Iterator<String> k = titles.keys(); k.hasNext(); ) ids.add(k.next());
        if (ids.isEmpty()) return false;
        running = true;
        return super.onStartJob(params);
    }

    // Android stopped it (the connection went): the ticks stay waiting and it runs again when it can.
    @Override
    public boolean onStopJob(JobParameters params) {
        super.onStopJob(params);
        running = false;
        return true;
    }

    @Override protected String page() { return EDIT_PAGE + "&tick=" + Uri.encode(TextUtils.join(",", ids)); }
    @Override protected boolean skipOnScreen() { return false; }

    @Override
    protected void ticked(String list) {
        List<String> got = new ArrayList<>();
        for (String id : list.split(",")) if (!id.isEmpty()) got.add(id);
        Widgets.dropTicks(this, got);
        ids.removeAll(got);
    }

    @Override
    protected void failed(String lines) {
        List<String> got = new ArrayList<>();
        for (String line : lines.split("\n")) {
            String[] p = line.split("\t", 2);
            if (p[0].isEmpty()) continue;
            got.add(p[0]);
            TickActivity.couldNot(this, p[0], p.length > 1 && !p[1].isEmpty() ? p[1] : titles.optString(p[0]));
        }
        Widgets.dropTicks(this, got);
        ids.removeAll(got);
    }

    // Done: any it didn't answer about (the page didn't load in time) are said so too; then the next ticks, if any.
    @Override
    protected void after() {
        for (String id : ids) TickActivity.couldNot(this, id, titles.optString(id));
        Widgets.dropTicks(this, new ArrayList<>(ids));
        ids.clear();
        running = false;
        Widgets.refreshAll(this);
        if (Widgets.ticking(this).length() > 0) schedule(this);
    }
}
