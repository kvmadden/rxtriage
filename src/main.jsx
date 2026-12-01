import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import TriageBoard from "./TriageBoard.jsx";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <TriageBoard mode="empty" />
  </StrictMode>
);
