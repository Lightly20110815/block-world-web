import { BLOCK_INFO, HOTBAR_ITEMS, itemColor, itemName } from './constants.js';

const $ = (selector) => document.querySelector(selector);

export class UI {
  constructor() {
    this.titleScreen = $('#title-screen');
    this.loadingScreen = $('#loading-screen');
    this.pauseScreen = $('#pause-screen');
    this.inventoryScreen = $('#inventory-screen');
    this.helpScreen = $('#help-screen');
    this.deathScreen = $('#death-screen');
    this.seedInput = $('#seed-input');
    this.continueButton = $('#continue-game');
    this.saveSummary = $('#save-summary');
    this.hotbar = $('#hotbar');
    this.inventoryGrid = $('#inventory-grid');
    this.healthPips = $('#health-pips');
    this.hungerPips = $('#hunger-pips');
    this.heldItem = $('#held-item');
    this.targetCard = $('#target-card');
    this.targetName = $('#target-name');
    this.targetAction = $('#target-action');
    this.mineMeter = $('#mine-meter');
    this.mineMeterFill = $('#mine-meter span');
    this.toastStack = $('#toast-stack');
    this.modeBadge = $('#mode-badge');
    this.dayLabel = $('#day-label');
    this.timeLabel = $('#time-label');
    this.coordsLabel = $('#coords-label');
    this.dayOrbit = $('#day-orbit');
    this.loadingMessage = $('#loading-message');
    this.loadingBar = $('#loading-bar');
    this.loadingPercent = $('#loading-percent');
    this.inventoryStats = $('#inventory-stats');
    this.debugPanel = $('#debug-panel');
    this.damageFlash = $('#damage-flash');
    this.deathReason = $('#death-reason');
    this.onSelectSlot = () => {};
    this.createPips();
    this.createHotbar();
  }

  createPips() {
    for (let index = 0; index < 10; index += 1) {
      this.healthPips.append(document.createElement('i'));
      this.hungerPips.append(document.createElement('i'));
    }
    [...this.healthPips.children, ...this.hungerPips.children].forEach((pip) => pip.classList.add('pip'));
  }

  createHotbar() {
    this.hotbar.replaceChildren();
    HOTBAR_ITEMS.forEach((item, index) => {
      const button = document.createElement('button');
      button.className = 'hotbar-slot';
      button.type = 'button';
      button.dataset.slot = index;
      button.title = itemName(item);
      const key = document.createElement('span');
      key.className = 'slot-key';
      key.textContent = String(index + 1);
      const icon = this.makeIcon(item);
      const count = document.createElement('span');
      count.className = 'slot-count';
      button.append(key, icon, count);
      button.addEventListener('click', () => this.onSelectSlot(index));
      this.hotbar.append(button);
    });
  }

  makeIcon(item) {
    const icon = document.createElement('i');
    icon.className = `item-icon${item === 'sword' ? ' sword' : ''}`;
    icon.style.setProperty('--item-color', itemColor(item));
    return icon;
  }

  showOnlyScreen(screen) {
    [this.titleScreen, this.loadingScreen].forEach((element) => element.classList.remove('is-visible'));
    if (screen) screen.classList.add('is-visible');
  }

  setLoading(progress, message) {
    const safeProgress = Math.max(0, Math.min(1, progress));
    this.loadingBar.style.width = `${Math.round(safeProgress * 100)}%`;
    this.loadingPercent.textContent = `${Math.round(safeProgress * 100)}%`;
    if (message) this.loadingMessage.textContent = message;
  }

  setPlaying(playing) {
    document.body.classList.toggle('is-playing', playing);
    if (playing) this.showOnlyScreen(null);
  }

  setUnlocked(unlocked) {
    document.body.classList.toggle('is-unlocked', unlocked);
  }

  showModal(modal, visible = true) {
    [this.pauseScreen, this.inventoryScreen, this.helpScreen, this.deathScreen]
      .filter((element) => element !== modal)
      .forEach((element) => element.classList.remove('is-visible'));
    modal?.classList.toggle('is-visible', visible);
    const anyVisible = [this.pauseScreen, this.inventoryScreen, this.helpScreen, this.deathScreen]
      .some((element) => element.classList.contains('is-visible'));
    document.body.classList.toggle('is-modal-open', anyVisible);
  }

  closeModals() {
    [this.pauseScreen, this.inventoryScreen, this.helpScreen, this.deathScreen]
      .forEach((element) => element.classList.remove('is-visible'));
    document.body.classList.remove('is-modal-open');
  }

  updateMode(mode, flying = false) {
    const creative = mode === 'creative';
    this.modeBadge.textContent = creative ? `创造模式${flying ? ' · 飞行中' : ''}` : '生存模式';
    document.querySelectorAll('.survival-only').forEach((element) => {
      element.style.display = creative ? 'none' : '';
    });
  }

  updateStatus(player) {
    this.fillPips(this.healthPips, player.health);
    this.fillPips(this.hungerPips, player.hunger);
    this.healthPips.setAttribute('aria-label', `生命值 ${Math.ceil(player.health)} / 20`);
    this.hungerPips.setAttribute('aria-label', `饱食度 ${Math.ceil(player.hunger)} / 20`);
    this.updateMode(player.mode, player.flying);
  }

  fillPips(container, value) {
    [...container.children].forEach((pip, index) => {
      const fill = Math.max(0, Math.min(1, (value - index * 2) / 2));
      pip.style.setProperty('--fill', fill.toFixed(2));
    });
  }

  updateHotbar(inventory, selected, mode) {
    [...this.hotbar.children].forEach((slot, index) => {
      const item = HOTBAR_ITEMS[index];
      slot.classList.toggle('is-selected', index === selected);
      const count = slot.querySelector('.slot-count');
      if (item === 'sword') count.textContent = '';
      else count.textContent = mode === 'creative' ? '∞' : String(inventory[item] ?? 0);
      slot.classList.toggle('is-empty', mode !== 'creative' && item !== 'sword' && !(inventory[item] > 0));
    });
    const item = HOTBAR_ITEMS[selected];
    this.heldItem.style.setProperty('--held-color', itemColor(item));
    this.heldItem.classList.toggle('is-sword', item === 'sword');
    this.heldItem.title = itemName(item);
  }

  renderInventory(inventory, selected, mode, player) {
    this.inventoryGrid.replaceChildren();
    HOTBAR_ITEMS.forEach((item, index) => {
      const button = document.createElement('button');
      button.className = `inventory-item${selected === index ? ' is-selected' : ''}`;
      button.type = 'button';
      button.append(this.makeIcon(item));
      const name = document.createElement('strong');
      name.textContent = itemName(item);
      const count = document.createElement('small');
      count.textContent = item === 'sword' ? '耐久 ∞' : mode === 'creative' ? '无限' : `× ${inventory[item] ?? 0}`;
      button.append(name, count);
      button.addEventListener('click', () => this.onSelectSlot(index));
      this.inventoryGrid.append(button);
    });
    this.inventoryStats.innerHTML = [
      `行走 ${Math.floor(player.totalDistance)} 米`,
      `采集 ${player.blocksMined} 块`,
      `放置 ${player.blocksPlaced} 块`,
      `击败史莱姆 ${player.slimesDefeated} 只`,
    ].join('<br>');
  }

  setTarget(hit, selectedItem) {
    if (!hit) {
      this.targetCard.hidden = true;
      return;
    }
    this.targetCard.hidden = false;
    this.targetName.textContent = BLOCK_INFO[hit.type]?.name ?? '方块';
    if (selectedItem === 'sword') this.targetAction.textContent = '铁剑不适合挖方块';
    else if (BLOCK_INFO[hit.type]?.unbreakable) this.targetAction.textContent = '基岩无法破坏';
    else this.targetAction.textContent = '按住左键挖掘';
  }

  setMining(progress) {
    const active = progress > 0;
    this.mineMeter.classList.toggle('is-active', active);
    this.mineMeterFill.style.width = `${Math.max(0, Math.min(1, progress)) * 100}%`;
  }

  animateHand() {
    this.heldItem.classList.remove('swing');
    void this.heldItem.offsetWidth;
    this.heldItem.classList.add('swing');
  }

  updateWorld(time, days, position) {
    const totalMinutes = Math.floor(((time + 0.25) % 1) * 24 * 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    this.dayLabel.textContent = `第 ${days + 1} 天`;
    this.timeLabel.textContent = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    this.coordsLabel.textContent = `X ${Math.floor(position.x)} · Y ${Math.floor(position.y)} · Z ${Math.floor(position.z)}`;
    this.dayOrbit.style.transform = `rotate(${time * 360}deg)`;
  }

  toast(message, color) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    if (color) toast.style.setProperty('--toast-color', color);
    this.toastStack.append(toast);
    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 220);
    }, 2600);
  }

  flashDamage() {
    this.damageFlash.classList.remove('flash');
    void this.damageFlash.offsetWidth;
    this.damageFlash.classList.add('flash');
  }

  showDeath(reason) {
    this.deathReason.textContent = `${reason}。别担心，世界还在。`;
    this.showModal(this.deathScreen, true);
  }

  updateSaveInfo(save) {
    const valid = Boolean(save?.seed && save?.version === 1);
    this.continueButton.hidden = !valid;
    if (!valid) return;
    const mode = save.mode === 'creative' ? '创造' : '生存';
    const blocks = Object.keys(save.changes ?? {}).length;
    this.saveSummary.textContent = `${mode} · ${blocks} 处改动`;
  }

  setDebug(visible, data = {}) {
    this.debugPanel.hidden = !visible;
    if (!visible) return;
    this.debugPanel.textContent = [
      'BLOCKBOUND DEBUG',
      `FPS  ${data.fps ?? 0}`,
      `XYZ  ${data.xyz ?? '0 / 0 / 0'}`,
      `FACE ${data.facing ?? 'N'}`,
      `DRAW ${data.drawCalls ?? 0} calls / ${data.triangles ?? 0} tris`,
      `BLOCK REV ${data.revision ?? 0}`,
      `SEED ${data.seed ?? '-'}`,
    ].join('\n');
  }
}
