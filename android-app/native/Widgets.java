// Butler's home-screen widgets (round 5; refresh, round 6; calendar, round 8): My Day, One list and Calendar. They only
// DRAW the rows Butler's page sends (Native.widgets in PA App.html: My Day's rows come from todayPlan, the My Day page's
// own code; the calendar's days from Native.calendarData), so the widget and the app never drift apart. Never sort,
// filter or date tasks here.
// Stored in SharedPreferences "butler_widgets": data = {day, myDay: [rows], lists: {bucket id: {name, rows}},
// buckets: [{id, name}], calendar: {month, title, hijri, days: [42], rows}, ring: [reminders, see Ring]}, and list_<widget id> = the bucket a One
// list widget shows.
// A row is {h: heading} or {t: title, s: line under it, id: task id ('' for an event), late}.
package app.butler.home;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.net.Uri;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.StyleSpan;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public final class Widgets {
    static final String PREFS = "butler_widgets";
    static final String MY_DAY = "myday";
    static final String LIST = "list";
    static final String CALENDAR = "calendar";
    static final int QUICK_WIDE_DP = 250; // narrower than this, My Day's top row keeps only + and 🎤

    private Widgets() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static void save(Context c, String data) {
        prefs(c).edit().putString("data", data).remove("busy").commit();
        Digest.plan(c); // the morning and evening summary's times and words come with the rows
        Ring.plan(c); // and the reminders to ring (round 10)
    }

    // The refresh button pressed: "Bringing this up to date…" until the hidden refresh is done (HiddenRefresh), for
    // two minutes at most (offline, it waits for a connection).
    static final String REFRESH = "app.butler.home.REFRESH";
    static void busy(Context c) { prefs(c).edit().putLong("busy", System.currentTimeMillis()).apply(); }
    static void idle(Context c) { prefs(c).edit().remove("busy").apply(); }
    static boolean isBusy(Context c) { return System.currentTimeMillis() - prefs(c).getLong("busy", 0) < 120000; }

    // A widget's refresh button (MyDayWidget / ListWidget onReceive).
    static void refreshNow(Context c) {
        busy(c);
        refreshAll(c);
        HiddenRefresh.now(c);
    }

    // The last widget of one kind removed: with none of either kind left, the 15-minute refresh stops (unless the
    // morning and evening summary still needs it).
    static void lastGone(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m.getAppWidgetIds(new ComponentName(c, MyDayWidget.class)).length == 0
            && m.getAppWidgetIds(new ComponentName(c, ListWidget.class)).length == 0
            && m.getAppWidgetIds(new ComponentName(c, CalendarWidget.class)).length == 0 && !Digest.on(c)) HiddenRefresh.stop(c);
    }

    // Round 8: tasks ticked on a widget and not yet saved by Butler ({task id: title}). HiddenRefresh hands them to
    // Butler's page, which ticks them with its own code; until it answers their rows show a filled tick.
    static JSONObject ticking(Context c) {
        try { return new JSONObject(prefs(c).getString("ticks", "{}")); } catch (Exception e) { return new JSONObject(); }
    }
    static synchronized void addTick(Context c, String id, String title) {
        JSONObject t = ticking(c);
        try { t.put(id, title == null ? "" : title); } catch (Exception e) { return; }
        prefs(c).edit().putString("ticks", t.toString()).commit();
    }
    static synchronized void dropTicks(Context c, Iterable<String> ids) {
        JSONObject t = ticking(c);
        for (String id : ids) t.remove(id);
        prefs(c).edit().putString("ticks", t.toString()).commit();
    }

    // (Version 15) The last ones Butler's hidden page ticked, and when (Butler shows them done until it has read that),
    // and how often the page has been tried without an answer.
    static void ticked(Context c, java.util.List<String> ids) {
        if (ids.isEmpty()) return;
        prefs(c).edit().putString("tickedIds", new JSONArray(ids).toString()).putLong("tickedAt", System.currentTimeMillis()).commit();
    }
    static int tickTries(Context c) { return prefs(c).getInt("tickTries", 0); }
    static void setTickTries(Context c, int n) { prefs(c).edit().putInt("tickTries", n).commit(); }

    static JSONObject data(Context c) {
        try { return new JSONObject(prefs(c).getString("data", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    static String bucketOf(Context c, int widgetId) { return prefs(c).getString("list_" + widgetId, ""); }

    static void setBucket(Context c, int widgetId, String bucket) { prefs(c).edit().putString("list_" + widgetId, bucket).apply(); }

    static void forget(Context c, int widgetId) { prefs(c).edit().remove("list_" + widgetId).apply(); }

    static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    // Every widget of both kinds, drawn again with the latest rows.
    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] days = m.getAppWidgetIds(new ComponentName(c, MyDayWidget.class));
        int[] lists = m.getAppWidgetIds(new ComponentName(c, ListWidget.class));
        for (int id : days) draw(c, m, id, MY_DAY);
        for (int id : lists) draw(c, m, id, LIST);
        int[] cals = m.getAppWidgetIds(new ComponentName(c, CalendarWidget.class));
        for (int id : cals) drawCalendar(c, m, id);
        if (days.length > 0) m.notifyAppWidgetViewDataChanged(days, R.id.widget_list);
        if (lists.length > 0) m.notifyAppWidgetViewDataChanged(lists, R.id.widget_list);
        if (cals.length > 0) m.notifyAppWidgetViewDataChanged(cals, R.id.widget_list);
    }

    static void draw(Context c, AppWidgetManager m, int id, String kind) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_list);
        JSONObject d = data(c);
        boolean myDay = MY_DAY.equals(kind);
        String bucket = myDay ? "" : bucketOf(c, id);
        String title = "My Day";
        if (!myDay) {
            JSONObject lists = d.optJSONObject("lists");
            JSONObject b = lists == null || bucket.isEmpty() ? null : lists.optJSONObject(bucket);
            title = b == null ? "One list" : b.optString("name", "One list");
        }
        v.setTextViewText(R.id.widget_title, title);
        String note = isBusy(c) ? "Bringing this up to date…"
            : !d.has("day") ? "Open Butler once to fill this in"
            : !today().equals(d.optString("day")) ? "Not up to date: press ↻ (be signed in and online)" : "";
        v.setTextViewText(R.id.widget_note, note);
        v.setViewVisibility(R.id.widget_note, note.isEmpty() ? View.GONE : View.VISIBLE);

        Intent svc = new Intent(c, WidgetService.class);
        svc.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        svc.putExtra("kind", kind);
        svc.setData(Uri.parse("butler-widget://" + kind + "/" + id)); // one list per widget
        v.setRemoteAdapter(R.id.widget_list, svc);
        v.setEmptyView(R.id.widget_list, R.id.widget_empty);
        v.setTextViewText(R.id.widget_empty, myDay ? "Nothing due. Enjoy the space."
            : bucket.isEmpty() ? "Hold this widget to pick a bucket" : "Nothing open in this list");

        v.setOnClickPendingIntent(R.id.widget_head, open(c, myDay ? "view=today" : "view=tasks", id * 2));
        // My Day's top row (round 11): + task, note, event and 🎤, each opening the small quick-add window. On a narrow
        // widget only + and 🎤 stay (the window can still switch to a note or an event).
        v.setViewVisibility(R.id.widget_quick, myDay ? View.VISIBLE : View.GONE);
        if (myDay) {
            boolean narrow = m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300) < QUICK_WIDE_DP;
            v.setViewVisibility(R.id.quick_note, narrow ? View.GONE : View.VISIBLE);
            v.setViewVisibility(R.id.quick_event, narrow ? View.GONE : View.VISIBLE);
            int base = 30000 + (id % 400) * 4;
            v.setOnClickPendingIntent(R.id.quick_task, QuickAddActivity.open(c, "task", base));
            v.setOnClickPendingIntent(R.id.quick_note, QuickAddActivity.open(c, "note", base + 1));
            v.setOnClickPendingIntent(R.id.quick_event, QuickAddActivity.open(c, "event", base + 2));
            v.setOnClickPendingIntent(R.id.quick_voice, QuickAddActivity.open(c, "voice", base + 3));
        }
        Intent r = new Intent(c, myDay ? MyDayWidget.class : ListWidget.class).setAction(REFRESH);
        v.setOnClickPendingIntent(R.id.widget_refresh, PendingIntent.getBroadcast(c, id * 2, r, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        Intent tpl = new Intent(Intent.ACTION_VIEW);
        tpl.setPackage(c.getPackageName());
        v.setPendingIntentTemplate(R.id.widget_list,
            PendingIntent.getActivity(c, id * 2 + 1, tpl, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE));
        m.updateAppWidget(id, v);
    }

    // The calendar widget (round 8): the 42 days and today's things exactly as Butler sent them. Each day: its number
    // (Sundays and holidays coloured, another month faded, today on the accent), a dot under it when something's on
    // (green for a holiday), Ramadan tinted; tapping a day opens it in Butler's Calendar.
    static void drawCalendar(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_calendar);
        JSONObject d = data(c);
        JSONObject cal = d.optJSONObject("calendar");
        JSONArray days = cal == null ? null : cal.optJSONArray("days");
        v.setTextViewText(R.id.cal_month, cal == null ? "Calendar" : cal.optString("month"));
        v.setTextViewText(R.id.widget_title, cal == null ? "Butler" : cal.optString("title"));
        v.setTextViewText(R.id.cal_hijri, cal == null ? "" : cal.optString("hijri"));
        for (int i = 0; i < 42; i++) {
            int vid = c.getResources().getIdentifier("cal_" + i, "id", c.getPackageName());
            if (vid == 0) continue;
            JSONObject x = days == null ? null : days.optJSONObject(i);
            if (x == null) { v.setTextViewText(vid, ""); continue; }
            boolean today = x.optBoolean("today");
            boolean hol = x.optBoolean("hol");
            int colour = c.getColor(today ? R.color.widget_bg : hol ? R.color.cal_holiday : x.optBoolean("sun") ? R.color.widget_late : R.color.widget_text);
            if (x.optBoolean("other")) colour = (colour & 0x00FFFFFF) | 0x66000000;
            SpannableStringBuilder t = new SpannableStringBuilder(String.valueOf(x.optInt("n")));
            t.setSpan(new ForegroundColorSpan(colour), 0, t.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            if (today || hol) t.setSpan(new StyleSpan(Typeface.BOLD), 0, t.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            int at = t.length();
            t.append(x.optBoolean("ev") || x.optBoolean("task") || hol ? "\n•" : "\n ");
            t.setSpan(new ForegroundColorSpan(c.getColor(today ? R.color.widget_bg : hol ? R.color.cal_holiday : R.color.widget_accent)), at, t.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            v.setTextViewText(vid, t);
            if (today) v.setInt(vid, "setBackgroundResource", R.drawable.widget_today);
            else v.setInt(vid, "setBackgroundColor", x.optBoolean("ram") ? c.getColor(R.color.cal_ramadan) : 0);
            v.setOnClickPendingIntent(vid, open(c, "day=" + x.optString("iso"), 20000 + (id % 400) * 50 + i));
        }
        String note = isBusy(c) ? "Bringing this up to date…"
            : !d.has("day") || cal == null ? "Open Butler once to fill this in"
            : !today().equals(d.optString("day")) ? "Not up to date: press ↻ (be signed in and online)" : "";
        v.setTextViewText(R.id.widget_note, note);
        v.setViewVisibility(R.id.widget_note, note.isEmpty() ? View.GONE : View.VISIBLE);
        Intent svc = new Intent(c, WidgetService.class);
        svc.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        svc.putExtra("kind", CALENDAR);
        svc.setData(Uri.parse("butler-widget://" + CALENDAR + "/" + id));
        v.setRemoteAdapter(R.id.widget_list, svc);
        v.setEmptyView(R.id.widget_list, R.id.widget_empty);
        v.setOnClickPendingIntent(R.id.widget_head, open(c, "view=calendar", id * 2));
        v.setOnClickPendingIntent(R.id.cal_add, open(c, "event=new", 19000 + (id % 900)));
        Intent r = new Intent(c, CalendarWidget.class).setAction(REFRESH);
        v.setOnClickPendingIntent(R.id.widget_refresh, PendingIntent.getBroadcast(c, id * 2, r, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        Intent tpl = new Intent(Intent.ACTION_VIEW);
        tpl.setPackage(c.getPackageName());
        v.setPendingIntentTemplate(R.id.widget_list,
            PendingIntent.getActivity(c, id * 2 + 1, tpl, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE));
        m.updateAppWidget(id, v);
    }

    // Opens Butler at app.butler.home://open?… (Native.openLink in PA App.html).
    static PendingIntent open(Context c, String query, int code) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("app.butler.home://open?" + query));
        i.setPackage(c.getPackageName());
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
