const MAX_PER_ROW = 6;

export function rowHeight(ratios, width, gap) {
  const sum = ratios.reduce((total, ratio) => total + ratio, 0);
  return (width - (ratios.length - 1) * gap) / sum;
}

function rowCost(ratios, { width, gap, height, minWidth }) {
  const actual = rowHeight(ratios, width, gap);
  let cost = Math.log(actual / height) ** 2;
  for (const ratio of ratios) {
    const itemWidth = ratio * actual;
    if (itemWidth < minWidth) cost += 4 * Math.log(minWidth / itemWidth) ** 2;
  }
  return cost;
}

function partition(order, ratios, fit) {
  const best = [{ cost: 0, from: -1 }];
  for (let end = 1; end <= order.length; end++) {
    best[end] = { cost: Infinity, from: -1 };
    for (let start = Math.max(0, end - MAX_PER_ROW); start < end; start++) {
      const cost = best[start].cost + rowCost(order.slice(start, end).map((index) => ratios[index]), fit);
      if (cost < best[end].cost) best[end] = { cost, from: start };
    }
  }
  const rows = [];
  for (let end = order.length; end > 0; end = best[end].from) rows.unshift(order.slice(best[end].from, end));
  return { rows, cost: best[order.length].cost };
}

export function justify(sizes, fit) {
  const ratios = sizes.map(({ width, height }) => width / height);
  const inOrder = ratios.map((_, index) => index);
  const byShape = [...inOrder].sort((a, b) => ratios[a] - ratios[b] || a - b);
  const candidates = [partition(inOrder, ratios, fit), partition(byShape, ratios, fit)];
  return candidates.reduce((a, b) => (b.cost < a.cost - 1e-9 ? b : a)).rows;
}
