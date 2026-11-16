import React from "react";
import { createRoot } from "react-dom/client";
import { RobotShowcase } from "./widget/RobotShowcase";
import { PrernovaWidget } from "./widget/PrernovaWidget";

const AppDev: React.FC = () => {
  const urlParams = new URLSearchParams(window.location.search);
  const isOpenParam = urlParams.get("open") === "1" || urlParams.get("open") === "true";

  return (
    <>
      {/* Background Showcase & Specifications */}
      <RobotShowcase />

      {/* Floating Prernova Widget (bottom-right launcher & panel) */}
      <PrernovaWidget defaultOpen={isOpenParam} />
    </>
  );
};

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <AppDev />
    </React.StrictMode>
  );
}
