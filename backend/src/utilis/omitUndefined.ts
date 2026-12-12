// src/utils/omitUndefined.ts
export const omitUndefined = <T extends Record<string, unknown>>(object: T) =>
    Object.fromEntries(
        Object.entries(object).filter(([, value]) => value !== undefined),
    ) as { [K in keyof T]: Exclude<T[K], undefined> };