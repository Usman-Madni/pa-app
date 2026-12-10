// The My Day widget's quick add (round 11): the +, note, event and 🎤 on its top row open this small window over the
// home screen. It holds Butler's own page with no app around it (PA App.html?widgets&quick=<kind>: QuickPop in
// PA App.html), signed in as the app is (the same storage), which shows only the quick-add box, and reads, adds, saves
// and words the message with Butler's own code. This side only shows the page, does the phone's voice typing when the
// page asks (listen), passes sign-in renewals through Android's networking (post, as HiddenRefresh does), stores the
// widgets' new rows and closes with the page's message. Nothing here reads or decides anything about what's added.
package app.butler.home;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import org.json.JSONObject;

public class QuickAddActivity extends Activity {
    static final int LISTEN = 41;
    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;

    // The widget's buttons: kind is task, note, event or voice.
    static PendingIntent open(Context c, String kind, int code) {
        Intent i = new Intent(c, QuickAddActivity.class).setData(Uri.parse("app.butler.home://quick?kind=" + kind));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Uri u = getIntent() == null ? null : getIntent().getData();
        String kind = u == null ? null : u.getQueryParameter("kind");
        if (kind == null || !kind.matches("task|note|event|voice")) kind = "task";
        web = new WebView(this);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setUserAgentString(ws.getUserAgentString() + HiddenRefresh.AGENT);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setWebViewClient(new WebViewClient());
        web.addJavascriptInterface(new Link(), "ButlerHidden");
        setContentView(web);
        web.loadUrl(HiddenTick.EDIT_PAGE + "&quick=" + kind);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == LISTEN) heard(Voice.text(result, data));
    }

    private void heard(String text) {
        if (web != null) web.evaluateJavascript("window.Voice && Voice.heard(" + JSONObject.quote(text) + ")", null);
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        if (web != null) {
            web.removeJavascriptInterface("ButlerHidden");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    // What Butler's page calls (window.ButlerHidden; QuickPop and Voice in PA App.html).
    private class Link {
        @JavascriptInterface
        public void update(String data) {
            if (data == null || data.isEmpty()) return;
            Widgets.save(QuickAddActivity.this, data);
            main.post(() -> Widgets.refreshAll(QuickAddActivity.this));
        }

        // Closed with nothing added.
        @JavascriptInterface
        public void done() { main.post(QuickAddActivity.this::finish); }

        // Added: Butler's own words ("Added “Call Ali”: today 6:00 pm, a reminder at 6:00 pm").
        @JavascriptInterface
        public void added(String said) {
            main.post(() -> {
                Toast.makeText(getApplicationContext(), said == null || said.isEmpty() ? "Added" : said, Toast.LENGTH_LONG).show();
                finish();
            });
        }

        @JavascriptInterface
        public void listen() {
            main.post(() -> {
                try { startActivityForResult(Voice.intent(), LISTEN); }
                catch (ActivityNotFoundException e) {
                    Toast.makeText(getApplicationContext(), "This phone has no voice typing: type it instead", Toast.LENGTH_LONG).show();
                    heard("");
                }
            });
        }

        @JavascriptInterface
        public void post(String id, String url, String form) {
            new Thread(() -> {
                String[] r = HiddenRefresh.postForm(url, form);
                final String js = "window.Hidden && Hidden.posted(" + JSONObject.quote(id) + "," + r[0] + "," + JSONObject.quote(r[1]) + ")";
                main.post(() -> { if (web != null) web.evaluateJavascript(js, null); });
            }).start();
        }
    }
}
