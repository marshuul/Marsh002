import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { DEFAULT_ACCENT_PALETTE_ID } from "./lib/accentPalettes";
import { applyCustomColors, readStoredCustomColors } from "./lib/customColors";
import {
  applyColor,
  applySharpCorners,
  applyTheme,
  applyWorkspaceFont,
  getGuestTheme,
  readStoredColor,
  readStoredFollowAccent,
  readStoredSharpCorners,
  readStoredWorkspaceFont,
} from "./lib/preferences";
import { DEFAULT_WORKSPACE_FONT } from "./lib/workspaceFont";
import "./index.css";

// The last known look, before the saved settings arrive from the server.
applyTheme(getGuestTheme());
applyCustomColors(readStoredCustomColors());
applyColor(readStoredColor() ?? DEFAULT_ACCENT_PALETTE_ID, readStoredFollowAccent() ?? true);
applySharpCorners(readStoredSharpCorners() ?? false);
applyWorkspaceFont(readStoredWorkspaceFont() ?? DEFAULT_WORKSPACE_FONT);

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
