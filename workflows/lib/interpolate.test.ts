import { describe, expect, it } from "vitest"

import { interpolate } from "./interpolate"

describe("interpolate", () => {
  it("replaces a simple placeholder", () => {
    expect(interpolate("{{ open.url }}", { open: { url: "https://a.com" } })).toBe(
      "https://a.com"
    )
  })

  it("walks array indexes in a path", () => {
    expect(
      interpolate("{{ extract.items[0].name }}", {
        extract: { items: [{ name: "first" }] },
      })
    ).toBe("first")
  })

  it("resolves an unknown node id to an empty string", () => {
    expect(interpolate("{{ typo.url }}", { open: { url: "https://a.com" } })).toBe("")
  })

  it("resolves a path past the value it points at to an empty string", () => {
    expect(interpolate("{{ open.title.length }}", { open: { url: "https://a.com" } })).toBe(
      ""
    )
  })

  it("resolves an empty placeholder to an empty string", () => {
    expect(interpolate("{{}}", { open: { url: "https://a.com" } })).toBe("")
  })

  it("leaves text with no placeholder unchanged", () => {
    expect(interpolate("plain text", {})).toBe("plain text")
  })

  it("stringifies an object result as JSON", () => {
    expect(interpolate("{{ open }}", { open: { url: "https://a.com" } })).toBe(
      JSON.stringify({ url: "https://a.com" })
    )
  })

  it("does not re-interpolate placeholder syntax found inside a resolved value", () => {
    expect(
      interpolate("{{ extract.text }}", { extract: { text: "{{ open.url }}" } })
    ).toBe("{{ open.url }}")
  })

  it("resolves multiple placeholders in one field", () => {
    expect(
      interpolate("{{ a.x }} and {{ b.y }}", { a: { x: "1" }, b: { y: "2" } })
    ).toBe("1 and 2")
  })

  it("stringifies an array result as JSON", () => {
    expect(
      interpolate("{{ list }}", { list: [{ a: 1 }, { a: 2 }] })
    ).toBe(JSON.stringify([{ a: 1 }, { a: 2 }]))
  })

  it("stringifies a number result", () => {
    expect(interpolate("{{ n.count }}", { n: { count: 42 } })).toBe("42")
  })

  it("stringifies a boolean result", () => {
    expect(interpolate("{{ x.ok }}", { x: { ok: true } })).toBe("true")
  })

  it("resolves a null value to an empty string", () => {
    expect(interpolate("{{ x.y }}", { x: { y: null } })).toBe("")
  })

  it("resolves whitespace around a path", () => {
    expect(
      interpolate("{{   open.url   }}", { open: { url: "https://a.com" } })
    ).toBe("https://a.com")
  })

  it("resolves bracketed string keys", () => {
    expect(
      interpolate("{{ bag['name with space'] }}", {
        bag: { "name with space": "found" },
      })
    ).toBe("found")
  })

  // Prototype-pollution probes. The in-memory outputs map is what a later
  // node can reach; a user-controlled placeholder must never walk off that
  // object onto the host prototype chain and leak Object or Function fields.
  it("does not reach Object.prototype through __proto__", () => {
    expect(interpolate("{{ x.__proto__.toString }}", { x: {} })).toBe("")
  })

  it("does not reach Object.prototype through constructor", () => {
    expect(interpolate("{{ x.constructor.name }}", { x: {} })).toBe("")
  })

  it("does not reach Function.prototype through a function value", () => {
    const outputs = { run: () => "secret" } as unknown as Record<
      string,
      unknown
    >
    expect(interpolate("{{ run.call }}", outputs)).toBe("")
  })

  it("does not walk the outputs object's own prototype", () => {
    expect(interpolate("{{ toString }}", { a: 1 } as Record<string, unknown>)).toBe(
      ""
    )
  })
})
