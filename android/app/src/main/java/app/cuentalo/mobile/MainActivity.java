package app.cuentalo.mobile;

import android.graphics.Color;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private final class NativeOfflineBridge {
        @JavascriptInterface
        public void reloadApp() {
            runOnUiThread(() -> {
                if (getBridge() == null || getBridge().getWebView() == null) return;
                String target = getBridge().getServerUrl();
                if (target == null || target.trim().isEmpty()) {
                    target = getBridge().getAppUrl();
                }
                if (target != null && !target.trim().isEmpty()) {
                    getBridge().getWebView().loadUrl(target);
                }
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Match Cuéntalo dark surface to prevent white flash on launch
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#0C0C0E"));

        // Ensure cookies/session storage persist cleanly across WebView restarts
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.setBackgroundColor(Color.parseColor("#0C0C0E"));
            webView.addJavascriptInterface(new NativeOfflineBridge(), "CuentaloNative");
            CookieManager cookieManager = CookieManager.getInstance();
            cookieManager.setAcceptCookie(true);
            cookieManager.setAcceptThirdPartyCookies(webView, true);
        }

        // Navigate back inside SPA/WebView history before exiting the Android app
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView currentWebView = getBridge() != null ? getBridge().getWebView() : null;
                if (currentWebView != null && currentWebView.canGoBack()) {
                    currentWebView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });
    }
}
