import { describe, expect, it } from "vitest";
import {
  compactArea,
  computeRemainingDays,
  decodeHtmlEntities,
  extractAttachmentNames,
  formatDeadlineWithRemaining,
  formatJstDateTime,
  formatYen,
  htmlToMarkdown,
  normalizeArea,
  truncateDetail,
} from "../src/format";

describe("normalizeArea", () => {
  it("accepts mixed-width romanized prefectures and preserves unknown names", () => {
    expect(normalizeArea("　ＴｏＫＹＯ ")).toBe("東京都");
    expect(normalizeArea("ｈｉＲＯshima")).toBe("広島県");
    expect(normalizeArea("Ａ地区")).toBe("Ａ地区");
  });

  it("normalizes all 47 Japanese prefecture shorthands and special suffixes", () => {
    expect(normalizeArea("広島")).toBe("広島県");
    expect(normalizeArea("広島県")).toBe("広島県");
    expect(normalizeArea("東京")).toBe("東京都");
    expect(normalizeArea("東京都")).toBe("東京都");
    expect(normalizeArea("大阪")).toBe("大阪府");
    expect(normalizeArea("京都")).toBe("京都府");
    expect(normalizeArea("北海道")).toBe("北海道");
    expect(normalizeArea("北海")).toBe("北海道");
    expect(normalizeArea("沖縄")).toBe("沖縄県");
    expect(normalizeArea("全国")).toBe("全国");
    expect(normalizeArea("  神奈川  ")).toBe("神奈川県");
    expect(normalizeArea("hiroshima")).toBe("広島県");
    expect(normalizeArea("Tokyo")).toBe("東京都");
  });

  it("handles empty and custom area inputs gracefully", () => {
    expect(normalizeArea("")).toBeUndefined();
    expect(normalizeArea("   ")).toBeUndefined();
    expect(normalizeArea(null)).toBeUndefined();
    expect(normalizeArea("東広島市")).toBe("東広島市");
  });
});

describe("formatYen", () => {
  it("formats Japanese yen amounts clearly with 万 and 億", () => {
    expect(formatYen(500_000)).toBe("50万円");
    expect(formatYen(10_000_000)).toBe("1,000万円");
    expect(formatYen(150_000_000)).toBe("1億5,000万円");
    expect(formatYen(100_000_000)).toBe("1億円");
    expect(formatYen(158_000_000)).toBe("1億5,800万円");
    expect(formatYen(5_000)).toBe("5,000円");
    expect(formatYen(12_500)).toBe("1万2,500円");
  });

  it("handles zero and missing limits", () => {
    expect(formatYen(0)).toBe("上限記載なし");
    expect(formatYen(null)).toBe("上限記載なし");
    expect(formatYen(undefined)).toBe("上限記載なし");
  });
});

describe("JST date and remaining days formatting", () => {
  it("converts UTC ISO timestamps (with or without seconds) to JST", () => {
    expect(formatJstDateTime("2027-03-31T14:59:00.000Z")).toBe("2027-03-31 23:59 JST");
    expect(formatJstDateTime("2023-04-03T00:00Z")).toBe("2023-04-03 09:00 JST");
    expect(formatJstDateTime(null)).toBeNull();
  });

  it("computes remaining days and labels accurately", () => {
    const nowMs = Date.parse("2026-12-11T01:00:00.000Z"); // 2026-12-11 10:00 JST
    expect(computeRemainingDays("2026-12-11T08:00:00.000Z", nowMs)).toBe(0);
    expect(formatDeadlineWithRemaining("2026-12-11T08:00:00.000Z", nowMs)).toBe(
      "2026-12-11 17:00 JST（本日締切）"
    );

    expect(computeRemainingDays("2026-12-25T08:00:00.000Z", nowMs)).toBe(14);
    expect(formatDeadlineWithRemaining("2026-12-25T08:00:00.000Z", nowMs)).toBe(
      "2026-12-25 17:00 JST（残り14日）"
    );

    expect(computeRemainingDays("2026-12-10T14:59:00.000Z", nowMs)).toBe(-1);
    expect(formatDeadlineWithRemaining("2026-12-10T14:59:00.000Z", nowMs)).toBe(
      "2026-12-10 23:59 JST（受付終了）"
    );
  });
});

describe("compactArea", () => {
  it("condenses 48-region nationwide lists to 全国", () => {
    expect(compactArea("全国 / 北海道 / 青森県 / 東京都 / 広島県")).toBe("全国");
  });

  it("keeps short lists and summarizes long lists prioritizing preferred area", () => {
    expect(compactArea("広島県 / 岡山県")).toBe("広島県・岡山県");
    expect(
      compactArea("北海道 / 宮城県 / 東京都 / 神奈川県 / 愛知県 / 広島県", "広島県")
    ).toBe("広島県 他5地域");
    expect(
      compactArea("北海道 / 宮城県 / 東京都 / 神奈川県 / 愛知県 / 広島県")
    ).toBe("北海道・宮城県・東京都 他3地域");
  });
});

describe("htmlToMarkdown & truncateDetail", () => {
  it("strips messy HTML, scripts, entities, and normalizes whitespace into compact Markdown", () => {
    const html = `
      <style>.x{color:red}</style>
      <p><b style="color: rgb(0,111,173);">■目的・概要</b></p>
      <p>中小企業のDX&amp;省エネを支援します。<br/>詳細は<a href="https://example.go.jp/info">公式案内</a>へ。</p>
      <ul><li>対象: 中小企業&nbsp;全般</li><li>補助率: &#x31;/&#50;</li></ul>
      <script>alert("xss")</script>
    `;
    const md = htmlToMarkdown(html);
    expect(md).toContain("**■目的・概要**");
    expect(md).toContain("中小企業のDX&省エネを支援します。");
    expect(md).toContain("[公式案内](https://example.go.jp/info)");
    expect(md).toContain("- 対象: 中小企業 全般");
    expect(md).toContain("- 補助率: 1/2");
    expect(md).not.toContain("<p>");
    expect(md).not.toContain("alert");
    expect(md).not.toContain("color:red");
  });

  it("truncates long detail text with an informative notice", () => {
    const long = "あ".repeat(500);
    const res = truncateDetail(long, 250);
    expect(res.truncated).toBe(true);
    expect(res.originalLength).toBe(500);
    expect(res.text).toContain("全500文字中 250文字まで表示");
  });
});

describe("extractAttachmentNames", () => {
  it("strips Base64 data completely and returns deduplicated filenames only", () => {
    const names = extractAttachmentNames([
      { name: "公募要領.pdf", data: "JVBERi0xLjQK" + "A".repeat(100_000) },
      { name: "公募要領.pdf", data: "DUPLICATE" },
      { name: "  申請様式.docx ", data: "UEsDBBQAAAAI" },
      { name: "", data: "IGNORED" },
    ]);
    expect(names).toEqual(["公募要領.pdf", "申請様式.docx"]);
  });
});

it("keeps subsidy excerpts well formed at a supplementary character", () => {
  const prefix = "a".repeat(199);
  const result = truncateDetail(prefix + "𠮷野", 200);
  expect(result.text.split("\n")[0]).toBe(prefix);
  expect(result.originalLength).toBe(202);
  expect(truncateDetail(prefix + "𠮷野", 201).text.split("\n")[0]).toBe(prefix + "𠮷");
});

it("distinguishes tomorrow, due now and expired at JST midnight", () => {
  const deadline = "2026-12-31T15:00:00Z";
  const midnight = Date.parse(deadline);
  expect(computeRemainingDays(deadline, midnight - 1)).toBe(1);
  expect(computeRemainingDays(deadline, midnight)).toBe(0);
  expect(computeRemainingDays(deadline, midnight + 1)).toBe(-1);
});

it("preserves escaped entities in links without double-decoding and handles uppercase/surrogate refs", () => {
  const html =
    '<p>詳細は<a href="https://example.go.jp/?a=1&amp;amp;copy=2">&lt;重要&gt; 公募要領</a>を確認してください。<strong><a href="/relative"></a></strong></p>';
  const md = htmlToMarkdown(html);
  expect(md).toContain("[<重要> 公募要領](https://example.go.jp/?a=1&amp;copy=2)");
  expect(md).not.toContain("****");
  expect(decodeHtmlEntities("&#X3042;&#xD800;&#1114112;")).toBe("あ&#xD800;&#1114112;");
});

it("extracts exact href attributes without matching data-href or attribute values", () => {
  const html = [
    '<p><a data-href="/internal" href="https://example.go.jp/doc">公募要領</a></p>',
    '<p><a href="https://example.go.jp/apply" data-href="/internal">申請案内</a></p>',
    '<p><a href="https://example.go.jp/guide" title="see href=https://wrong.example">ガイド</a></p>',
    '<p><a title="see href=https://wrong.example" href="https://example.go.jp/faq">FAQ</a></p>',
    '<p><a data-href="https://wrong.example">非リンク</a></p>',
    '<p><a name="sec1"><strong>対象要件</strong></a></p>',
    '<p><a href="javascript:alert(1)">安全確認</a></p>',
  ].join("");
  const md = htmlToMarkdown(html);
  expect(md).toContain("[公募要領](https://example.go.jp/doc)");
  expect(md).toContain("[申請案内](https://example.go.jp/apply)");
  expect(md).toContain("[ガイド](https://example.go.jp/guide)");
  expect(md).toContain("[FAQ](https://example.go.jp/faq)");
  expect(md).toContain("非リンク");
  expect(md).not.toContain("wrong.example");
  expect(md).toContain("**対象要件**");
  expect(md).toContain("安全確認");
  expect(md).not.toContain("javascript:");
});

it("handles quoted > in anchor attributes, custom <a-*> elements, non-ASCII attrs, and unclosed anchors", () => {
  const html = [
    '<p><a href="https://example.go.jp/?filter=amount>100">金額条件</a></p>',
    '<p><a title="a > b" href="https://example.go.jp/compare">比較表</a></p>',
    '<p><a-card><a href="https://example.go.jp/apply">申請案内</a></a-card></p>',
    '<p><a data-💡href="https://wrong.example" href="https://example.go.jp/real">正式案内</a></p>',
    '<p><a href=https://example.go.jp/>トップ</a></p>',
    '<p>İ <A href="https://example.go.jp/unicode">多言語案内</A></p>',
    '<p><a href="https://example.go.jp/?filter=x>1">未閉鎖テキスト</p>',
  ].join("");
  const md = htmlToMarkdown(html);
  expect(md).toContain("[金額条件](https://example.go.jp/?filter=amount>100)");
  expect(md).toContain("[比較表](https://example.go.jp/compare)");
  expect(md).toContain("[申請案内](https://example.go.jp/apply)");
  expect(md).toContain("[正式案内](https://example.go.jp/real)");
  expect(md).toContain("[トップ](https://example.go.jp/)");
  expect(md).toContain("İ [多言語案内](https://example.go.jp/unicode)");
  expect(md).toContain("未閉鎖テキスト");
  expect(md).not.toContain("wrong.example");
  expect(md).not.toContain('1">');
});

it("strips HTML/Word comments and spaced script/style closures, flattens multiline headings, and drops entity-only bold/heading markup", () => {
  const html = [
    '<!--[if gte mso 9]><xml><w:WordDocument>MSWORD_INTERNAL</w:WordDocument></xml><![endif]-->',
    '<!-- <a href="https://commented.example">コメント内リンク</a> <style>unclosed -->',
    '<p>コメント後の本文</p>',
    '<style>.unused{color:blue}</style >',
    '<script>console.log("hidden")</script >',
    '<h2>\n  対象<br/>事業\n  について\n</h2>',
    '<h3>&nbsp;</h3>',
    '<p><b>&nbsp;</b><strong>&#160;</strong><b>&#x3000;</b></p>',
    '<p>A<b>&nbsp;</b>B</p>',
    '<p><b>&amp;amp;確認</b>本文です。</p>',
  ].join("");

  const md = htmlToMarkdown(html);
  expect(md).not.toContain("MSWORD_INTERNAL");
  expect(md).not.toContain("commented.example");
  expect(md).toContain("コメント後の本文");
  expect(md).not.toContain("unused");
  expect(md).not.toContain("hidden");
  expect(md).toContain("### 対象 事業 について");
  expect(md).not.toMatch(/^###\s*$/m);
  expect(md).not.toContain("** **");
  expect(md).toContain("A B");
  expect(md).toContain("**&amp;確認**本文です。");
});

it("ignores comment/script markers inside attributes, stays linear on unclosed comments, and preserves whitespace-only bold spacing", () => {
  const html = [
    '<p><a href="https://example.go.jp" title="<!--">申請案内</a><!-- footer --></p>',
    '<p><a href="https://example.go.jp/style" title="<style>">様式一覧</a></p>',
    '<p>A<b> </b>B <b></b>C</p>',
  ].join("");
  const md = htmlToMarkdown(html);
  expect(md).toContain("[申請案内](https://example.go.jp)");
  expect(md).toContain("[様式一覧](https://example.go.jp/style)");
  expect(md).not.toContain("footer");
  expect(md).toContain("A B C");

  const unclosedComments = "<!--x>".repeat(10_000) + "<p>末尾本文</p>";
  const start = performance.now();
  const unclosedMd = htmlToMarkdown(unclosedComments);
  const elapsedMs = performance.now() - start;
  expect(unclosedMd).toContain("末尾本文");
  expect(elapsedMs).toBeLessThan(1000);
});
