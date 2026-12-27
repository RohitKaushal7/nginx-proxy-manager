import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useAuthState } from "src/context";
import { useHealth } from "src/hooks";
import { AppShell } from "src/shell/AppShell";
import { Loading, NotBuilt, NotFound, Unhealthy } from "src/shell/Message";

const Login = lazy(() => import("src/pages/Login"));
const HostsPage = lazy(() => import("src/features/hosts/HostsPage"));

// Addresses of the previous interface
const moved = {
	"/login": "/",
	"/nginx/proxy": "/",
	"/nginx/redirection": "/",
	"/nginx/stream": "/",
	"/nginx/404": "/",
	"/users": "/settings/users",
	"/audit-log": "/logs/activity",
};

const notBuilt = ["/hosts/:type/:id", "/certificates", "/access", "/logs/*", "/settings/*", "/account"];

function Router() {
	const health = useHealth();
	const { authenticated } = useAuthState();

	if (health.isLoading) {
		return <Loading />;
	}

	if (health.isError || health.data?.status !== "OK") {
		return <Unhealthy />;
	}

	if (!health.data?.setup) {
		return (
			<BrowserRouter>
				<NotBuilt />
			</BrowserRouter>
		);
	}

	if (!authenticated) {
		return (
			<Suspense fallback={<Loading />}>
				<Login />
			</Suspense>
		);
	}

	return (
		<BrowserRouter>
			<AppShell>
				<Suspense fallback={<Loading />}>
					<Routes>
						<Route path="/" element={<HostsPage />} />
						{notBuilt.map((path) => (
							<Route key={path} path={path} element={<NotBuilt />} />
						))}
						{Object.entries(moved).map(([from, to]) => (
							<Route key={from} path={from} element={<Navigate to={to} replace />} />
						))}
						<Route path="*" element={<NotFound />} />
					</Routes>
				</Suspense>
			</AppShell>
		</BrowserRouter>
	);
}

export default Router;
