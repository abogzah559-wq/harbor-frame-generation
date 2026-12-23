/** Names and labels for t() only: the page itself is never searched for them. */
import collections from "./collections";
import roles from "./roles";
import words from "./words";

const names: Record<string, string> = { ...collections, ...roles, ...words };

export default names;
