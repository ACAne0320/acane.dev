// Shell plumbing for the ~ console, carried over from the old /terminal/:
// tokenizing, Tab completion, typo suggestions. Pure; no React, no DOM.

export function tokenize(input) {
  return (input.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((token) => {
    const first = token.at(0);
    if ((first === '"' || first === "'") && token.length > 1 && token.at(-1) === first) return token.slice(1, -1);
    return token;
  });
}

// Everything after the command word, as typed (for `note` and `status`,
// whose text keeps its own spacing and quotes).
export function restOf(input) {
  return input.trim().replace(/^\S+\s*/, "");
}

// Splits `--for today` style options out of the arguments.
export function parseOptions(args, names) {
  const options = {};
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    const name = args[i].startsWith("--") ? args[i].slice(2) : null;
    if (name && names.includes(name)) {
      options[name] = args[i + 1] ?? "";
      i += 1;
    } else rest.push(args[i]);
  }
  return { options, rest };
}

export function completeInput(input, candidate) {
  if (input.trim() === "" || /\s$/.test(input)) return `${input}${candidate}`;
  return `${input.slice(0, input.search(/\S+$/))}${candidate}`;
}

export function commonPrefix(values) {
  if (values.length === 0) return "";
  return values.reduce((prefix, value) => {
    let index = 0;
    while (index < prefix.length && index < value.length && prefix[index] === value[index]) index += 1;
    return prefix.slice(0, index);
  });
}

// `pool(command, argumentIndex)` lists what may come at that position.
export function getCompletions(input, pool) {
  const hasTrailingSpace = /\s$/.test(input);
  const tokens = tokenize(input);
  const argumentIndex = tokens.length === 0 ? 0 : hasTrailingSpace ? tokens.length : tokens.length - 1;
  const current = tokens.length === 0 || hasTrailingSpace ? "" : tokens.at(-1);
  const lower = current.toLowerCase();
  const candidates = [...new Set(pool(tokens[0] ?? "", argumentIndex))]
    .filter((candidate) => candidate.toLowerCase().startsWith(lower))
    .sort((a, b) => a.localeCompare(b));
  return { candidates, current, argumentIndex };
}

function levenshtein(a, b) {
  const row = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let previous = row[0];
    row[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const current = row[i];
      row[i] = a[i - 1] === b[j - 1] ? previous : Math.min(previous, row[i - 1], row[i]) + 1;
      previous = current;
    }
  }
  return row[a.length];
}

export function suggest(input, candidates) {
  const word = input.toLowerCase();
  let best = null;
  let bestDistance = 3;
  for (const candidate of candidates) {
    const distance = levenshtein(word, candidate);
    if (distance < bestDistance || (distance === bestDistance && best === null)) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return bestDistance <= Math.max(1, Math.floor(word.length / 2)) ? best : null;
}
