import original, { proto as nativeProto } from 'protococktail';
import supplemental from './vendor/index.cjs';
export const waProto = supplemental.waproto;
export { nativeProto };
// Keep original codecs and enum values intact; expose missing namespace members.
export function mergeProto(primary, secondary) {
  const result = Object.assign(Object.create(null), primary);
  for (const key of Object.keys(secondary)) {
    if (['__proto__','prototype','constructor'].includes(key)) continue;
    if (!(key in result)) result[key] = secondary[key];
  }
  return result;
}
export const proto = mergeProto(nativeProto, waProto);
export function getProto(path, source = 'auto') {
  if (!['auto','native','wa'].includes(source)) throw new TypeError('Invalid proto source');
  const parts = path.split('.').filter(Boolean);
  if (parts[0] === 'proto' || parts[0] === 'waproto') parts.shift();
  const root = source === 'native' ? nativeProto : source === 'wa' ? waProto : proto;
  const resolve = base => parts.reduce((obj,key) => obj != null && Object.hasOwn(obj,key) ? obj[key] : undefined,base);
  return resolve(root) ?? (source === 'auto' ? resolve(waProto) : undefined);
}
export default original;
