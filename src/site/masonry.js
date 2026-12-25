export function masonry(sizes, columns, extra = 0) {
  const heights = Array(columns).fill(0);
  const lanes = Array.from({ length: columns }, () => []);
  const tallestFirst = sizes
    .map(({ width, height }, index) => ({ index, height: height / width + extra }))
    .sort((a, b) => b.height - a.height || a.index - b.index);
  for (const item of tallestFirst) {
    const lane = heights.indexOf(Math.min(...heights));
    heights[lane] += item.height;
    lanes[lane].push(item.index);
  }
  return lanes.map((lane) => lane.sort((a, b) => a - b));
}
