import assert from "node:assert/strict";
import test from "node:test";

import { canonicalRedirectUrl } from "../src/lib/canonical-host.ts";

const siteUrl = "https://funnystudy-orcin.vercel.app";
const call = (host, path = "/login?redirectedFrom=%2F", extra = {}) =>
  canonicalRedirectUrl({ requestUrl: `https://${host}${path}`, host, siteUrl, vercelEnv: "production", ...extra });

test("a deployment link is moved to the main address, keeping path and query", () => {
  assert.equal(
    call("funnystudy-e4dr6yudr-venice4.vercel.app"),
    "https://funnystudy-orcin.vercel.app/login?redirectedFrom=%2F"
  );
});

test("another production alias is moved too", () => {
  assert.equal(call("funnystudy-venice4.vercel.app", "/study/3"), "https://funnystudy-orcin.vercel.app/study/3");
});

test("the main address is left alone, so there is no redirect loop", () => {
  assert.equal(call("funnystudy-orcin.vercel.app"), null);
  assert.equal(call("FunnyStudy-Orcin.vercel.app"), null);
});

test("previews and local development keep their own address", () => {
  assert.equal(call("preview.vercel.app", "/", { vercelEnv: "preview" }), null);
  assert.equal(call("localhost:3002", "/", { vercelEnv: undefined }), null);
});

test("a missing, broken or localhost site URL never redirects real visitors", () => {
  assert.equal(call("a.vercel.app", "/", { siteUrl: undefined }), null);
  assert.equal(call("a.vercel.app", "/", { siteUrl: "not a url" }), null);
  assert.equal(call("a.vercel.app", "/", { siteUrl: "http://localhost:3002" }), null);
});
