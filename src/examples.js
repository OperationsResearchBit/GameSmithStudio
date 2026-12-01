/* SPDX-License-Identifier: AGPL-3.0-or-later */
/* Example programs for the dropdown. Add your own here. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GameSmithExamples = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  return {
    "Turn-based battle": `// A tiny turn-based battle
let player_hp = 10
let enemy_hp = 12

fn roll_dice {
  do ROLL_D6
}

fn heal {
  do RESTORE_HP
  set player_hp = player_hp + 5
}

fn player_attack {
  call roll_dice
  do DEAL_DAMAGE
  set enemy_hp = enemy_hp - 4
}

fn enemy_turn {
  call roll_dice
  if player_hp <= 5 {
    do ENEMY_HEAVY_HIT
  } else {
    do ENEMY_LIGHT_HIT
  }
}

fn main {
  do START_GAME
  while enemy_hp > 0 and player_hp > 0 {
    call player_attack
    if enemy_hp > 0 {
      call enemy_turn
      if player_hp < 5 {
        call heal
      }
    }
  }
  if player_hp > 0 {
    do VICTORY
  } else {
    do GAME_OVER
  }
}
`,
    "Platformer frame loop": `// One frame of a simple platformer
let on_ground = false
let lives = 3
let jump_pressed = true

fn read_input {
  do POLL_KEYS
}

fn jump {
  do SET_VELOCITY_UP
}

fn apply_gravity {
  do ADD_GRAVITY
}

fn collide {
  if on_ground {
    do SNAP_TO_FLOOR
  }
  if lives > 1 {
    do LOSE_LIFE
    set lives = lives - 1
  } else {
    do GAME_OVER
    return
  }
  do KEEP_GOING
}

fn render {
  do DRAW_SPRITES
}

fn main {
  call read_input
  if jump_pressed and on_ground {
    call jump
  }
  call apply_gravity
  call collide
  call render
}
`,
    "Card game round": `// One round of a two-player card game
let player_card = 9
let rival_card = 7

fn shuffle_deck {
  do SHUFFLE
}

fn draw_card {
  do DRAW_FROM_DECK
}

fn score_round {
  if player_card > rival_card {
    do PLAYER_WINS_ROUND
  } else if player_card == rival_card {
    do DRAW_ROUND
  } else {
    do RIVAL_WINS_ROUND
  }
}

fn main {
  call shuffle_deck
  call draw_card
  call draw_card
  call score_round
}
`,
    "Recursion + unused code": `// 'countdown' calls itself; 'unused' is never called from main
fn countdown {
  do TICK
  if true {
    call countdown
  }
}

fn unused {
  do NEVER_RUNS
}

fn main {
  call countdown
}
`
  };
});
