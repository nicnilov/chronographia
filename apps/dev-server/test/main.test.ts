import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const mainPath = fileURLToPath(new URL("../src/main.ts", import.meta.url));

async function runMain(env: Record<string, string>): Promise<{ code: number; stderr: string }> {
  try {
    await promisify(execFile)(process.execPath, ["--conditions=source", mainPath], {
      env: { ...process.env, PORT: "0", ...env },
      timeout: 5000,
    });
    return { code: 0, stderr: "" };
  } catch (error) {
    const { code, stderr } = error as { code: number | null; stderr: string };
    return { code: code ?? -1, stderr };
  }
}

describe("dev server startup", () => {
  it.each(["abc", "-5"])("refuses to start when LATENCY_MS is %s", async (value) => {
    const { code, stderr } = await runMain({ LATENCY_MS: value });

    expect(code).not.toBe(0);
    expect(stderr).toContain(`Invalid LATENCY_MS "${value}"`);
  });
});
