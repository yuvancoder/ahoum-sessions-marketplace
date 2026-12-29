import { GoogleOAuthProvider } from "@react-oauth/google";
import React from "react";
import ReactDOM from "react-dom/client";
import { Toaster } from "react-hot-toast";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import { ConfigProvider, useConfig } from "./context/ConfigContext";
import "./index.css";

/**
 * Wraps the app in GoogleOAuthProvider only when a Google client id is configured,
 * otherwise the Google button is hidden (see <Login />).
 */
function OAuthWrapper({ children }) {
  const { config, loading } = useConfig();
  if (loading) return null; // avoid rendering OAuth-dependent UI before config is known
  if (config?.google_enabled) {
    return <GoogleOAuthProvider clientId={config.google_client_id}>{children}</GoogleOAuthProvider>;
  }
  return children;
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <ConfigProvider>
        <AuthProvider>
          <OAuthWrapper>
            <App />
          </OAuthWrapper>
          <Toaster
            position="top-center"
            toastOptions={{
              style: { borderRadius: "12px", background: "#231E33", color: "#FCFAF6", fontSize: "14px" },
              success: { iconTheme: { primary: "#E5A44A", secondary: "#231E33" } },
            }}
          />
        </AuthProvider>
      </ConfigProvider>
    </BrowserRouter>
  </React.StrictMode>
);
