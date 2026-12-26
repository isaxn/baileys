"use strict";

// Inspect namespace metadata without executing codec functions or touching the transport.
function createProtoInspector(native, wa) {
  const roots = {native,wa};
  const indexes = {};
  const isCodec = value => typeof value === "function" && typeof value.encode === "function" && typeof value.decode === "function";
  const isEnum = value => value && typeof value === "object" && Object.keys(value).length > 0 && Object.keys(value).every(k=>typeof value[k]==="number" || /^\d+$/.test(k));
  function index(source) {
    if (indexes[source]) return indexes[source];
    const map = new Map();
    function walk(obj,prefix,ancestors,depth) {
      if (!obj || depth>12 || ancestors.has(obj)) return;
      const next = new Set(ancestors).add(obj);
      for (const key of Object.keys(obj)) {
        if (!/^[A-Z][A-Za-z0-9_]*$/.test(key)) continue;
        const holder = Object.getOwnPropertyDescriptor(obj,key);
        const value = holder?.value;
        if (!value || !["object","function"].includes(typeof value)) continue;
        const path = prefix ? prefix+"."+key : key;
        if (isCodec(value)) {map.set(path,{value,kind:"message"});walk(value,path,next,depth+1);}
        else if (isEnum(value)) map.set(path,{value,kind:"enum"});
        else walk(value,path,next,depth+1);
      }
    }
    walk(roots[source],"",new Set(),0);
    return indexes[source]=map;
  }
  function sourceList(source) {
    if (source==="auto") return ["native","wa"];
    if (!Object.hasOwn(roots,source)) throw new TypeError("Invalid provider");
    return [source];
  }
  function get(path,source="auto") {
    path=String(path).replace(/^(?:proto|waproto)\./,"");
    for (const provider of sourceList(source)) {
      const item=index(provider).get(path);
      if(item)return {...item,path,provider};
    }
    return null;
  }
  function list({source="auto",query="",limit=100}={}) {
    if(!Number.isInteger(limit)||limit<0||limit>20000)throw new TypeError("Invalid limit (0–20000)");
    const found=new Map();const q=String(query).toLowerCase();
    for(const p of sourceList(source))for(const [name,item] of index(p)){
      if(!name.toLowerCase().includes(q))continue;
      if(found.has(name))found.get(name).providers.push(p);
      else found.set(name,{path:name,kind:item.kind,providers:[p]});
    }
    return [...found.values()].sort((a,b)=>a.path.localeCompare(b.path)).slice(0,limit);
  }
  function inspect(path,source="auto") {
    const item=get(path,source);if(!item)return null;
    const {value,kind,provider}=item;
    return {path:item.path,kind,provider,providers:["native","wa"].filter(p=>index(p).has(item.path)),
      fields:kind==="message"?Object.keys(value.prototype||{}).filter(k=>!k.startsWith("$")&&typeof value.prototype[k]!=="function"):[],
      methods:kind==="message"?["create","encode","decode","fromObject","toObject","verify"].filter(k=>typeof value[k]==="function"):[],
      values:kind==="enum"?Object.fromEntries(Object.entries(value).filter(([,v])=>typeof v==="number")):undefined};
  }
  function compare(path,limit=100) {
    if(!Number.isInteger(limit)||limit<0||limit>20000)throw new TypeError("Invalid limit (0–20000)");
    if(path) {
      const a=inspect(path,"native"),b=inspect(path,"wa");
      const af=a?.fields||[],bf=b?.fields||[];
      return {path,native:a,wa:b,onlyNative:af.filter(k=>!bf.includes(k)),onlyWa:bf.filter(k=>!af.includes(k))};
    }
    const a=[...index("native").keys()], b=[...index("wa").keys()], as=new Set(a),bs=new Set(b);
    const onlyNative=a.filter(k=>!bs.has(k)),onlyWa=b.filter(k=>!as.has(k));
    return {native:a.length,wa:b.length,shared:a.length-onlyNative.length,onlyNative:onlyNative.slice(0,limit),onlyWa:onlyWa.slice(0,limit),onlyNativeCount:onlyNative.length,onlyWaCount:onlyWa.length};
  }
  return Object.freeze({list,search:(query,options={})=>list({...options,query}),has:(path,source)=>!!get(path,source),inspect,compare});
}
module.exports={createProtoInspector};
