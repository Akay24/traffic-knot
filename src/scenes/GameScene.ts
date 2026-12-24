import { addAmbientBackdrop, burstFX } from '../ui/GameFX';
import Phaser from 'phaser';
import { audioManager } from '../audio/AudioManager';
import { GAME_CONSTANTS, GameState, PALETTE, SCENES } from '../config/constants';
import { platformAdapter } from '../platform';
import { saveManager } from '../storage/SaveManager';
import { formatScore, getTextResolution } from '../utils/helpers';

interface Car { x: number; y: number; vx: number; vy: number; color: number; moving: boolean; gone: boolean; }

export class GameScene extends Phaser.Scene {
  private state: GameState = 'PLAYING';
  private gfx!: Phaser.GameObjects.Graphics;
  private hudText!: Phaser.GameObjects.Text;
  private cars: Car[] = []; private level = 1; private score = 0;
  constructor() { super(SCENES.GAME); }
  public create(): void {
    this.cameras.main.setBackgroundColor(PALETTE.bgDeep);
    addAmbientBackdrop(this, PALETTE.accent, 14);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { if (this.state === 'PLAYING') burstFX(this, p.x, p.y, PALETTE.accent, 12); });
    this.state = 'PLAYING'; this.level = 1; this.score = 0;
    this.gfx = this.add.graphics();
    this.hudText = this.add.text(20, 18, '', { fontFamily: GAME_CONSTANTS.MONO_FAMILY, fontSize: '14px', fontStyle: 'bold', color: PALETTE.accentCss }).setResolution(getTextResolution()).setDepth(5);
    const pBtn = this.add.text(this.scale.width - 22, 22, '⏸', { fontSize: '22px', color: '#f8fafc' }).setOrigin(1, 0).setInteractive({ useHandCursor: true }).setDepth(5);
    pBtn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.pauseGame(); });
    this.loadLevel();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.state !== 'PLAYING' || (p.x > this.scale.width - 70 && p.y < 70)) return;
      for (const c of this.cars) {
        if (!c.gone && !c.moving && Phaser.Math.Distance.Between(p.x, p.y, c.x, c.y) < 38) {
          audioManager.unlock(); audioManager.playClick(); c.moving = true; break;
        }
      }
    });
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape' || e.code === 'KeyP') this.pauseGame(); };
    window.addEventListener('keydown', onKey); this.events.once('shutdown', () => window.removeEventListener('keydown', onKey));
    platformAdapter.reportGameStart(); this.expose();
  }
  private loadLevel(): void {
    const cx = this.scale.width / 2; const cy = this.scale.height / 2 + 12;
    const spd = 280 + this.level * 55;
    const offset = Math.max(96, 132 - this.level * 6);
    this.cars = [
      { x: cx - offset, y: cy, vx: spd, vy: 0, color: 0xf97316, moving: false, gone: false },
      { x: cx, y: cy - offset, vx: 0, vy: spd, color: 0x38bdf8, moving: false, gone: false },
      { x: cx + offset, y: cy, vx: -spd, vy: 0, color: 0x22c55e, moving: false, gone: false },
      { x: cx, y: cy + offset, vx: 0, vy: -spd, color: 0xeab308, moving: false, gone: false },
    ];
    this.hudText.setText(`KNOT ${this.level}/4 · TAP CARS ONE BY ONE · SCORE ${formatScore(this.score)}`);
  }
  public pauseGame(): void { if (this.state !== 'PLAYING') return; this.state = 'PAUSED'; this.scene.pause(); this.scene.launch(SCENES.PAUSE); this.expose(); }
  public resumeFromPause(): void { if (this.state !== 'PAUSED') return; this.state = 'PLAYING'; this.scene.resume(); this.expose(); }
  public update(_t: number, d: number): void {
    if (this.state !== 'PLAYING') return;
    const dt = Math.min(d / 1000, 0.05); const { width, height } = this.scale;
    for (const c of this.cars) {
      if (!c.gone && c.moving) {
        c.x += c.vx * dt; c.y += c.vy * dt;
        if (c.x < -50 || c.x > width + 50 || c.y < -50 || c.y > height + 50) { c.gone = true; this.score += 40; }
      }
    }
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) {
      const a = this.cars[i]; const b = this.cars[j];
      if (!a.gone && !b.gone && Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y) < 34) {
        audioManager.playCrash(); this.cameras.main.shake(150, 0.01); this.loadLevel(); return;
      }
    }
    if (this.cars.every((c) => c.gone)) {
      this.level += 1;
      if (this.level > 4) {
        this.state = 'GAME_OVER';
        const isNewBest = saveManager.recordRun(this.score, this.score, 0);
        platformAdapter.reportScore(this.score);
        this.scene.launch(SCENES.GAME_OVER, { score: this.score, bestScore: saveManager.getBestScore(), isNewBest, label: 'JUNCTION CLEAR!' });
        return;
      }
      this.loadLevel();
    }
    const g = this.gfx; g.clear(); 
    g.fillStyle(PALETTE.panel, 1).fillRect(width / 2 - 44, 0, 88, height).fillRect(0, height / 2 - 32, width, 88);
    for (const c of this.cars) {
      if (c.gone) continue;
      const w = c.vx !== 0 ? 52 : 34; const h = c.vy !== 0 ? 52 : 34;
      g.fillStyle(c.color, 1).fillRoundedRect(c.x - w / 2, c.y - h / 2, w, h, 8);
    }
    this.hudText.setText(`KNOT ${this.level}/4 · TAP CARS TO RELEASE · SCORE ${formatScore(this.score)}`);
    this.expose();
  }
  private expose(): void { (window as unknown as Record<string, unknown>).__TRAFFIC_KNOT__ = { state: this.state, score: this.score, level: this.level }; }
}

