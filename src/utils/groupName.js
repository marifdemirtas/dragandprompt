// Group identifiers double as display names, except legacy numeric ids
// ("1", "2", ...) which read better with a prefix. Groups are presented to
// users as "examples" — each group becomes one integrated example.
export const displayGroupName = (group) =>
  /^\d+$/.test(String(group)) ? `Example ${group}` : String(group);
