import assert from "node:assert/strict";
import test from "node:test";

import { canonicalRedirects } from "../src/lib/canonical-host.ts";

const siteUrl = "https://funnystudy-orcin.vercel.app";

test("production redirects other addresses to the main one", () => {
  const rules = canonicalRedirects({ siteUrl, vercelEnv: "production" });
  assert.equal(rules.length, 2);
  assert.equal(rules[0].destination, `${siteUrl}/`);
  assert.equal(rules[1].destination, `${siteUrl}/:first/:rest*`);
  for (const rule of rules) assert.equal(rule.permanent, false);
});

test("the rule excludes the main address, so it cannot loop", () => {
  const [{ missing }] = canonicalRedirects({ siteUrl, vercelEnv: "production" });
  assert.equal(missing[0].type, "host");
  const host = new RegExp(`^${missing[0].value}$`);
  assert.match("funnystudy-orcin.vercel.app", host);
  assert.doesNotMatch("funnystudy-venice4.vercel.app", host);
});

test("previews and local development get no redirects", () => {
  assert.deepEqual(canonicalRedirects({ siteUrl, vercelEnv: "preview" }), []);
  assert.deepEqual(canonicalRedirects({ siteUrl, vercelEnv: undefined }), []);
});

test("a missing, broken or localhost site URL never redirects real visitors", () => {
  for (const bad of [undefined, "", "not a url", "http://localhost:3002"]) {
    assert.deepEqual(canonicalRedirects({ siteUrl: bad, vercelEnv: "production" }), []);
  }
});
