"use strict";

class Handler {
  constructor(prefix = ["!", "."]) {
    this.prefix = Array.isArray(prefix) ? prefix : [prefix];
    this.commands = new Map();
    this.actions = new Map();
    this.hears = [];
  }

  command(name, fn) {
    const names = Array.isArray(name) ? name : [name];
    for (const n of names) this.commands.set(String(n).toLowerCase(), fn);
    return this;
  }

  action(name, fn) {
    const names = Array.isArray(name) ? name : [name];
    for (const n of names) this.actions.set(String(n), fn);
    return this;
  }

  hear(pattern, fn) {
    this.hears.push({ pattern, fn });
    return this;
  }

  matchPrefix(text) {
    for (const p of this.prefix) {
      if (text.startsWith(p)) return p;
    }
    return null;
  }

  async handle(ctx) {
    const text = (ctx.text || "").trim();
    if (!text) return;

    if (ctx.action !== null && ctx.action !== undefined) {
      const actionKey = String(ctx.action);

      if (this.actions.has(actionKey)) {
        return this.actions.get(actionKey)(ctx);
      }
    }

    const prefix = this.matchPrefix(text);

    if (prefix !== null) {
      const [cmd, ...args] = text.slice(prefix.length).trim().split(/\s+/);
      const key = (cmd || "").toLowerCase();

      if (this.commands.has(key)) {
        ctx.command = key;
        ctx.args = args;
        ctx.text = args.join(" ");
        return this.commands.get(key)(ctx);
      }
    }

    for (const h of this.hears) {
      const isString = typeof h.pattern === "string" && text === h.pattern;
      let isRegex = false;

      if (h.pattern instanceof RegExp) {
        if (h.pattern.global || h.pattern.sticky) h.pattern.lastIndex = 0;
        isRegex = h.pattern.test(text);
        if (h.pattern.global || h.pattern.sticky) h.pattern.lastIndex = 0;
      }

      if (isString || isRegex) {
        return h.fn(ctx);
      }
    }
  }
}

module.exports = { Handler };
