import { createContext, useContext, useEffect, useState } from "react";
import { configApi } from "../api";

/**
 * Runtime configuration from the backend (which OAuth providers / Stripe keys exist),
 * so the same frontend build works with any .env.
 */
const ConfigContext = createContext({ loading: true, config: null });

export function ConfigProvider({ children }) {
  const [state, setState] = useState({ loading: true, config: null, error: null });

  useEffect(() => {
    configApi
      .get()
      .then(({ data }) => setState({ loading: false, config: data, error: null }))
      .catch((error) => setState({ loading: false, config: null, error }));
  }, []);

  return <ConfigContext.Provider value={state}>{children}</ConfigContext.Provider>;
}

export const useConfig = () => useContext(ConfigContext);
