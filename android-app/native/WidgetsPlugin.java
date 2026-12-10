// How Butler's page hands the widgets their rows: ButlerWidgets.update({data}) stores them and redraws every widget.
// And (round 11) the 🎤 beside its quick-add boxes: ButlerWidgets.listen() opens the phone's own voice typing and
// answers {text} (Voice.java); Butler's page reads the words.
package app.butler.home;

import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ButlerWidgets")
public class WidgetsPlugin extends Plugin {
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
}
