import { useQuery } from "@tanstack/react-query";
import { getUser, type User } from "src/api/backend";

const fetchUser = (id: number | string) => {
	return getUser(id, ["permissions"]);
};

const useUser = (id: string | number, options = {}) => {
	return useQuery<User, Error>({
		queryKey: ["user", id],
		queryFn: () => fetchUser(id),
		staleTime: 60 * 1000, // 1 minute
		...options,
	});
};

export { useUser };
