import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Overview } from "./feature/overview/OverviewPage";
import { initAppStorage } from "./app-storage";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("#root element not found");
}

initAppStorage().then(() => {
  createRoot(rootElement).render(<StrictMode>{location.pathname === "/overview" ? <Overview /> : <App />}</StrictMode>);
});
