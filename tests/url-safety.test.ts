import { describe, expect, it } from "vitest";
import {
  isPublicIp,
  normalizeInputUrl,
  stripIpv6Brackets,
} from "@/lib/extract/url-safety";

describe("URL input normalization", () => {
  it("accepts normal http(s) links and bare domains", () => {
    expect(normalizeInputUrl("https://example.com/story?q=1")?.hostname).toBe("example.com");
    expect(normalizeInputUrl("example.com/story")?.href).toBe("https://example.com/story");
    expect(normalizeInputUrl("http://example.com:80/a")?.port).toBe("");
  });

  it("rejects unsupported schemes, credentials and unusual ports", () => {
    expect(normalizeInputUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeInputUrl("file:///etc/passwd")).toBeNull();
    expect(normalizeInputUrl("ftp://example.com/file")).toBeNull();
    expect(normalizeInputUrl("https://user:pass@example.com")).toBeNull();
    expect(normalizeInputUrl("http://example.com:8080")).toBeNull();
    expect(normalizeInputUrl("")).toBeNull();
    expect(normalizeInputUrl("not a url")).toBeNull();
    expect(normalizeInputUrl("https://" + "a".repeat(2100) + ".com")).toBeNull();
  });
});

describe("public IP classification", () => {
  it.each([
    "127.0.0.1",
    "10.0.0.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "192.0.2.10",
    "198.18.0.1",
    "203.0.113.5",
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "fd12:3456::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "64:ff9b::7f00:1",
    "2001:db8::1",
    "not-an-ip",
  ])("blocks %s", (address) => {
    expect(isPublicIp(address)).toBe(false);
  });

  it.each(["8.8.8.8", "1.1.1.1", "93.184.216.34", "2606:4700:4700::1111", "::ffff:8.8.8.8"])(
    "allows public address %s",
    (address) => {
      expect(isPublicIp(address)).toBe(true);
    },
  );

  it("strips IPv6 brackets before parsing", () => {
    expect(stripIpv6Brackets("[2606:4700:4700::1111]")).toBe("2606:4700:4700::1111");
    expect(isPublicIp("[2606:4700:4700::1111]")).toBe(true);
  });
});
