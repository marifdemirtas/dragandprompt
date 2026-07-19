// Group identifiers double as display names, except legacy numeric ids
// ("1", "2", ...) which read better with a "Group" prefix.
export const displayGroupName = (group) =>
  /^\d+$/.test(String(group)) ? `Group ${group}` : String(group);
