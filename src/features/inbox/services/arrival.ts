type Summary = {
  id: string;
  unreadCount: number;
  lastInboundAt: string | null;
};
export function newArrivals<T extends Summary>(
  previous: Summary[] | undefined,
  current: T[],
) {
  if (!previous) return [];
  const known = new Map(previous.map((row) => [row.id, row]));
  return current.filter((row) => {
    if (!row.lastInboundAt) return false;
    const old = known.get(row.id);
    return (
      (!old && row.unreadCount > 0) ||
      (old && !old.lastInboundAt) ||
      Date.parse(row.lastInboundAt) > Date.parse(old?.lastInboundAt ?? "") ||
      (row.lastInboundAt === old?.lastInboundAt &&
        row.unreadCount > old.unreadCount)
    );
  });
}
