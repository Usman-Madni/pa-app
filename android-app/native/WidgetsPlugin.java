// How Butler's page hands the widgets their rows: ButlerWidgets.update({data}) stores them and redraws every widget.
// And (round 11) the 🎤 beside its quick-add boxes: ButlerWidgets.listen() opens the phone's own voice typing and
// answers {text} (Voice.java); Butler's page reads the words.
// Round 12 (12 Dec): fullScreen() says whether Android lets Butler open an alarm full screen (Android 14 asks for it),
// openFullScreen() opens Android's page to allow it, and pickSound() opens Android's own list of alarm sounds and
// answers {uri, title} ('' for none picked). Butler's page keeps what's picked and sends it with the rows.
package app.butler.home;

import android.app.NotificationManager;
import android.content.Intent;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;
import java.util.Iterator;

@CapacitorPlugin(name = "ButlerWidgets")
public class WidgetsPlugin extends Plugin {
    private static WeakReference<WidgetsPlugin> open = new WeakReference<>(null);

    @Override
    public void load() { open = new WeakReference<>(this); }

    // (24 Dec, version 15) Ticks pressed outside Butler (an alarm's Complete, a widget): Butler's page is told there's
    // news and asks. ticks: {ids: waiting, running: the hidden page is at them, done: the last ones it ticked, doneAt}.
    // takeTicks: the page does the waiting ones itself (HiddenTick.take).
    static void tell() {
        WidgetsPlugin p = open.get();
        if (p != null) p.notifyListeners("ticks", new JSObject());
    }

    @PluginMethod
    public void ticks(PluginCall call) {
        JSObject o = new JSObject();
        JSArray ids = new JSArray();
        for (Iterator<String> k = Widgets.ticking(getContext()).keys(); k.hasNext(); ) ids.put(k.next());
        o.put("ids", ids);
        o.put("running", HiddenTick.running);
        try { o.put("done", new JSArray(Widgets.prefs(getContext()).getString("tickedIds", "[]"))); } catch (Exception e) { o.put("done", new JSArray()); }
        o.put("doneAt", Widgets.prefs(getContext()).getLong("tickedAt", 0));
        call.resolve(o);
    }

    @PluginMethod
    public void takeTicks(PluginCall call) {
        JSObject o = new JSObject();
        JSArray ids = new JSArray();
        for (String id : HiddenTick.take(getContext())) ids.put(id);
        o.put("ids", ids);
        call.resolve(o);
    }

    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data", "");
        if (data == null || data.isEmpty()) { call.reject("No rows"); return; }
        Widgets.save(getContext(), data);
        Widgets.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void listen(PluginCall call) {
        try { startActivityForResult(call, Voice.intent(), "heard"); }
        catch (Exception e) { call.reject("This phone has no voice typing: type it instead"); }
    }

    @ActivityCallback
    private void heard(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject o = new JSObject();
        o.put("text", Voice.text(result.getResultCode(), result.getData()));
        call.resolve(o);
    }

    // (13 Dec, version 13) The time wheel's tick: the phone's own touch click, so it follows the system volume,
    // silent and vibrate, and the Touch sounds switch, as the phone's own clock does.
    @PluginMethod
    public void click(PluginCall call) {
        AudioManager am = getContext().getSystemService(AudioManager.class);
        if (am != null) am.playSoundEffect(AudioManager.FX_KEY_CLICK);
        call.resolve();
    }

    // (21 Dec, version 14) "Appear on top": lets an alarm open full screen over the app you're using.
    @PluginMethod
    public void overlay(PluginCall call) {
        JSObject o = new JSObject();
        o.put("allowed", Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(getContext()));
        call.resolve(o);
    }

    @PluginMethod
    public void openOverlay(PluginCall call) {
        try {
            getContext().startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            call.resolve();
        } catch (Exception e) {
            try { getContext().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); call.resolve(); }
            catch (Exception e2) { call.reject("Android didn't open its settings"); }
        }
    }

    @PluginMethod
    public void fullScreen(PluginCall call) {
        boolean allowed = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = getContext().getSystemService(NotificationManager.class);
            allowed = nm == null || nm.canUseFullScreenIntent();
        }
        JSObject o = new JSObject();
        o.put("allowed", allowed);
        call.resolve(o);
    }

    @PluginMethod
    public void openFullScreen(PluginCall call) {
        Intent i;
        if (Build.VERSION.SDK_INT >= 34) i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName()));
        else i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); call.resolve(); }
        catch (Exception e) {
            try { getContext().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); call.resolve(); }
            catch (Exception e2) { call.reject("Android didn't open its settings"); }
        }
    }

    @PluginMethod
    public void pickSound(PluginCall call) {
        Intent i = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALARM);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "Butler's alarms");
        String cur = call.getString("current", "");
        if (cur != null && !cur.isEmpty()) i.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, Uri.parse(cur));
        try { startActivityForResult(call, i, "picked"); }
        catch (Exception e) { call.reject("Android didn't open its list of sounds"); }
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject o = new JSObject();
        Uri u = result.getData() == null ? null : result.getData().getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
        if (result.getResultCode() != android.app.Activity.RESULT_OK || u == null) { o.put("uri", ""); o.put("title", ""); call.resolve(o); return; }
        String title = "Alarm sound";
        try { Ringtone r = RingtoneManager.getRingtone(getContext(), u); if (r != null) title = r.getTitle(getContext()); } catch (Exception e) { /* keep the plain name */ }
        o.put("uri", u.toString());
        o.put("title", title);
        call.resolve(o);
    }
}
