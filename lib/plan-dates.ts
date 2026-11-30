function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}

export function nextSevenDates(startDate: string): string[] {
  const start = parseIsoDate(startDate);
  if (!start) throw new Error("Expected a valid ISO date");
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  });
}

export function isWithinNextSevenDays(date: string, startDate: string): boolean {
  const days = nextSevenDates(startDate);
  return parseIsoDate(date) !== null && days.includes(date);
}
