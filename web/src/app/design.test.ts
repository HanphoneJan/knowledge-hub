/**
 * 设计口径守卫（与 theme.test.ts 同类）：扫源码而不是靠目测。
 * - 色值只许出现在 styles.css 的 :root / .dark；
 * - 字号最小 12px，不允许 text-[10px] / text-[11px]；
 * - 用户可见文案不暴露 D 编号、契约字段、照搬来源等工程语言。
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(tsx|ts)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

function stripComments(src: string): string {
  return src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

describe("设计口径守卫", () => {
  const css = readFileSync(join(ROOT, "src/styles.css"), "utf8");
  const files = walk(join(ROOT, "src"));

  it("品牌主色与白色画布在 :root / .dark 中定义", () => {
    const light = css.split(".dark {")[0];
    const dark = css.slice(css.indexOf(".dark {"));
    expect(light).toContain("--accent-primary: #0066ff");
    expect(light).toContain("--bg-base: #ffffff");
    expect(light).toContain("--border-button: #e5e7eb");
    expect(dark).toContain("--accent-primary: #3b82f6");
  });

  it("最小字号 12px，不再出现 10px / 11px", () => {
    expect(css).toMatch(/--text-2xs:\s*12px/);
    for (const p of files) {
      const code = stripComments(readFileSync(p, "utf8"));
      expect(code, relative(ROOT, p)).not.toMatch(/text-\[(10|11)px\]/);
    }
  });

  it("组件里不写死色值（色值只在 styles.css）", () => {
    for (const p of files) {
      const code = stripComments(readFileSync(p, "utf8"));
      expect(code, relative(ROOT, p)).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    }
  });

  it("用户可见文案不暴露工程决策语言", () => {
    const banned = /契约字段|契约原话|本项目唯一|照搬 RAGFlow|按 Open WebUI|（D\d+）/;
    for (const p of files) {
      if (p.endsWith("design.test.ts")) continue;
      const code = stripComments(readFileSync(p, "utf8"));
      expect(code, relative(ROOT, p)).not.toMatch(banned);
    }
  });
});
