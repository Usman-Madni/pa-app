// The phone's own voice typing (round 11), for the 🎤 beside Butler's quick-add boxes: in the app (WidgetsPlugin.listen)
// and in the widget's pop-up (QuickAddActivity). Android's speech window listens and hands back the words; Butler's page
// reads them like typing (QuickKind in PA App.html). Nothing here reads the words.
package app.butler.home;

import android.app.Activity;
import android.content.Intent;
import android.speech.RecognizerIntent;
import java.util.ArrayList;

final class Voice {
    private Voice() {}

    static Intent intent() {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Say it, like \"remind me to call Ali at 6 pm\"");
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        return i;
    }

    // The words heard, or "" (nothing heard, or the speech window was closed).
    static String text(int result, Intent data) {
        if (result != Activity.RESULT_OK || data == null) return "";
        ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        return r == null || r.isEmpty() || r.get(0) == null ? "" : r.get(0);
    }
}
