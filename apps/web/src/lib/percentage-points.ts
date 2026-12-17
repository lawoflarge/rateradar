// Use tenths of a percentage point so adjacent decimal inputs subtract exactly.
export function validPercentage(value: number) {
  return value >= 0 && value <= 100 && Number.isInteger(value * 10);
}

export function comparePercentages(before: number, after: number) {
  if (!validPercentage(before) || !validPercentage(after)) return null;

  const delta = after * 10 - before * 10;
  return {
    points: delta / 10,
    relativePercent: before === 0 ? null : (delta * 10) / before,
  };
}
