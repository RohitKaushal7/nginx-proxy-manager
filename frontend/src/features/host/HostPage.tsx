import { useParams } from "react-router-dom";
import { NotFound } from "src/shell/Message";
import { DeadPage } from "./pages/DeadPage";
import { ProxyPage } from "./pages/ProxyPage";
import { RedirectPage } from "./pages/RedirectPage";
import { StreamPage } from "./pages/StreamPage";

const PAGES = { proxy: ProxyPage, redirection: RedirectPage, stream: StreamPage, dead: DeadPage };

export default function HostPage() {
	const { type = "", id = "" } = useParams();
	const Page = new Map(Object.entries(PAGES)).get(type);
	if (!Page || !/^(new|\d+)$/.test(id)) {
		return <NotFound />;
	}
	return <Page key={`${type}/${id}`} id={id === "new" ? "new" : Number(id)} />;
}
