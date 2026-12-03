import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../lab.css";
import { createMapLab, type MapLabApi } from "./mapLab";
import "./mapLab.css";
import { MapLabPage } from "./MapLabPage";

declare global {
  interface Window {
    /** The map lab page's handle for the browser check. Only the map lab page sets it. */
    __mapLab?: MapLabApi;
  }
}

// One lab for the life of the page: it is the view's map source, and a new source would be a new world. The clock is
// wrapped: a bare `performance.now` throws "Illegal invocation" when called on its own.
const lab = createMapLab(window.location.search, () => performance.now());
window.__mapLab = lab.api;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MapLabPage lab={lab} />
  </StrictMode>
);
