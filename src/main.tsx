import { createRoot } from "react-dom/client";
import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource-variable/pixelify-sans/wght.css";
import "./styles.css";
import { App } from "./ui/App.tsx";

createRoot(document.getElementById("root")!).render(<App />);
