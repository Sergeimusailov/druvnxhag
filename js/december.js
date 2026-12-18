// Версия 2.1 december: осколки за повторные карты и создание закрытых карт.
// Состояние изолировано от основной версии 2: свои колода, коллекция и балансы.
const DEC_RARITIES = ['green', 'blue', 'purple'];
const DEC_SHARDS_KEY = 'v21december.shards';
const DEC_SHARD_REWARD = { green: 20, blue: 50, purple: 100 };
const DEC_CRAFT_COST = { green: 100, blue: 250, purple: 500 };
const DEC_SHARD_NAME = { green: 'Обычные осколки', blue: 'Редкие осколки', purple: 'Эпические осколки' };

function decShardAsset(rarity) {
  return `assets/shard-${rarity}.svg`;
}

function decShardBalances() {
  const empty = { green: 0, blue: 0, purple: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(DEC_SHARDS_KEY) || '{}');
    DEC_RARITIES.forEach((rarity) => {
      empty[rarity] = Math.max(0, parseInt(saved[rarity], 10) || 0);
    });
  } catch (e) { /* без хранилища остаются нулевые балансы */ }
  return empty;
}

function decShardBalance(rarity) {
  return decShardBalances()[rarity] || 0;
}

function decAddShards(rarity, delta) {
  if (!DEC_RARITIES.includes(rarity)) return 0;
  const balances = decShardBalances();
  balances[rarity] = Math.max(0, balances[rarity] + Math.round(delta));
  try { localStorage.setItem(DEC_SHARDS_KEY, JSON.stringify(balances)); } catch (e) { /* прототип */ }
  decRenderBalances();
  document.dispatchEvent(new CustomEvent('v21:shards', { detail: { rarity, balance: balances[rarity] } }));
  return balances[rarity];
}

function decRenderBalances() {
  const root = document.getElementById('decShards');
  if (!root) return;
  const balances = decShardBalances();
  DEC_RARITIES.forEach((rarity) => {
    const el = root.querySelector(`[data-shard-balance="${rarity}"]`);
    if (el) el.textContent = balances[rarity].toLocaleString('ru-RU');
  });
}

function decShardTarget(rarity) {
  const balance = document.querySelector(`.dec-shard[data-rarity="${rarity}"]`);
  if (balance && balance.offsetParent) return balance;
  return document.querySelector('.v2-tab[data-nav="cards"] .v2-tab-icon');
}

if (isDecember()) {
  // Параметр версии сохраняется при переходе в матч и обратно.
  document.querySelectorAll('a[href="match.html"]').forEach((a) => { a.href = appMatchUrl(); });
  const balances = document.getElementById('decShards');
  if (balances) {
    balances.hidden = false;
    balances.innerHTML = DEC_RARITIES.map((rarity) => `
      <button class="dec-shard dec-shard-${rarity}" type="button" data-rarity="${rarity}" aria-label="${DEC_SHARD_NAME[rarity]}">
        <img src="${decShardAsset(rarity)}" alt=""><b data-shard-balance="${rarity}">0</b>
      </button>`).join('');
    balances.addEventListener('click', (event) => {
      const button = event.target.closest('.dec-shard');
      if (!button) return;
      const rarity = button.dataset.rarity;
      Tooltip24.show(button, {
        title: DEC_SHARD_NAME[rarity],
        text: `Получайте их в сундуках и создавайте карты этой редкости. У вас: ${decShardBalance(rarity)}.`,
        above: false,
        timeout: 3000,
      });
    });
    decRenderBalances();
  }
}
