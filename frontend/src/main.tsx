import React from "react";
import ReactDOM from "react-dom/client";
import App from "src/App.tsx";
import { initLocale } from "src/locale";

import "./styles.css";

const renderApp = () => {
	ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
		<React.StrictMode>
			<App />
		</React.StrictMode>,
	);
};

// Safari on a phone only shows that something is pressed when the page listens for touches
document.addEventListener("touchstart", () => {}, { passive: true });

void initLocale().then(renderApp);
