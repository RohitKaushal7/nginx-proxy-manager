import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { renewCertificate } from "src/api/backend";

export interface Renewal {
	state: "busy" | "done" | "failed";
	error?: string;
}

/** Renewals this page asked for. They can take minutes, so they go on when the panel is closed. */
export const useRenewals = () => {
	const queryClient = useQueryClient();
	const [renewals, setRenewals] = useState<Record<number, Renewal>>({});
	const note = (id: number, renewal: Renewal) => setRenewals((known) => ({ ...known, [id]: renewal }));

	const renew = async (id: number) => {
		note(id, { state: "busy" });
		try {
			await renewCertificate(id);
			await queryClient.invalidateQueries({ queryKey: ["certificates"] });
			note(id, { state: "done" });
		} catch (error) {
			note(id, { state: "failed", error: (error as Error).message });
		} finally {
			queryClient.invalidateQueries({ queryKey: ["audit-logs"] });
		}
	};

	return { renewals, renew };
};
