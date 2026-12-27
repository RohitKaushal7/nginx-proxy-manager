import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Direction } from "radix-ui";
import { lazy, Suspense } from "react";
import { RawIntlProvider } from "react-intl";
import { AuthProvider, LocaleProvider, ThemeProvider } from "src/context";
import { getLocale, intl, isRTLLocale } from "src/locale";
import Router from "src/Router.tsx";

const Devtools = import.meta.env.DEV
	? lazy(() => import("@tanstack/react-query-devtools").then((m) => ({ default: m.ReactQueryDevtools })))
	: null;

// Create a client
const queryClient = new QueryClient();

function App() {
	return (
		<RawIntlProvider value={intl}>
			<LocaleProvider>
				<ThemeProvider>
					<QueryClientProvider client={queryClient}>
						<AuthProvider>
							<Direction.Provider dir={isRTLLocale(getLocale()) ? "rtl" : "ltr"}>
								<Router />
							</Direction.Provider>
						</AuthProvider>
						{Devtools ? (
							<Suspense>
								{/* On a phone the button would be on top of the tabs */}
								<div className="max-md:hidden">
									<Devtools buttonPosition="bottom-left" />
								</div>
							</Suspense>
						) : null}
					</QueryClientProvider>
				</ThemeProvider>
			</LocaleProvider>
		</RawIntlProvider>
	);
}

export default App;
