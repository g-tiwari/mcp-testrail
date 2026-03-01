import { describe, it, expect } from "vitest";
import { parseAutoSubmitForm } from "../../src/client.js";

describe("parseAutoSubmitForm", () => {
  it("returns null for HTML without a form", () => {
    expect(parseAutoSubmitForm("<html><body>Hello</body></html>")).toBeNull();
  });

  it("returns null for form with no inputs", () => {
    const html = '<form action="https://example.com/acs"></form>';
    expect(parseAutoSubmitForm(html)).toBeNull();
  });

  it("extracts action and name/value pairs", () => {
    const html = `
      <form action="https://example.com/acs">
        <input name="field1" value="val1" />
        <input name="field2" value="val2" />
      </form>`;
    const result = parseAutoSubmitForm(html);
    expect(result).not.toBeNull();
    expect(result!.action).toBe("https://example.com/acs");
    expect(result!.fields).toContainEqual(["field1", "val1"]);
    expect(result!.fields).toContainEqual(["field2", "val2"]);
  });

  it("handles value-before-name attribute order", () => {
    const html = `
      <form action="https://example.com/acs">
        <input value="val_first" name="reverse_field" />
      </form>`;
    const result = parseAutoSubmitForm(html);
    expect(result).not.toBeNull();
    expect(result!.fields).toContainEqual(["reverse_field", "val_first"]);
  });

  it("does not duplicate fields captured by both regex patterns", () => {
    const html = `
      <form action="https://example.com/acs">
        <input name="dup" value="v1" />
      </form>`;
    const result = parseAutoSubmitForm(html);
    expect(result).not.toBeNull();
    const dupFields = result!.fields.filter(([n]) => n === "dup");
    expect(dupFields.length).toBe(1);
  });

  it("decodes &amp; in action URL", () => {
    const html = `
      <form action="https://example.com/acs?a=1&amp;b=2">
        <input name="f" value="v" />
      </form>`;
    const result = parseAutoSubmitForm(html);
    expect(result!.action).toBe("https://example.com/acs?a=1&b=2");
  });

  it("decodes &#x27; in action URL", () => {
    const html = `
      <form action="https://example.com/acs?name=it&#x27;s">
        <input name="f" value="v" />
      </form>`;
    const result = parseAutoSubmitForm(html);
    expect(result!.action).toContain("it's");
  });

  it("decodes &lt; and &gt; in action URL", () => {
    const html = `
      <form action="https://example.com/acs?x=a&lt;b&gt;c">
        <input name="f" value="v" />
      </form>`;
    const result = parseAutoSubmitForm(html);
    expect(result!.action).toContain("a<b>c");
  });

  it("decodes &quot; in action URL", () => {
    const html = `
      <form action="https://example.com/acs?x=a&quot;b">
        <input name="f" value="v" />
      </form>`;
    const result = parseAutoSubmitForm(html);
    expect(result!.action).toContain('a"b');
  });

  it("handles real SAML HTML with SAMLResponse and RelayState", () => {
    const html = `
      <html><body onload="document.forms[0].submit()">
        <form method="post" action="https://testrail.example.com/index.php?/auth/acs">
          <input type="hidden" name="SAMLResponse" value="PHNhbWxwOl...base64data" />
          <input type="hidden" name="RelayState" value="https://testrail.example.com" />
        </form>
      </body></html>`;
    const result = parseAutoSubmitForm(html);
    expect(result).not.toBeNull();
    expect(result!.action).toBe("https://testrail.example.com/index.php?/auth/acs");
    expect(result!.fields).toContainEqual(["SAMLResponse", "PHNhbWxwOl...base64data"]);
    expect(result!.fields).toContainEqual(["RelayState", "https://testrail.example.com"]);
  });
});
