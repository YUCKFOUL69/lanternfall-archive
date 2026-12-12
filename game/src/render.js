// Rendering for Lanternfall Archive: one function per screen (title, map,
// combat, reward, rest, shop, event, deck viewer, victory, defeat) drawn as
// DOM over a flooded-archive backdrop. Combat keeps deck, hand, Energy,
// enemy intents and the flood meter on one screen at all times.


const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function cardHtml(card, opts = {}) {
  const arch = card.def.arch;
  const afford = opts.energy === undefined || card.def.cost <= opts.energy;
  return `<button class="card arch-${arch}${card.up ? ' upgraded' : ''}${opts.selected ? ' selected' : ''}${afford ? '' : ' unaffordable'}"
    data-action="${opts.action ?? 'card'}" data-index="${opts.index ?? ''}" ${opts.disabled ? 'disabled' : ''}
    aria-label="${esc(cardName(card))}, cost ${card.def.cost}. ${esc(cardText(card))}">
    <span class="card-cost">${card.def.cost}</span>
    <span class="card-name">${esc(cardName(card))}</span>
    <span class="card-arch">${ARCHETYPES[arch].label} · ${card.def.rarity}</span>
    <span class="card-art arch-art-${arch}">${{ ember: '♨', anchor: '⚓', current: '≋', starter: '🕯', curse: '💧' }[arch]}</span>
    <span class="card-text">${esc(cardText(card))}</span>
    ${opts.key ? `<span class="card-key">${opts.key}</span>` : ''}
  </button>`;
}

function topBar(s) {
  const c = s.combat;
  return `<header class="topbar">
    <span class="brand">🕯 LANTERNFALL ARCHIVE</span>
    <span class="hp-wrap" title="Health">♥ <b>${s.hp}/${s.maxHp}</b>
      <span class="hp-bar"><i style="width:${Math.max(0, (s.hp / s.maxHp) * 100)}%"></i></span></span>
    <span class="gold" title="Gold">⛃ ${s.gold}</span>
    <button class="chip" data-action="deck" title="View your deck (D)">🂠 Deck ${s.deck.length}</button>
    <span class="relics">${s.relics.map((r) => `<span class="relic" title="${esc(r.name)}: ${esc(r.text)}">${r.icon}</span>`).join('') || '<span class="dim">no relics yet</span>'}</span>
    <span class="potions">${s.potions.map((p, i) => p
      ? `<button class="potion" data-action="potion" data-index="${i}" title="${esc(p.name)}: ${esc(p.text)}">${p.icon}</button>`
      : '<span class="potion empty">·</span>').join('')}</span>
    ${c && s.screen === 'combat' ? `<span class="flood" title="Flood: rises each turn, bites above 6. Burn (exhaust) pages to lower it.">🌊 FLOOD <b>${c.flood}/10</b>
      <span class="flood-bar"><i style="width:${c.flood * 10}%"></i></span></span>` : ''}
    <button class="chip" data-action="mute" title="Sound on/off (M)">${isMuted() ? '🔇' : '🔊'}</button>
  </header>`;
}

function renderTitle(seed) {
  return `<section class="screen title-screen">
    <div class="title-keeper">${keeperArt()}</div>
    <h1>LANTERNFALL<br>ARCHIVE</h1>
    <p class="tagline">The library is drowning. You are its keeper.<br>
    Burn pages to hold back the flood — or drown with a full deck.</p>
    <div class="archetype-row">
      ${['ember', 'anchor', 'current'].map((a) => `<div class="arch-card arch-${a}"><b>${ARCHETYPES[a].label}</b><span>${ARCHETYPES[a].blurb}</span></div>`).join('')}
    </div>
    <button class="big-btn" data-action="start">Descend into the archive ▸</button>
    <p class="hint">Mouse or keys 1–9 play cards · Space ends turn · D views deck · Seed ${seed}</p>
  </section>`;
}

function renderMap(s) {
  const reach = new Set(reachableNodes(s).map((n) => n.id));
  const pos = (n) => ({ x: 90 + n.col * 240 + (n.kind === 'boss' ? 0 : 0), y: 372 - n.row * 56 });
  const bossPos = { x: 330, y: 26 };
  const xy = (n) => (n.kind === 'boss' ? bossPos : pos(n));
  const lines = s.map.flatMap((n) => n.next.map((id) => {
    const to = s.map.find((m) => m.id === id), a = xy(n), b = xy(to);
    const open = s.currentId === n.id || (!s.currentId && n.row === 0);
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="map-line${open ? ' open' : ''}"/>`;
  })).join('');
  const nodes = s.map.map((n) => {
    const p = xy(n), isReach = reach.has(n.id), isHere = s.currentId === n.id;
    return `<button class="map-node kind-${n.kind}${n.done ? ' done' : ''}${isReach ? ' reachable' : ''}${isHere ? ' here' : ''}"
      style="left:${p.x}px;top:${p.y}px" data-action="node" data-id="${n.id}" ${isReach ? '' : 'disabled'}
      title="${NODE_LABELS[n.kind]}"><span class="node-icon">${NODE_ICONS[n.kind]}</span>
      <span class="node-label">${NODE_LABELS[n.kind]}</span></button>`;
  }).join('');
  return `${topBar(s)}<section class="screen map-screen">
    <div class="map-board"><svg class="map-lines" viewBox="0 0 660 410">${lines}</svg>${nodes}
      <div class="waterline"></div></div>
    <aside class="map-side">
      <h2>Choose your descent</h2>
      <p>Every room ends the run one way or another: six flooded floors, then <b>The Sunken Archivist</b>.</p>
      <ul class="legend">
        <li>⚔ Fight — draft 1 of 3 cards (Ember / Anchor / Current)</li>
        <li>☠ Elite — harder fight, guaranteed relic</li>
        <li>🕯 Rest — heal 30% <i>or</i> upgrade a card</li>
        <li>⚖ Shop — cards, a relic, card removal</li>
        <li>? Event — a choice with teeth &nbsp; ✦ Treasure</li>
      </ul>
      <p class="hint">Glowing rooms are reachable. Your deck (${s.deck.length} cards), HP and gold carry through the whole run.</p>
      ${s.log[0] ? `<p class="log-line">${esc(s.log[0])}</p>` : ''}
    </aside>
  </section>`;
}

function intentHtml(e) {
  const it = currentIntent(e);
  const map = {
    attack: [`⚔ ${it.amount + e.strength}${it.hits ? `×${it.hits}` : ''}`, 'intent-attack', `Will attack for ${it.amount + e.strength}${it.hits ? `, ${it.hits} times` : ''}`],
    block: [`⛨ Block ${it.amount}`, 'intent-block', `Will gain ${it.amount} Block`],
    buff: [`↑ STR +${it.amount}`, 'intent-buff', 'Will gain Strength'],
    debuff: [it.status === 'weak' ? '↓ Weak' : '↓ Vulnerable', 'intent-debuff', `Will make you ${it.status}`],
    curse: ['💧 Curse', 'intent-curse', 'Will slip a sodden page into your deck'],
    summon: ['🔔 Summon', 'intent-buff', 'Will summon help'],
  };
  const [label, cls, title] = map[it.kind];
  return `<span class="intent ${cls}" title="${title}">${label}</span>`;
}

function statusChips(e) {
  const chips = [];
  if (e.block) chips.push(`<span class="status block-chip">⛨ ${e.block}</span>`);
  if (e.strength) chips.push(`<span class="status">STR +${e.strength}</span>`);
  if (e.vuln) chips.push(`<span class="status bad">Vulnerable ${e.vuln}</span>`);
  if (e.weak) chips.push(`<span class="status bad">Weak ${e.weak}</span>`);
  if (e.burn) chips.push(`<span class="status burn-chip">♨ Burn ${e.burn}</span>`);
  return chips.join('');
}

function renderCombat(s) {
  const c = s.combat;
  const foes = c.enemies.map((e, i) => e.hp <= 0
    ? `<div class="foe dead">${enemyArt(e.def)}<span class="foe-name">${esc(e.def.name)} — shelved</span></div>`
    : `<button class="foe${s.selected !== null ? ' targetable' : ''}" data-action="target" data-index="${i}"
        title="${esc(e.def.blurb)}">
        ${intentHtml(e)}${enemyArt(e.def, e.def.id === 'archivist')}
        <span class="foe-name">${esc(e.def.name)}</span>
        <span class="foe-hp"><i style="width:${(e.hp / e.maxHp) * 100}%"></i><b>${e.hp}/${e.maxHp}</b></span>
        <span class="status-row">${statusChips(e)}</span>
      </button>`).join('');
  const hand = c.hand.map((card, i) =>
    cardHtml(card, { index: i, energy: c.energy, selected: s.selected === i, key: i + 1 })).join('');
  return `${topBar(s)}<section class="screen combat-screen">
    <div class="arena">
      <div class="keeper-side">${keeperArt()}
        <span class="keeper-name">The Keeper</span>
        <span class="status-row">
          ${c.block ? `<span class="status block-chip">⛨ Block ${c.block}</span>` : ''}
          ${c.strength ? `<span class="status">STR +${c.strength}</span>` : ''}
          ${c.weak ? `<span class="status bad">Weak ${c.weak}</span>` : ''}
          ${c.vuln ? `<span class="status bad">Vulnerable ${c.vuln}</span>` : ''}
        </span>
        <span class="turn-label">Turn ${c.turn}</span>
      </div>
      <div class="foes">${foes}</div>
      <div class="combat-log">${s.log.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
    </div>
    <div class="hand-row">
      <div class="energy-orb" title="Energy: refills each turn"><b>${c.energy}</b><span>ENERGY</span></div>
      <div class="pile-counts">
        <button class="pile" data-action="deck" title="Draw pile / your deck">🂠<b>${c.drawPile.length}</b><span>draw</span></button>
        <span class="pile" title="Discard pile">♻<b>${c.discardPile.length}</b><span>discard</span></span>
        <span class="pile exhaust-pile" title="Exhausted (burned) this combat">♨<b>${c.exhaustPile.length}</b><span>burned</span></span>
      </div>
      <div class="hand">${hand || '<p class="empty-hand">Hand empty — end the turn.</p>'}</div>
      <button class="end-turn" data-action="end-turn">END<br>TURN ▸</button>
    </div>
    ${s.selected !== null ? '<p class="target-hint">Choose a target — or press Esc to cancel</p>' : ''}
  </section>`;
}

function renderReward(s) {
  const r = s.reward;
  return `${topBar(s)}<section class="screen panel-screen">
    <h2>${r.treasure ? '✦ A dry strongbox' : '⚔ The room is quiet. The water is not.'}</h2>
    <p class="reward-line">+${r.gold} gold${r.relic ? ` · Relic: <b>${r.relic.icon} ${esc(r.relic.name)}</b> — ${esc(r.relic.text)}` : ''}${r.potion ? ` · Potion: ${r.potion.icon} ${esc(r.potion.name)}` : ''}</p>
    ${r.cards.length ? `<p>Draft one page for your deck — Ember, Anchor or Current:</p>
    <div class="draft-row">${r.cards.map((card, i) => cardHtml(card, { action: 'reward-card', index: i })).join('')}</div>
    <button class="ghost-btn" data-action="reward-card" data-index="-1">Skip — keep the deck lean</button>`
    : '<button class="big-btn" data-action="reward-card" data-index="-1">Back to the map ▸</button>'}
  </section>`;
}

function renderRest(s) {
  const upgradable = s.deck.map((card, i) => ({ card, i })).filter(({ card }) => !card.up && card.def.arch !== 'curse');
  return `${topBar(s)}<section class="screen panel-screen">
    <h2>🕯 A dry landing</h2>
    <p>Rest by the lantern, or spend the quiet sharpening one page of your deck.</p>
    <div class="rest-row">
      <button class="big-btn" data-action="rest-heal">Heal 30% (♥ ${s.hp} → ${Math.min(s.maxHp, s.hp + Math.round(s.maxHp * 0.3))})</button>
    </div>
    <p class="dim">…or upgrade a card (gold border, bigger numbers):</p>
    <div class="deck-grid">${upgradable.map(({ card, i }) => cardHtml(card, { action: 'upgrade', index: i })).join('')}</div>
  </section>`;
}

function renderShop(s) {
  const shop = s.shop;
  return `${topBar(s)}<section class="screen panel-screen">
    <h2>⚖ The Ferryman’s Stall</h2>
    <p>“Dry pages, fair prices.” You carry <b>⛃ ${s.gold}</b>.</p>
    <div class="draft-row">${shop.cards.map((item, i) => `<div class="shop-item">
      ${cardHtml(item.card, { action: 'buy-card', index: i, disabled: item.sold || s.gold < item.price })}
      <span class="price">${item.sold ? 'SOLD' : `⛃ ${item.price}`}</span></div>`).join('')}
      ${shop.relic.relic ? `<div class="shop-item"><button class="relic-card" data-action="buy-relic"
        ${shop.relic.sold || s.gold < shop.relic.price ? 'disabled' : ''}>
        <span class="relic-icon">${shop.relic.relic.icon}</span><b>${esc(shop.relic.relic.name)}</b>
        <span>${esc(shop.relic.relic.text)}</span></button>
        <span class="price">${shop.relic.sold ? 'SOLD' : `⛃ ${shop.relic.price}`}</span></div>` : ''}
    </div>
    <div class="rest-row">
      <button class="ghost-btn" data-action="shop-remove" ${shop.removed || s.gold < shop.removePrice ? 'disabled' : ''}>
        Remove a card from your deck — ⛃ ${shop.removePrice}${shop.removed ? ' (done)' : ''}</button>
      <button class="big-btn" data-action="leave">Leave ▸</button>
    </div>
  </section>`;
}

function renderEvent(s) {
  return `${topBar(s)}<section class="screen panel-screen event-screen">
    <h2>? ${esc(s.event.title)}</h2>
    <p class="event-body">${esc(s.event.body)}</p>
    <div class="event-choices">${s.event.choices.map((ch, i) =>
      `<button class="event-choice" data-action="event" data-index="${i}"><b>${esc(ch.label)}</b><span>${esc(ch.detail)}</span></button>`).join('')}
    </div>
  </section>`;
}

function renderRemove(s) {
  return `${topBar(s)}<section class="screen panel-screen">
    <h2>Remove one page from your deck</h2>
    <div class="deck-grid">${s.deck.map((card, i) => cardHtml(card, { action: 'remove-card', index: i })).join('')}</div>
    <button class="ghost-btn" data-action="leave">Keep them all</button>
  </section>`;
}

function renderEnd(s, won) {
  return `${topBar(s)}<section class="screen panel-screen end-screen">
    <h1 class="${won ? 'win-title' : 'lose-title'}">${won ? '🌅 THE ARCHIVE BREATHES' : '🌊 THE WATER TAKES THE LANTERN'}</h1>
    <p>${won
      ? 'The Sunken Archivist folds like a wet page. Somewhere above, a door you had forgotten opens onto morning.'
      : 'Your light goes out between the stacks. The archive keeps your deck — it keeps everything.'}</p>
    <div class="stats-row">
      <span>Fights won <b>${s.stats.fights}</b></span><span>Cards played <b>${s.stats.cardsPlayed}</b></span>
      <span>Gold earned <b>${s.stats.goldEarned}</b></span><span>Deck <b>${s.deck.length} cards</b></span>
      <span>Relics <b>${s.relics.length}</b></span><span>Seed <b>${s.seed}</b></span>
    </div>
    <button class="big-btn" data-action="restart">New run — a different flood ▸</button>
  </section>`;
}

function deckOverlay(s) {
  const sorted = [...s.deck].sort((a, b) => a.def.arch.localeCompare(b.def.arch) || a.def.name.localeCompare(b.def.name));
  const counts = {};
  for (const c of s.deck) counts[c.def.arch] = (counts[c.def.arch] ?? 0) + 1;
  return `<div class="overlay" data-action="close-deck"><div class="overlay-panel" >
    <h2>Your deck — ${s.deck.length} cards</h2>
    <p class="dim">${Object.entries(counts).map(([a, n]) => `${ARCHETYPES[a].label} ${n}`).join(' · ')} · click anywhere or press Esc to close</p>
    <div class="deck-grid">${sorted.map((card) => cardHtml(card, { action: 'noop', disabled: true })).join('')}</div>
  </div></div>`;
}

function renderGame(s) {
  const screens = {
    map: renderMap, combat: renderCombat, reward: renderReward, rest: renderRest,
    shop: renderShop, event: renderEvent, remove: renderRemove,
    victory: (x) => renderEnd(x, true), defeat: (x) => renderEnd(x, false),
  };
  return (screens[s.screen] ?? renderMap)(s) + (s.deckView ? deckOverlay(s) : '');
}
