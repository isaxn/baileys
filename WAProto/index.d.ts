export { proto, proto as nativeProto } from 'protococktail';
export { waproto as waProto } from './vendor/index.cjs';
export function mergeProto<T extends object, U extends object>(primary: T, secondary: U): T & Omit<U, keyof T>;
export function getProto(path: string, source?: 'auto' | 'native' | 'wa'): unknown;
