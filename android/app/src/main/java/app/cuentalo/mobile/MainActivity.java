package app.cuentalo.mobile;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import com.getcapacitor.BridgeActivity;
import org.json.JSONException;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final String AUTH_VAULT_PREFS = "cuentalo_auth_vault";
    private static final String KEY_ACCESS_TOKEN = "jwt_token";
    private static final String KEY_REFRESH_TOKEN = "refresh_token";
    private static final String KEY_USER_JSON = "cuentalo_session";
    private static final int MAX_TOKEN_LEN = 8192;
    private static final int MAX_USER_JSON_LEN = 524288;

    private final Object authLock = new Object();
    private String pendingGoogleAuthJson = null;

    private final class NativeBridge {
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

        @JavascriptInterface
        public boolean openGoogleAuth(String rawUrl) {
            if (rawUrl == null || rawUrl.trim().isEmpty() || rawUrl.length() > 4096) {
                return false;
            }
            final Uri uri;
            try {
                uri = Uri.parse(rawUrl.trim());
            } catch (Exception e) {
                return false;
            }

            // Strictly allow only Google's official OAuth 2.0 authorization endpoint
            if (!"https".equalsIgnoreCase(uri.getScheme())
                || !"accounts.google.com".equalsIgnoreCase(uri.getHost())
                || !"/o/oauth2/v2/auth".equals(uri.getPath())) {
                return false;
            }

            runOnUiThread(() -> {
                try {
                    CustomTabColorSchemeParams darkColors = new CustomTabColorSchemeParams.Builder()
                        .setToolbarColor(Color.parseColor("#0C0C0E"))
                        .setNavigationBarColor(Color.parseColor("#0C0C0E"))
                        .build();

                    CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder()
                        .setShowTitle(true)
                        .setDefaultColorSchemeParams(darkColors)
                        .build();
                    customTabsIntent.launchUrl(MainActivity.this, uri);
                } catch (ActivityNotFoundException ignored) {
                    try {
                        Intent fallback = new Intent(Intent.ACTION_VIEW, uri);
                        fallback.addCategory(Intent.CATEGORY_BROWSABLE);
                        startActivity(fallback);
                    } catch (ActivityNotFoundException ignoredAgain) {
                        // No browser installed
                    }
                }
            });
            return true;
        }

        @JavascriptInterface
        public String consumePendingGoogleAuth() {
            synchronized (authLock) {
                String payload = pendingGoogleAuthJson;
                pendingGoogleAuthJson = null;
                return payload != null ? payload : "";
            }
        }

        @JavascriptInterface
        public void saveSession(String accessToken, String refreshToken, String userJson) {
            SharedPreferences prefs = getSharedPreferences(AUTH_VAULT_PREFS, Context.MODE_PRIVATE);
            SharedPreferences.Editor editor = prefs.edit();

            if (accessToken != null && accessToken.length() <= MAX_TOKEN_LEN) {
                if (accessToken.isEmpty()) editor.remove(KEY_ACCESS_TOKEN);
                else editor.putString(KEY_ACCESS_TOKEN, accessToken);
            }
            if (refreshToken != null && refreshToken.length() <= MAX_TOKEN_LEN) {
                if (refreshToken.isEmpty()) editor.remove(KEY_REFRESH_TOKEN);
                else editor.putString(KEY_REFRESH_TOKEN, refreshToken);
            }
            if (userJson != null && userJson.length() <= MAX_USER_JSON_LEN) {
                if (userJson.isEmpty()) editor.remove(KEY_USER_JSON);
                else editor.putString(KEY_USER_JSON, userJson);
            }
            editor.apply();
            CookieManager.getInstance().flush();
        }

        @JavascriptInterface
        public String getSession() {
            SharedPreferences prefs = getSharedPreferences(AUTH_VAULT_PREFS, Context.MODE_PRIVATE);
            String accessToken = prefs.getString(KEY_ACCESS_TOKEN, "");
            String refreshToken = prefs.getString(KEY_REFRESH_TOKEN, "");
            String userJson = prefs.getString(KEY_USER_JSON, "");

            if ((accessToken == null || accessToken.isEmpty())
                && (refreshToken == null || refreshToken.isEmpty())) {
                return "";
            }

            try {
                JSONObject json = new JSONObject();
                json.put("accessToken", accessToken != null ? accessToken : "");
                json.put("refreshToken", refreshToken != null ? refreshToken : "");
                json.put("userJson", userJson != null ? userJson : "");
                return json.toString();
            } catch (JSONException e) {
                return "";
            }
        }

        @JavascriptInterface
        public void clearSession() {
            SharedPreferences prefs = getSharedPreferences(AUTH_VAULT_PREFS, Context.MODE_PRIVATE);
            prefs.edit().clear().apply();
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
            webView.addJavascriptInterface(new NativeBridge(), "CuentaloNative");
            CookieManager cookieManager = CookieManager.getInstance();
            cookieManager.setAcceptCookie(true);
            cookieManager.setAcceptThirdPartyCookies(webView, true);
        }

        // Handle cold-start OAuth callback deep link if Android restarted the process
        handleAuthIntent(getIntent());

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

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAuthIntent(intent);
    }

    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    private void handleAuthIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri uri = intent.getData();
        if (uri == null) return;
        if (!"cuentalo".equalsIgnoreCase(uri.getScheme()) || !"auth".equalsIgnoreCase(uri.getHost())) {
            return;
        }

        String code = uri.getQueryParameter("code");
        String state = uri.getQueryParameter("state");
        String error = uri.getQueryParameter("error");

        // Clear intent data so configuration changes never replay the one-time OAuth code
        intent.setData(null);

        if ((code == null || code.isEmpty()) && (error == null || error.isEmpty())) {
            return;
        }

        try {
            JSONObject payload = new JSONObject();
            payload.put("code", code != null ? code : "");
            payload.put("state", state != null ? state : "");
            payload.put("error", error != null ? error : "");
            synchronized (authLock) {
                pendingGoogleAuthJson = payload.toString();
            }
        } catch (JSONException ignored) {
            return;
        }

        // Notify WebView with a fixed event name (zero untrusted data interpolated into JS)
        runOnUiThread(() -> {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('cuentalo:native-google-auth'));",
                    null
                );
            }
        });
    }
}
