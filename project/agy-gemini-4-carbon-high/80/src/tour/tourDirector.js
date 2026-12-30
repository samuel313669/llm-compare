// Deterministic 90-Second Built-in Demo Recording (`tour`) & `window.videoExport` Interface (Section 6)
// Purely time-indexed state & virtual cursor choreographer: immune to machine speed, works at 3fps or 60fps,
// and adapts cleanly up to 3840x2160 (4K).

export const TOUR_DURATION = 90.0;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function smoothstep(a, b, t) {
  const x = clamp((t - a) / Math.max(0.0001, b - a), 0, 1);
  return x * x * (3 - 2 * x);
}

export class TourDirector {
  constructor(app) {
    this.app = app;
    this.cursorPos = { x: 960, y: 660 };
    this.centerMap = new Map();
  }

  // Compute target element center in logical 1920x1080 #game-stage space
  getTargetCenter(tourId, fallback = { x: 960, y: 540 }) {
    const stage = this.app.stageEl;
    if (!stage || !tourId) return fallback;
    const el = stage.querySelector(`[data-tour-id="${tourId}"]`);
    if (!el) return this.centerMap.get(tourId) || fallback;

    const stageRect = stage.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    if (stageRect.width < 10 || elRect.width < 2) {
      return this.centerMap.get(tourId) || fallback;
    }

    const scaleX = 1920 / stageRect.width;
    const scaleY = 1080 / stageRect.height;
    const pt = {
      x: (elRect.left - stageRect.left + elRect.width * 0.5) * scaleX,
      y: (elRect.top - stageRect.top + elRect.height * 0.5) * scaleY,
    };
    this.centerMap.set(tourId, pt);
    return pt;
  }

  applyAtTime(rawT) {
    const t = clamp(rawT, 0, TOUR_DURATION);
    const app = this.app;

    // Reset baseline state deterministically for time `t`
    app.resetCanonicalStateForTour();

    let screen = 'title';
    let sceneTime = 0;
    let wipeAlpha = 0;
    let cursorSpec = { visible: true, fromId: null, toId: null, u: 1, fallback: { x: 960, y: 680 }, clickAt: -99, hoverId: null };

    // =========================================================================
    // 1) 0.0s .. 8.8s : 4.1 标题画面 (Title Screen)
    // =========================================================================
    if (t < 8.8) {
      screen = 'title';
      sceneTime = t;
      if (t < 3.0) {
        app.state.titleMenuOpen = false;
        cursorSpec = {
          visible: t > 1.2,
          from: { x: 1180, y: 760 },
          toId: 'title-press-start',
          u: smoothstep(1.4, 2.8, t),
          hoverId: t >= 2.5 ? 'title-press-start' : null,
          clickAt: 2.95,
        };
      } else {
        app.state.titleMenuOpen = true;
        if (t < 4.6) {
          app.state.titleSelectedIdx = 1; // 新游戏
          cursorSpec = {
            visible: true,
            fromId: 'title-press-start',
            toId: 'title-newgame',
            u: smoothstep(3.1, 4.1, t),
            hoverId: 'title-newgame',
            clickAt: 3.0,
          };
        } else if (t < 6.1) {
          app.state.titleSelectedIdx = 2; // 设置
          cursorSpec = {
            visible: true,
            fromId: 'title-newgame',
            toId: 'title-settings',
            u: smoothstep(4.6, 5.5, t),
            hoverId: 'title-settings',
            clickAt: -99,
          };
        } else {
          app.state.titleSelectedIdx = 0; // 继续游戏
          cursorSpec = {
            visible: true,
            fromId: 'title-settings',
            toId: 'title-continue',
            u: smoothstep(6.1, 7.3, t),
            hoverId: 'title-continue',
            clickAt: 8.1,
          };
        }
      }
      if (t >= 8.3) wipeAlpha = Math.sin(((t - 8.3) / 0.5) * Math.PI);
    }

    // =========================================================================
    // 2) 8.8s .. 21.0s : 4.7 剧情画面 (Story Dialogue, Lore Tooltip, Chapter Card)
    // =========================================================================
    else if (t < 21.0) {
      screen = 'story';
      sceneTime = t - 8.8;
      if (t < 15.0) {
        // Line 0: 艾琳 speaking, contains [[空行者]] and [[天渊兽]]
        app.state.storyIndex = 0;
        app.state.storyLineStartTime = 0;
        app.state.storyRevealAll = t >= 11.6;
        app.state.activeLoreTerm = t >= 12.35 && t < 14.85 ? '天渊兽' : null;

        if (t < 12.35) {
          cursorSpec = {
            visible: true,
            from: { x: 960, y: 720 },
            toId: 'lore-天渊兽',
            u: smoothstep(11.1, 12.2, t),
            hoverId: t >= 12.0 ? 'lore-天渊兽' : null,
            clickAt: 12.35,
          };
        } else {
          cursorSpec = {
            visible: true,
            fromId: 'lore-天渊兽',
            toId: 'story-dialogue-box',
            u: smoothstep(14.3, 14.9, t),
            hoverId: t < 14.4 ? 'lore-天渊兽' : 'story-dialogue-box',
            clickAt: 12.35,
          };
        }
      } else if (t < 17.6) {
        // Line 1: 希娅 speaking (speaker switch!) + Auto toggle feedback
        app.state.storyIndex = 1;
        app.state.storyLineStartTime = 15.0 - 8.8;
        app.state.storyAuto = t >= 15.8;
        cursorSpec = {
          visible: true,
          fromId: 'story-dialogue-box',
          toId: 'story-auto-btn',
          u: smoothstep(15.1, 15.75, t),
          hoverId: t >= 15.6 ? 'story-auto-btn' : null,
          clickAt: 15.8,
        };
      } else {
        // Full-Screen Chapter Title Card: 第三章 · 熔炉之巅的咆哮
        app.state.storyShowChapter = true;
        app.state.chapterStartTime = 17.6 - 8.8;
        cursorSpec = { visible: false };
      }
      if (t >= 20.5) wipeAlpha = Math.sin(((t - 20.5) / 0.5) * Math.PI);
    }

    // =========================================================================
    // 3) 21.0s .. 30.8s : 4.2 任务柜台 (Quest Counter)
    // =========================================================================
    else if (t < 30.8) {
      screen = 'quest';
      sceneTime = t - 21.0;
      if (t < 22.8) {
        // Initially viewing Hard tier before clicking Extreme tier
        app.state.questTier = 'hard';
        app.state.selectedQuestId = 'q-hard-1';
        cursorSpec = {
          visible: true,
          from: { x: 460, y: 240 },
          toId: 'tier-extreme',
          u: smoothstep(21.3, 22.6, t),
          hoverId: t >= 22.3 ? 'tier-extreme' : null,
          clickAt: 22.8,
        };
      } else if (t < 24.7) {
        // Switched to Extreme tier; first quest highlighted, moving to 熔炉之巅的咆哮
        app.state.questTier = 'extreme';
        app.state.selectedQuestId = 'q-ext-2';
        cursorSpec = {
          visible: true,
          fromId: 'tier-extreme',
          toId: 'quest-q-ext-roar',
          u: smoothstep(23.0, 24.4, t),
          hoverId: t >= 24.1 ? 'quest-q-ext-roar' : null,
          clickAt: 24.65,
        };
      } else {
        // Selected 「熔炉之巅的咆哮」 -> inspecting details & clicking 「出发」
        app.state.questTier = 'extreme';
        app.state.selectedQuestId = 'q-ext-roar';
        cursorSpec = {
          visible: true,
          fromId: 'quest-q-ext-roar',
          toId: 'quest-depart-btn',
          u: smoothstep(26.8, 29.2, t),
          hoverId: t >= 28.9 ? 'quest-depart-btn' : 'quest-q-ext-roar',
          clickAt: 30.1,
        };
      }
      if (t >= 30.3) wipeAlpha = Math.sin(((t - 30.3) / 0.5) * Math.PI);
    }

    // =========================================================================
    // 4) 30.8s .. 44.0s : 4.3 编队与角色养成 (Swap Member + Eileen Skill & Sigil Preview)
    // =========================================================================
    else if (t < 44.0) {
      screen = 'party';
      sceneTime = t - 30.8;
      app.state.questTier = 'extreme';
      app.state.selectedQuestId = 'q-ext-roar';

      // Start formation with [eileen, viola, thea, baldo] and swap Slot 2 -> roke at t=33.7s!
      if (t < 33.7) {
        app.state.partyIds = ['eileen', 'viola', 'thea', 'baldo'];
      } else {
        app.state.partyIds = ['eileen', 'roke', 'thea', 'baldo'];
      }

      // Apply Eileen's skill & sigil upgrades after their click timestamps
      const eileen = app.state.characters.find((c) => c.id === 'eileen');
      if (eileen && t >= 38.9) {
        eileen.equippedSkills[2] = 'sk-eileen-5'; // 疾风迅雷刺
      }
      if (eileen && t >= 41.9) {
        eileen.equippedSigils[2] = 'sig-crit-4b'; // 赤金狂袭徽印 IV (stacks 暴击率 to Lv.8!)
      }

      if (t < 32.1) {
        // Move to Slot 2 Swap button
        app.state.swapSlotIdx = null;
        cursorSpec = {
          visible: true,
          from: { x: 960, y: 540 },
          toId: 'swap-slot-1',
          u: smoothstep(31.0, 31.95, t),
          hoverId: t >= 31.8 ? 'swap-slot-1' : null,
          clickAt: 32.05,
        };
      } else if (t < 33.75) {
        // Roster swap drawer open -> pick 罗克
        app.state.swapSlotIdx = 1;
        cursorSpec = {
          visible: true,
          fromId: 'swap-slot-1',
          toId: 'roster-pick-roke',
          u: smoothstep(32.2, 33.4, t),
          hoverId: t >= 33.2 ? 'roster-pick-roke' : null,
          clickAt: 33.7,
        };
      } else if (t < 35.6) {
        // Squad is now [艾琳, 罗克, 希娅, 巴尔多]! Move to Eileen's 养成详情
        app.state.swapSlotIdx = null;
        cursorSpec = {
          visible: true,
          from: { x: 640, y: 780 },
          toId: 'open-growth-eileen',
          u: smoothstep(33.9, 35.2, t),
          hoverId: t >= 35.0 ? 'open-growth-eileen' : null,
          clickAt: 35.55,
        };
      } else if (t < 39.3) {
        // Inside Eileen Growth -> Select Skill Slot 3 -> Preview & Equip 「疾风迅雷刺」
        app.state.growthCharId = 'eileen';
        app.state.growthMode = 'skills';
        app.state.selectedSkillSlot = t >= 36.5 ? 2 : 0;
        if (t >= 37.25 && t < 38.9) {
          app.state.previewItemId = 'sk-eileen-5';
        }
        if (t < 36.55) {
          cursorSpec = {
            visible: true,
            from: { x: 420, y: 600 },
            toId: 'eq-skill-slot-2',
            u: smoothstep(35.7, 36.45, t),
            hoverId: 'eq-skill-slot-2',
            clickAt: 36.5,
          };
        } else {
          cursorSpec = {
            visible: true,
            fromId: 'eq-skill-slot-2',
            toId: 'pick-skill-sk-eileen-5',
            u: smoothstep(36.6, 37.3, t),
            hoverId: 'pick-skill-sk-eileen-5',
            clickAt: 38.9,
          };
        }
      } else if (t < 42.3) {
        // Switch to Sigil Slot 3 -> Preview & Equip 「赤金狂袭徽印 IV (暴击率 Lv.4)」
        app.state.growthCharId = 'eileen';
        app.state.growthMode = t >= 39.8 ? 'sigils' : 'skills';
        app.state.selectedSigilSlot = 2;
        if (t >= 40.45 && t < 41.9) {
          app.state.previewItemId = 'sig-crit-4b';
        }
        if (t < 39.85) {
          cursorSpec = {
            visible: true,
            fromId: 'pick-skill-sk-eileen-5',
            toId: 'eq-sigil-slot-2',
            u: smoothstep(39.3, 39.75, t),
            hoverId: 'eq-sigil-slot-2',
            clickAt: 39.8,
          };
        } else {
          cursorSpec = {
            visible: true,
            fromId: 'eq-sigil-slot-2',
            toId: 'pick-sigil-sig-crit-4b',
            u: smoothstep(39.9, 40.5, t),
            hoverId: 'pick-sigil-sig-crit-4b',
            clickAt: 41.9,
          };
        }
      } else if (t < 42.85) {
        // Click 返回编队
        app.state.growthCharId = 'eileen';
        app.state.growthMode = 'sigils';
        app.state.selectedSigilSlot = 2;
        cursorSpec = {
          visible: true,
          fromId: 'pick-sigil-sig-crit-4b',
          toId: 'growth-back-btn',
          u: smoothstep(42.3, 42.75, t),
          hoverId: 'growth-back-btn',
          clickAt: 42.8,
        };
      } else {
        // Back on Formation -> Press 「出击」!
        app.state.growthCharId = null;
        cursorSpec = {
          visible: true,
          from: { x: 240, y: 90 },
          toId: 'party-sortie-btn',
          u: smoothstep(42.9, 43.45, t),
          hoverId: t >= 43.3 ? 'party-sortie-btn' : null,
          clickAt: 43.55,
        };
      }
      if (t >= 43.6) wipeAlpha = Math.sin(((t - 43.6) / 0.4) * Math.PI);
    }

    // =========================================================================
    // 5) 44.0s .. 80.0s (36.0s = 40% of tour!) : 4.4 战斗画面 + 4.5 连锁奥义演出
    // =========================================================================
    else if (t < 80.0) {
      screen = 'battle';
      const bt = t - 44.0;
      sceneTime = bt;
      app.state.partyIds = ['eileen', 'roke', 'thea', 'baldo'];
      const eileen = app.state.characters.find((c) => c.id === 'eileen');
      if (eileen) {
        eileen.equippedSkills[2] = 'sk-eileen-5';
        eileen.equippedSigils[2] = 'sig-crit-4b';
      }
      app.syncBattleSquad();

      // Guide virtual cursor across active skill diamonds & Ougi button in sync with combat casts
      if (bt >= 2.6 && bt < 4.2) {
        cursorSpec = {
          visible: true,
          from: { x: 1420, y: 820 },
          toId: 'battle-skill-0',
          u: smoothstep(2.6, 3.3, bt),
          hoverId: 'battle-skill-0',
          clickAt: 44.0 + 3.4,
        };
      } else if (bt >= 4.2 && bt < 5.8) {
        cursorSpec = {
          visible: true,
          fromId: 'battle-skill-0',
          toId: 'battle-skill-1',
          u: smoothstep(4.2, 4.9, bt),
          hoverId: 'battle-skill-1',
          clickAt: 44.0 + 5.0,
        };
      } else if (bt >= 5.8 && bt < 7.7) {
        cursorSpec = {
          visible: true,
          fromId: 'battle-skill-1',
          toId: 'battle-skill-2',
          u: smoothstep(5.8, 6.75, bt),
          hoverId: 'battle-skill-2',
          clickAt: 44.0 + 6.9,
        };
      } else if (bt >= 17.2 && bt < 19.2) {
        // Trigger Ougi & 4-Person Full Chain Burst!
        cursorSpec = {
          visible: true,
          from: { x: 1520, y: 760 },
          toId: 'battle-ougi-btn',
          u: smoothstep(17.2, 18.3, bt),
          hoverId: 'battle-ougi-btn',
          clickAt: 44.0 + 18.5,
        };
      } else {
        // Hide cursor during grand cinematic cut-ins so the Ougi & Break visuals command full attention
        cursorSpec = { visible: false };
      }
      if (t >= 79.55) wipeAlpha = Math.sin(((t - 79.55) / 0.45) * Math.PI);
    }

    // =========================================================================
    // 6) 80.0s .. 90.0s : 4.6 结算画面 (Rank S+, MVP, EXP/LevelUp, Bronze/Silver/Gold Chests)
    // =========================================================================
    else {
      screen = 'result';
      sceneTime = t - 80.0;
      app.state.partyIds = ['eileen', 'roke', 'thea', 'baldo'];
      app.state.resultSkipped = false;
      if (sceneTime >= 8.6) {
        cursorSpec = {
          visible: true,
          from: { x: 1280, y: 900 },
          toId: 'result-return-btn',
          u: smoothstep(8.6, 9.5, sceneTime),
          hoverId: 'result-return-btn',
          clickAt: -99,
        };
      } else {
        cursorSpec = { visible: false };
      }
    }

    // Commit state & render active screen synchronously
    app.state.currentScreen = screen;
    app.sceneTime = sceneTime;
    app.transitionAlpha = clamp(wipeAlpha, 0, 1);
    app.renderCurrentFrame();

    // Position Virtual Cursor & Apply Simulated Hover/Click Highlights after DOM is mounted
    this.updateVirtualCursor(t, cursorSpec);
  }

  updateVirtualCursor(t, spec) {
    const cursorEl = this.app.cursorEl;
    const stage = this.app.stageEl;
    if (!cursorEl || !stage) return;

    // Clear previous tour highlight classes
    stage.querySelectorAll('.tour-hovered, .tour-pressed').forEach((el) => {
      el.classList.remove('tour-hovered', 'tour-pressed');
    });

    if (!spec || !spec.visible) {
      cursorEl.style.opacity = '0';
      return;
    }

    const p0 = spec.fromId
      ? this.getTargetCenter(spec.fromId, spec.from || { x: 960, y: 540 })
      : spec.from || { x: 960, y: 540 };
    const p1 = spec.toId
      ? this.getTargetCenter(spec.toId, spec.fallback || p0)
      : spec.to || p0;

    const u = clamp(spec.u ?? 1, 0, 1);
    const x = p0.x + (p1.x - p0.x) * u;
    const y = p0.y + (p1.y - p0.y) * u;
    this.cursorPos = { x, y };

    const clickAge = t - (spec.clickAt ?? -99);
    const isClicking = clickAge >= -0.05 && clickAge <= 0.36;

    if (spec.hoverId) {
      const target = stage.querySelector(`[data-tour-id="${spec.hoverId}"]`);
      if (target) {
        target.classList.add('tour-hovered');
        if (isClicking) target.classList.add('tour-pressed');
      }
    }

    cursorEl.style.opacity = '1';
    cursorEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${isClicking ? 0.88 : 1})`;

    const ripple = cursorEl.querySelector('.vcursor-ripple');
    if (ripple) {
      if (clickAge >= 0 && clickAge <= 0.48) {
        const rp = clickAge / 0.48;
        ripple.style.opacity = (1 - rp).toFixed(2);
        ripple.style.transform = `translate(-50%, -50%) scale(${(0.5 + rp * 1.9).toFixed(2)})`;
      } else {
        ripple.style.opacity = '0';
      }
    }
  }
}
