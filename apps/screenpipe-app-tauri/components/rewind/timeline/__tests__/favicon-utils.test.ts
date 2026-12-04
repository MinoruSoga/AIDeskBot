import { describe, expect, it } from "vitest";

import { getFaviconUrl } from "../favicon-utils";

describe("getFaviconUrl", () => {
	it("never asks a remote service about a captured domain", () => {
		const url = getFaviconUrl("intranet.example.co.jp");
		expect(url.startsWith("data:")).toBe(true);
		expect(url).not.toContain("intranet");
	});
});
