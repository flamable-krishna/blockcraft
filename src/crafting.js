import { RECIPES, getItemDef } from './constants.js';

export class CraftingSystem {
  constructor(inventory) {
    this.inventory = inventory;
    this.grid = new Array(4).fill(null); // 2x2 crafting grid
  }

  getRecipes() { return RECIPES; }

  canCraft(recipe) {
    return this.inventory.has(recipe.needs);
  }

  craft(recipeId) {
    const recipe = RECIPES.find(r => r.id === recipeId);
    if (!recipe) return null;
    if (!this.inventory.has(recipe.needs)) return null;
    this.inventory.removeItems(recipe.needs);
    const added = this.inventory.add(recipe.out.id, recipe.out.count);
    if (added < recipe.out.count) {
      // drop overflow into world handled by caller if needed
    }
    return { recipe, added };
  }

  // 2x2 grid crafting: check if grid matches any shapeless recipe
  craftFromGrid(onSuccess) {
    const counts = new Map();
    for (const s of this.grid) {
      if (s) counts.set(s.id, (counts.get(s.id) || 0) + s.count);
    }
    if (counts.size === 0) return null;
    for (const recipe of RECIPES) {
      if (recipe.needs.length > counts.size) continue;
      const ok = recipe.needs.every(n => (counts.get(n.id) || 0) >= n.count);
      if (!ok) continue;
      // consume from grid
      for (const n of recipe.needs) {
        let need = n.count;
        for (let i = 0; i < 4 && need > 0; i++) {
          const s = this.grid[i];
          if (s && s.id === n.id) {
            const take = Math.min(s.count, need);
            s.count -= take;
            need -= take;
            if (s.count <= 0) this.grid[i] = null;
          }
        }
      }
      const stack = this.inventory.getItem(recipe.out.id, recipe.out.count);
      if (onSuccess) onSuccess(stack);
      else {
        const added = this.inventory.add(recipe.out.id, recipe.out.count);
        if (added < recipe.out.count) return stack;
      }
      return { recipe, stack };
    }
    return null;
  }

  getOutputPreview() {
    const counts = new Map();
    for (const s of this.grid) if (s) counts.set(s.id, (counts.get(s.id) || 0) + s.count);
    for (const recipe of RECIPES) {
      if (recipe.needs.every(n => (counts.get(n.id) || 0) >= n.count) && recipe.needs.length === counts.size) {
        return { recipe, stack: this.inventory.getItem(recipe.out.id, recipe.out.count) };
      }
    }
    return null;
  }
}
