/** Names and labels for t() only: the page itself is never searched for them. */
import roles from "./roles";
import words from "./words";

const names: Record<string, string> = { ...roles, ...words };

export default names;
