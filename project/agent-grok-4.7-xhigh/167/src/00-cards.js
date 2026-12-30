(function (global) {
  "use strict";

  const RANK_CHARS = ["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"];
  const SUIT_CHARS = ["c", "d", "h", "s"];
  const SUIT_GLYPH = { c: "♣", d: "♦", h: "♥", s: "♠" };
  const SUIT_ZH = { c: "梅花", d: "方块", h: "红桃", s: "黑桃" };
  const SUIT_COLOR = { c: "#1f8a4c", d: "#d3542a", h: "#d7263d", s: "#1b2430" };

  function cardFromParts(rankIdx, suitIdx) {
    return (rankIdx << 2) | suitIdx;
  }

  function rankOf(card) {
    return card >> 2;
  }

  function suitOf(card) {
    return card & 3;
  }

  function cardLabel(card) {
    return RANK_CHARS[rankOf(card)] + SUIT_CHARS[suitOf(card)];
  }

  function cardPretty(card) {
    const s = SUIT_CHARS[suitOf(card)];
    return RANK_CHARS[rankOf(card)] + SUIT_GLYPH[s];
  }

  function parseCard(str) {
    const s = String(str).trim();
    if (s.length < 2) throw new Error("无效牌面: " + str);
    const r = RANK_CHARS.indexOf(s[0].toUpperCase());
    const su = SUIT_CHARS.indexOf(s[1].toLowerCase());
    if (r < 0 || su < 0) throw new Error("无效牌面: " + str);
    return cardFromParts(r, su);
  }

  function parseCards(input) {
    if (Array.isArray(input)) {
      return input.map(function (c) {
        return typeof c === "number" ? c : parseCard(c);
      });
    }
    return String(input)
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(parseCard);
  }

  function createDeck() {
    const d = new Array(52);
    let i = 0;
    for (let r = 0; r < 13; r++) {
      for (let s = 0; s < 4; s++) d[i++] = cardFromParts(r, s);
    }
    return d;
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fisherYates(arr, rng) {
    const a = arr.slice();
    const r = rng || Math.random;
    for (let i = a.length - 1; i > 0; i--) {
      const j = (r() * (i + 1)) | 0;
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  class DeckAudit {
    constructor() {
      this.reset();
    }

    reset() {
      this.remaining = new Set(createDeck());
      this.dealt = [];
      this.history = [];
    }

    dealOne(card, tag) {
      if (card < 0 || card > 51) throw new Error("牌堆审计：牌编码越界 " + card);
      if (!this.remaining.has(card)) {
        throw new Error("牌堆审计：重复或未知牌 " + cardLabel(card));
      }
      this.remaining.delete(card);
      this.dealt.push(card);
      this.history.push({ card: card, tag: tag || "", label: cardLabel(card) });
    }

    dealMany(cards, tag) {
      for (let i = 0; i < cards.length; i++) this.dealOne(cards[i], tag);
    }

    verifyIntegrity(extraKnown) {
      const known = new Set(this.dealt);
      if (known.size !== this.dealt.length) {
        return { ok: false, reason: "已发牌存在重复", remaining: this.remaining.size, dealt: this.dealt.length };
      }
      if (extraKnown) {
        for (let i = 0; i < extraKnown.length; i++) {
          if (known.has(extraKnown[i])) {
            return { ok: false, reason: "额外已知牌与已发牌冲突", remaining: this.remaining.size, dealt: this.dealt.length };
          }
          known.add(extraKnown[i]);
        }
      }
      for (const c of known) {
        if (c < 0 || c > 51) return { ok: false, reason: "牌编码越界", remaining: this.remaining.size, dealt: this.dealt.length };
      }
      const all = new Set(known);
      this.remaining.forEach(function (c) {
        all.add(c);
      });
      if (all.size !== 52) {
        return { ok: false, reason: "牌总数不为 52", remaining: this.remaining.size, dealt: this.dealt.length, fullDeck: false };
      }
      if (this.remaining.size + this.dealt.length !== 52) {
        return { ok: false, reason: "剩余与已发之和不为 52", remaining: this.remaining.size, dealt: this.dealt.length, fullDeck: false };
      }
      return {
        ok: true,
        remaining: this.remaining.size,
        dealt: this.dealt.length,
        fullDeck: true,
        uniqueDealt: known.size === this.dealt.length + (extraKnown ? extraKnown.length : 0),
      };
    }

    snapshot() {
      return {
        remaining: Array.from(this.remaining).sort(function (a, b) {
          return a - b;
        }),
        dealt: this.dealt.slice(),
        history: this.history.slice(),
        integrity: this.verifyIntegrity(),
      };
    }
  }

  global.HoldemEQ = global.HoldemEQ || {};
  global.HoldemEQ.version = "phase1";
  global.HoldemEQ.Cards = {
    RANK_CHARS: RANK_CHARS,
    SUIT_CHARS: SUIT_CHARS,
    SUIT_GLYPH: SUIT_GLYPH,
    SUIT_ZH: SUIT_ZH,
    SUIT_COLOR: SUIT_COLOR,
    cardFromParts: cardFromParts,
    rankOf: rankOf,
    suitOf: suitOf,
    cardLabel: cardLabel,
    cardPretty: cardPretty,
    parseCard: parseCard,
    parseCards: parseCards,
    createDeck: createDeck,
    fisherYates: fisherYates,
    mulberry32: mulberry32,
    DeckAudit: DeckAudit,
  };
})(typeof window !== "undefined" ? window : globalThis);
