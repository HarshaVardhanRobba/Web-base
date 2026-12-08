import { describe, expect, it } from "vitest"

import {
  looksLikeVerification,
  VerificationRequiredError,
} from "./verification"

describe("looksLikeVerification", () => {
  it("matches a URL on a checkpoint path", () => {
    expect(
      looksLikeVerification("https://www.linkedin.com/checkpoint/challenge")
    ).toBe(true)
  })

  it("matches a URL under the uas/verify path", () => {
    expect(
      looksLikeVerification("https://accounts.example.com/uas/verify?next=/")
    ).toBe(true)
  })

  it("matches a URL that mentions captcha", () => {
    expect(
      looksLikeVerification("https://example.com/path/captcha-challenge")
    ).toBe(true)
  })

  it("matches a message mentioning captcha", () => {
    expect(
      looksLikeVerification("https://example.com/", "please solve the captcha")
    ).toBe(true)
  })

  it("matches a message about unusual activity", () => {
    expect(
      looksLikeVerification(
        "https://example.com/",
        "We detected unusual activity on your account"
      )
    ).toBe(true)
  })

  it("matches a message asking to verify identity", () => {
    expect(
      looksLikeVerification(
        "https://example.com/",
        "Please verify its you to continue"
      )
    ).toBe(true)
  })

  it("matches a prove-youre-human message", () => {
    expect(
      looksLikeVerification(
        "https://example.com/",
        "Prove youre a human to continue"
      )
    ).toBe(true)
  })

  it("matches an are-you-a-robot message", () => {
    expect(
      looksLikeVerification("https://example.com/", "Are you a robot?")
    ).toBe(true)
  })

  it("does not match a benign URL or message", () => {
    expect(
      looksLikeVerification(
        "https://example.com/products/42",
        "Added to cart successfully"
      )
    ).toBe(false)
  })

  it("does not match when the message is missing and URL is benign", () => {
    expect(looksLikeVerification("https://example.com/")).toBe(false)
  })
})

describe("VerificationRequiredError", () => {
  it("carries the URL in message and property", () => {
    const err = new VerificationRequiredError("https://example.com/checkpoint")
    expect(err).toBeInstanceOf(Error)
    expect(err.name).toBe("VerificationRequiredError")
    expect(err.url).toBe("https://example.com/checkpoint")
    expect(err.message).toContain("https://example.com/checkpoint")
  })
})
