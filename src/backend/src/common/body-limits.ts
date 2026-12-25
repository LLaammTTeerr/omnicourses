const KIB = 1024;

export const JSON_BODY_LIMIT_BYTES = 100 * KIB;
export const inKiB = (bytes: number): string => `${bytes / KIB} KiB`;
