function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function mergeDeep<T>(target: T, patch: Partial<T> & Record<string, unknown>): T {
  if (!isPlainObject(target) || !isPlainObject(patch)) {
    return patch as T;
  }

  const output: Record<string, unknown> = { ...target };

  Object.entries(patch).forEach(([key, value]) => {
    const current = output[key];

    if (Array.isArray(value)) {
      output[key] = value;
      return;
    }

    if (isPlainObject(current) && isPlainObject(value)) {
      output[key] = mergeDeep(current, value);
      return;
    }

    output[key] = value;
  });

  return output as T;
}
