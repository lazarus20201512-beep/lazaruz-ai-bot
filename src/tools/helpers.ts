/** Evaluates arithmetic without eval, using a small recursive descent parser. */
export function calculate(expression: string): number {
  const source = expression.replace(/\s+/g, "");
  let index = 0;
  const peek = (): string => source[index] ?? "";
  const parseNumber = (): number => {
    const start = index;
    while (/[0-9.]/.test(peek())) index += 1;
    if (index === start) throw new Error("expected a number");
    const value = Number(source.slice(start, index));
    if (!Number.isFinite(value)) throw new Error("bad number");
    return value;
  };
  const parseFactor = (): number => {
    if (peek() === "-") {
      index += 1;
      return -parseFactor();
    }
    if (peek() === "+") {
      index += 1;
      return parseFactor();
    }
    if (peek() === "(") {
      index += 1;
      const value = parseExpression();
      if (peek() !== ")") throw new Error("missing )");
      index += 1;
      return value;
    }
    return parseNumber();
  };
  const parsePower = (): number => {
    const base = parseFactor();
    if (peek() === "^") {
      index += 1;
      return base ** parsePower();
    }
    return base;
  };
  const parseTerm = (): number => {
    let value = parsePower();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const operator = peek();
      index += 1;
      const right = parsePower();
      if (operator === "*") value *= right;
      else if (operator === "/") value /= right;
      else value %= right;
    }
    return value;
  };
  function parseExpression(): number {
    let value = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const operator = peek();
      index += 1;
      const right = parseTerm();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }
  const result = parseExpression();
  if (index !== source.length) throw new Error("unexpected input");
  if (!Number.isFinite(result)) throw new Error("not finite");
  return result;
}

const LENGTH: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 };
const MASS: Record<string, number> = { mg: 0.000001, g: 0.001, kg: 1, t: 1000, oz: 0.0283495, lb: 0.453592 };
const VOLUME: Record<string, number> = { ml: 0.001, l: 1, cup: 0.24, pt: 0.473176, gal: 3.78541 };
const SPEED: Record<string, number> = { kmh: 1, mph: 1.609344, ms: 3.6, kn: 1.852 };

/** Converts a value between units, or throws when the units do not match. */
export function convertUnits(value: number, from: string, to: string): number {
  const source = from.toLowerCase();
  const target = to.toLowerCase();
  const toCelsius: Record<string, (input: number) => number> = {
    c: (input) => input,
    f: (input) => ((input - 32) * 5) / 9,
    k: (input) => input - 273.15,
  };
  const fromCelsius: Record<string, (input: number) => number> = {
    c: (input) => input,
    f: (input) => (input * 9) / 5 + 32,
    k: (input) => input + 273.15,
  };
  if (source in toCelsius && target in fromCelsius) {
    return fromCelsius[target]!(toCelsius[source]!(value));
  }
  for (const table of [LENGTH, MASS, VOLUME, SPEED]) {
    if (source in table && target in table) {
      return (value * table[source]!) / table[target]!;
    }
  }
  throw new Error("unsupported units");
}
