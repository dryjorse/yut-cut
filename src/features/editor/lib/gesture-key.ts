let counter = 0;

/** Уникальный ключ жеста: все правки одного перетаскивания — одна запись истории. */
export const gestureKey = (prefix: string) => `${prefix}:${++counter}`;
