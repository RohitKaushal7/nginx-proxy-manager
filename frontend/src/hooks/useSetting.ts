import { useQuery } from "@tanstack/react-query";
import { getSetting, type Setting } from "src/api/backend";

const fetchSetting = (id: string) => {
	return getSetting(id);
};

const useSetting = (id: string, options = {}) => {
	return useQuery<Setting, Error>({
		queryKey: ["setting", id],
		queryFn: () => fetchSetting(id),
		staleTime: 60 * 1000, // 1 minute
		...options,
	});
};

export { useSetting };
