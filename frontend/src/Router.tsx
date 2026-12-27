import { type ComponentType, lazy, Suspense, useState } from "react";
import {
	BrowserRouter,
	createBrowserRouter,
	Navigate,
	Outlet,
	type RouteObject,
	RouterProvider,
	ScrollRestoration,
} from "react-router-dom";
import { useAuthState } from "src/context";
import { useHealth } from "src/hooks";
import { AppShell } from "src/shell/AppShell";
import { Loading, NotBuilt, NotFound, Unhealthy } from "src/shell/Message";

const Login = lazy(() => import("src/pages/Login"));

/** The page is downloaded before the address changes, so there is no loading screen in between */
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await load()).default });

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

const notBuilt = ["/logs/*", "/settings/*", "/account"];

const routes: RouteObject[] = [
	{
		element: (
			<AppShell>
				<Outlet />
				<ScrollRestoration />
			</AppShell>
		),
		hydrateFallbackElement: <Loading />,
		children: [
			{ path: "/", lazy: page(() => import("src/features/hosts/HostsPage")) },
			{ path: "/hosts/:type/:id", lazy: page(() => import("src/features/host/HostPage")) },
			{ path: "/certificates/:id?", lazy: page(() => import("src/features/certificates/CertificatesPage")) },
			{ path: "/access/:id?", lazy: page(() => import("src/features/access/AccessPage")) },
			...notBuilt.map((path) => ({ path, element: <NotBuilt /> })),
			...Object.entries(moved).map(([path, to]) => ({ path, element: <Navigate to={to} replace /> })),
			{ path: "*", element: <NotFound /> },
		],
	},
];

function Pages() {
	const [router] = useState(() => createBrowserRouter(routes));
	return <RouterProvider router={router} />;
}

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

	return <Pages />;
}

export default Router;
