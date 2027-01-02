(function (global) {
  "use strict";

  const SC = global.SC;

  const KEYWORDS = {
    javascript: "break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new return super switch this throw try typeof var void while with yield async await of from as".split(" "),
    python: "and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield".split(" "),
    json: [],
  };

  function tokenize(code, language) {
    const lang = KEYWORDS[language] ? language : "javascript";
    const keys = KEYWORDS[lang];
    const tokens = [];
    const src = String(code || "");
    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (ch === "\n") {
        tokens.push({ t: "plain", v: "\n" });
        i++;
        continue;
      }
      if (lang !== "json" && ch === "/" && src[i + 1] === "/") {
        let j = i + 2;
        while (j < src.length && src[j] !== "\n") j++;
        tokens.push({ t: "comment", v: src.slice(i, j) });
        i = j;
        continue;
      }
      if (lang === "python" && ch === "#") {
        let j = i + 1;
        while (j < src.length && src[j] !== "\n") j++;
        tokens.push({ t: "comment", v: src.slice(i, j) });
        i = j;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") {
        let j = i + 1;
        while (j < src.length && src[j] !== ch) {
          if (src[j] === "\\") j++;
          j++;
        }
        j = Math.min(src.length, j + 1);
        tokens.push({ t: "string", v: src.slice(i, j) });
        i = j;
        continue;
      }
      if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(src[i + 1] || ""))) {
        let j = i + 1;
        while (j < src.length && /[0-9._eExXa-fA-F]/.test(src[j])) j++;
        tokens.push({ t: "number", v: src.slice(i, j) });
        i = j;
        continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        let j = i + 1;
        while (j < src.length && /[A-Za-z0-9_$]/.test(src[j])) j++;
        const word = src.slice(i, j);
        let type = "plain";
        if (keys.indexOf(word) >= 0) type = "keyword";
        else if (src[j] === "(") type = "fn";
        else if (lang === "json" && (word === "true" || word === "false" || word === "null")) type = "keyword";
        tokens.push({ t: type, v: word });
        i = j;
        continue;
      }
      tokens.push({ t: "plain", v: ch });
      i++;
    }
    return tokens;
  }

  SC.highlightCode = function (code, language) {
    return tokenize(code, language)
      .map(function (tok) {
        const v = SC.escapeHtml(tok.v);
        if (tok.t === "plain") return v;
        return '<span class="tok-' + tok.t + '">' + v + "</span>";
      })
      .join("");
  };
})(window);
