import { clamp, choice } from './constants.js';

export class SurvivalSystem {
  constructor(game) {
    this.game = game;
    this.drownTimer = 0;
    this.damageTimer = 0;
    this.starveTimer = 0;
    this.regenTimer = 0;
  }

  reset() {
    this.drownTimer = 0;
    this.damageTimer = 0;
    this.starveTimer = 0;
    this.regenTimer = 0;
  }

  exhaust(amount) {
    const p = this.game.player;
    p.exhaustion += amount;
    if (p.exhaustion >= 4) {
      p.exhaustion -= 4;
      if (p.saturation > 0) p.saturation -= 1;
      else p.hunger = Math.max(0, p.hunger - 1);
    }
  }

  drown(dt) {
    const p = this.game.player;
    this.drownTimer += dt;
    if (this.drownTimer >= 1.2) {
      this.drownTimer = 0;
      p.damage(2, 'drowned');
    }
  }

  update(dt) {
    const game = this.game;
    if (game.mode !== 'survival' || game.player.dead) return;
    const p = game.player;

    // Hunger drain over time
    this.starveTimer += dt;
    if (this.starveTimer >= 12) {
      this.starveTimer = 0;
      this.exhaust(0.6);
    }

    // Starvation damage
    if (p.hunger <= 0) {
      this.damageTimer += dt;
      if (this.damageTimer >= 4) {
        this.damageTimer = 0;
        p.damage(1, 'starved to death');
      }
    } else {
      this.damageTimer = 0;
    }

    // Natural regeneration when well fed
    if (p.hunger >= 18 && p.health < p.maxHealth) {
      this.regenTimer += dt;
      if (this.regenTimer >= 5) {
        this.regenTimer = 0;
        p.heal(1);
        this.exhaust(0.6);
      }
    } else {
      this.regenTimer = 0;
    }

    // Night danger: if outside at night and no shelter, slight chill (flavour)
    if (game.isNight() && p.pos.y > game.world.getHeight(p.pos.x, p.pos.z) + 1) {
      // exposed at night; monsters handle actual danger
    }
  }
}
