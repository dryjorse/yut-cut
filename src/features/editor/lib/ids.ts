/** Идентификатор клипа/дорожки. crypto.randomUUID есть на localhost (secure context). */
export const newId = () => crypto.randomUUID();
