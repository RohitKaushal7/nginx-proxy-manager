import { type ComponentType, lazy, Suspense, useEffect, useState } from "react";
import {
	createBrowserRouter,
	Navigate,
	Outlet,
	type RouteObject,
	RouterProvider,
	ScrollRestoration,
} from "react-router-dom";
import { useAuthState } from "src/context";
import { useHealth } from "src/hooks";
import { loadNewVersion } from "src/modules/afterUpdate";
import { AppShell } from "src/shell/AppShell";
import { Loading, NotFound, Unhealthy } from "src/shell/Message";
import { SignOut } from "src/shell/SignOut";

const Login = lazy(() => import("src/features/sign-in/Login"));
const Setup = lazy(() => import("src/features/sign-in/Setup"));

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
			{ path: "/logs", element: <Navigate to="/logs/traffic" replace /> },
			{ path: "/logs/traffic/:source?", lazy: page(() => import("src/features/logs/TrafficPage")) },
			{ path: "/logs/activity/:id?", lazy: page(() => import("src/features/logs/ActivityPage")) },
			{ path: "/settings", element: <Navigate to="/settings/users" replace /> },
			{ path: "/settings/users/:id?", lazy: page(() => import("src/features/settings/UsersPage")) },
			{ path: "/settings/default-site", lazy: page(() => import("src/features/settings/DefaultSitePage")) },
			{ path: "/sign-out", element: <SignOut /> },
			{ path: "/account", lazy: page(() => import("src/features/account/AccountPage")) },
			...Object.entries(moved).map(([path, to]) => ({ path, element: <Navigate to={to} replace /> })),
			{ path: "*", element: <NotFound /> },
		],
	},
];

function Pages() {
	const [router] = useState(() => createBrowserRouter(routes));

	useEffect(() => {
		// A page that can't be downloaded any more. Goes on to where someone was going.
		const onGone = () => {
			const next = router.state.navigation.location;
			void loadNewVersion(next && new URL(router.createHref(next), window.location.origin).href);
		};
		window.addEventListener("vite:preloadError", onGone);
		return () => window.removeEventListener("vite:preloadError", onGone);
	}, [router]);

	return <RouterProvider router={router} />;
}

function Router() {
	const health = useHealth();
	const { authenticated } = useAuthState();

	if (health.isLoading) {
		return <Loading />;
	}

	// Once there is a page it stays, with what was typed into it. The shell says that the server is gone.
	if (health.data?.status !== "OK") {
		return <Unhealthy />;
	}

	if (!health.data?.setup) {
		return (
			<Suspense fallback={<Loading />}>
				<Setup />
			</Suspense>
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
