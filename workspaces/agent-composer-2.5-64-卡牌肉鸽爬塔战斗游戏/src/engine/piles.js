/**
 * Draw / hand / discard / exhaust pile management.
 */
export function createPileState(masterDeck, rng) {
  const draw = rng.shuffle(masterDeck.slice());
  return {
    draw,
    hand: [],
    discard: [],
    exhaust: [],
  };
}

export function drawCards(piles, count, rng) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (piles.draw.length === 0) {
      if (piles.discard.length === 0) break;
      piles.draw = rng.shuffle(piles.discard);
      piles.discard = [];
    }
    const card = piles.draw.pop();
    if (card) {
      piles.hand.push(card);
      drawn.push(card);
    }
  }
  return drawn;
}

export function discardHand(piles) {
  while (piles.hand.length) {
    piles.discard.push(piles.hand.pop());
  }
}

export function exhaustFromHand(piles, cardUid) {
  const idx = piles.hand.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return false;
  const [card] = piles.hand.splice(idx, 1);
  piles.exhaust.push(card);
  return true;
}

export function playCardFromHand(piles, cardUid, toDiscard = true) {
  const idx = piles.hand.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return null;
  const [card] = piles.hand.splice(idx, 1);
  if (toDiscard) piles.discard.push(card);
  return card;
}

export function countCardsInPiles(piles) {
  return (
    piles.draw.length +
    piles.hand.length +
    piles.discard.length +
    piles.exhaust.length
  );
}