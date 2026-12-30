/*
 * CHIP-8 Forge — Built-in real CHIP-8 assembly programs.
 * Every demo below is assembled by the in-page assembler and executed by the
 * CHIP-8 virtual machine; the host page never draws game pixels in JavaScript.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Chip8Programs = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PONG_SOURCE = `; ============================================================
;  PHOSPHOR PONG  ·  双人/人机弹球
;  玩家(左): [1] 上移   [Q] 下移     CPU 自动守卫右侧
;  连续回合制对局，双方比分以单个 HEX 字符显示在顶部（0..F 循环）
; ============================================================
        LD V6, 0               ; 左侧比分
        LD V7, 0               ; 右侧比分
        LD V8, 0               ; AI 半速节拍器
        JP loop

loop:
        LD I, vars
        LD V8, [I]             ; V0..V8 = 球/拍/比分/AI 节拍

        ; ---- 玩家左拍：1 上，Q(HEX 4) 下
        LD VA, 1
        SKP VA
        JP p_up_done
        SE V4, 6
        ADD V4, 0xFF
p_up_done:
        LD VA, 4
        SKP VA
        JP p_down_done
        SE V4, 24
        ADD V4, 1
p_down_done:

        ; ---- CPU 右拍：半速追踪球心，留给玩家可乘之机
        ADD V8, 1
        LD VA, 1
        AND V8, VA
        SE V8, 0
        JP ai_done
        LD V9, V1
        ADD V9, 0xFD           ; target = ballY - 3
        SE V9, V5
        JP ai_move
        JP ai_done
ai_move:
        LD VA, V9
        SUB VA, V5             ; VF = target >= padR
        SE VF, 0
        JP ai_down
        SE V5, 6
        ADD V5, 0xFF
        JP ai_done
ai_down:
        SE V5, 24
        ADD V5, 1
ai_done:

        ; ---- 球运动
        ADD V0, V2
        ADD V1, V3

        ; 上下边界反弹（活动区 y=6..30）
        SE V1, 5
        JP no_top
        LD V1, 6
        LD V3, 1
no_top:
        SE V1, 30
        JP no_bottom
        LD V3, 0xFF
no_bottom:

        ; ---- 出界得分检查
        SE V0, 0
        JP no_score_right
        JP score_right
no_score_right:
        SE V0, 62
        JP no_score_left
        JP score_left
no_score_left:

        ; ---- 左拍碰撞（球到达 x=2 时）
        SE V0, 2
        JP no_left_hit
        LD VA, V1
        ADD VA, 1
        LD VB, V4
        SUB VA, VB             ; ballY+1 >= padL ?
        SNE VF, 0
        JP no_left_hit
        LD VA, V4
        ADD VA, 7
        LD VB, V1
        SUB VB, VA             ; ballY >= padL+7 ? 超出拍面
        SE VF, 0
        JP no_left_hit
        LD V2, 2
no_left_hit:

        ; ---- 右拍碰撞（球到达 x=60 时）
        SE V0, 60
        JP no_right_hit
        LD VA, V1
        ADD VA, 1
        LD VB, V5
        SUB VA, VB
        SNE VF, 0
        JP no_right_hit
        LD VA, V5
        ADD VA, 7
        LD VB, V1
        SUB VB, VA
        SE VF, 0
        JP no_right_hit
        LD V2, 0xFE
no_right_hit:
        JP draw_round

; ---- 左侧得分：加一 -> 蜂鸣 -> 重新发球
score_left:
        ADD V6, 1
        LD VC, 0x0F
        AND V6, VC
        LD VA, 2
        LD ST, VA
        LD V0, 30
        LD V1, 18
        LD V2, 0xFE
        LD V3, 1
        JP draw_round

; ---- 右侧得分
score_right:
        ADD V7, 1
        LD VC, 0x0F
        AND V7, VC
        LD VA, 2
        LD ST, VA
        LD V0, 30
        LD V1, 18
        LD V2, 2
        LD V3, 0xFF
        JP draw_round

; ---- 单块原子重绘：全部显示操作连续完成，避免跨帧撕裂
draw_round:
        CLS
        LD I, lineSprite
        LD VA, 28
        LD VB, 5
        DRW VA, VB, 1
        LD F, V6
        LD VA, 24
        LD VB, 0
        DRW VA, VB, 5
        LD F, V7
        LD VA, 36
        DRW VA, VB, 5
        LD I, paddleSprite
        LD VA, 2
        DRW VA, V4, 7
        LD VA, 60
        DRW VA, V5, 7
        LD I, ballSprite
        DRW V0, V1, 2

        LD I, vars
        LD [I], V8             ; 保存 V0..V8

; 用 60Hz 延迟定时器为游戏逻辑定帧（定时器与 CPU 节拍独立）
wait_frame:
        LD VA, DT
        SE VA, 0
        JP wait_frame
        LD VA, 1
        LD DT, VA
        JP loop

; ---- 精灵与变量区（按实际地址顺序排布；vars 必须连续 9 字节）
paddleSprite:
        DB 0xC0, 0xC0, 0xC0, 0xC0, 0xC0, 0xC0, 0xC0
ballSprite:
        DB 0xC0, 0xC0
lineSprite:
        DB 0xFF
vars:
        DB 30                  ; V0 ballX
        DB 18                  ; V1 ballY
        DB 2                   ; V2 vx (+2 / -2)
        DB 1                   ; V3 vy (+1 / -1)
        DB 12                  ; V4 padL
        DB 12                  ; V5 padR
        DB 0                   ; V6 scoreL
        DB 0                   ; V7 scoreR
        DB 0                   ; V8 aiTick
`;

  const BREAKOUT_SOURCE = `; ============================================================
;  BRICK BREAKER  ·  弹跳碰撞方块与计分打砖块
;  [A] 左移   [D] 右移   2 行 × 4 列共 8 块砖
;  3 条命；清空所有砖块或耗尽生命后自动重开
; ============================================================
start:
        JP boot

loop:
        LD I, vars
        LD V7, [I]             ; V0..V7 = 球/速度/挡板/分数/生命/砖块位图
        LD V8, V0              ; 保存旧球位置（供绘制块擦除）
        LD V9, V1
        LD VA, V4              ; 保存旧挡板位置
        LD VB, 0               ; 本帧击碎砖块 X（0 = 未击碎）
        LD VC, 0               ; 本帧击碎砖块 Y

        ; ---- 挡板输入：A(HEX 7) 左，D(HEX 9) 右
        LD VD, 7
        SKP VD
        JP no_left
        SE V4, 0
        ADD V4, 0xFF
no_left:
        LD VD, 9
        SKP VD
        JP no_right
        SE V4, 56
        ADD V4, 1
no_right:

        ; ---- 球位移
        ADD V0, V2
        ADD V1, V3

        ; 左右墙反弹（球宽 2，活动区 x=0..62）
        SE V0, 0
        JP no_wall_left
        LD V2, 2
no_wall_left:
        SE V0, 62
        JP no_wall_right
        LD V2, 0xFE
no_wall_right:

        ; 顶部边界（记分牌下方 y=4；比较式，防止砖块回退到 y=4 后向上越界）
        LD VD, 4
        SUB VD, V1             ; VF = 4 >= ballY
        SNE VF, 0
        JP no_top
        LD V1, 4
        LD V3, 2
no_top:

        ; 底部漏球：y=32 出界
        SE V1, 32
        JP no_miss
        JP handle_miss
no_miss:

        ; ---- 挡板反弹（球向下且 y=28 或 y=30 时检测水平重叠）
        SE V3, 2
        JP after_paddle
        SE V1, 28
        JP paddle_y30
        JP paddle_check
paddle_y30:
        SE V1, 30
        JP after_paddle
paddle_check:
        LD VD, V0
        ADD VD, 1
        LD VE, V4
        SUB VD, VE             ; VF = ballX+1 >= padX
        SNE VF, 0
        JP after_paddle
        LD VD, V4
        ADD VD, 7
        LD VE, V0
        SUB VD, VE             ; VF = padX+7 >= ballX
        SNE VF, 0
        JP after_paddle
        LD V3, 0xFE            ; 反弹向上
after_paddle:

        ; ---- 砖块碰撞：先判断是否进入砖区（y<=13 且 y!=4）
        LD VD, 13
        SUB VD, V1             ; VF = 13 >= ballY
        SNE VF, 0
        JP after_bricks
        SE V1, 4
        JP brick_in_zone
        JP after_bricks

brick_in_zone:
        ; 列号 col = ballX >> 4（4 列，每格 16px）
        LD VD, V0
        SHR VD
        SHR VD
        SHR VD
        SHR VD
        LD VE, VD              ; index = col
        ; 行号：ballY <= 9 为第 0 行，否则第 1 行
        LD VF, 9
        SUB VF, V1             ; VF = 9 >= ballY
        SNE VF, 0
        JP brick_row1
        LD VC, 6               ; 第 0 行 y=6
        JP brick_row_ok
brick_row1:
        LD VC, 11              ; 第 1 行 y=11
        ADD VE, 4              ; index += 4
brick_row_ok:
        ; 砖块 X = col * 16
        ADD VD, VD
        ADD VD, VD
        ADD VD, VD
        ADD VD, VD
        LD VB, VD              ; 暂存命中砖块 X
        ; bit = 0x80 >> index
        LD VD, 0x80
bit_loop:
        SNE VE, 0
        JP bit_ready
        SHR VD
        ADD VE, 0xFF
        JP bit_loop
bit_ready:
        LD VE, V7
        AND VE, VD             ; 砖块位图 & bit
        SNE VE, 0
        JP brick_empty
        XOR V7, VD             ; 清除砖块标志
        ADD V5, 1              ; 分数 +1
        ; 反弹：把 VY 取反，并把球退回移动前位置
        SE V3, 0xFE
        JP was_falling
        LD V3, 2
        JP brick_hit_done
was_falling:
        LD V3, 0xFE
brick_hit_done:
        LD V0, V8
        LD V1, V9
        JP after_bricks
brick_empty:
        LD VB, 0
        LD VC, 0
after_bricks:

; ---- 单块原子绘制：擦旧球 -> 擦砖/刷分数 -> 换挡板 -> 画新球
draw_round:
        LD I, ballSprite
        DRW V8, V9, 2          ; 擦掉旧位置上的球
        SNE VB, 0
        JP after_brick
        LD I, brickLeftSprite
        DRW VB, VC, 3          ; XOR 擦除砖块左 8px
        LD I, brickRightSprite
        LD VD, VB
        ADD VD, 8
        DRW VD, VC, 3          ; XOR 擦除砖块右 7px
        ; 擦除旧分数（old = score - 1，两位 HEX）
        LD VD, V5
        ADD VD, 0xFF
        LD VE, 0x0F
        AND VD, VE
        LD F, VD
        LD VD, 9
        LD VE, 0
        DRW VD, VE, 5          ; 擦旧个位
        LD VD, V5
        ADD VD, 0xFF
        SHR VD
        SHR VD
        SHR VD
        SHR VD
        LD F, VD
        LD VD, 2
        DRW VD, VE, 5          ; 擦旧十位
        ; 画新分数个位
        LD VD, V5
        LD VE, 0x0F
        AND VD, VE
        LD F, VD
        LD VD, 9
        LD VE, 0
        DRW VD, VE, 5
        ; 画新分数十位
        LD VD, V5
        SHR VD
        SHR VD
        SHR VD
        SHR VD
        LD F, VD
        LD VD, 2
        DRW VD, VE, 5
after_brick:
        ; 擦旧挡板、画新挡板
        LD I, paddleSprite
        LD VD, 29
        DRW VA, VD, 2
        DRW V4, VD, 2
        ; 画新球
        LD I, ballSprite
        DRW V0, V1, 2

        LD I, vars
        LD [I], V7             ; 保存 V0..V7
wait_frame:
        LD VD, DT
        SE VD, 0
        JP wait_frame
        LD VD, 1
        LD DT, VD
        JP loop

; ---- 漏球：扣命；命尽则整局重置并全屏重绘
handle_miss:
        ADD V6, 0xFF
        LD VA, 2
        LD ST, VA
        SE V6, 0
        JP life_left
        LD V5, 0               ; 分数归零
        LD V6, 3               ; 生命重置
        LD V7, 0xFF            ; 8 块砖全部恢复
        LD V4, 28
        LD V0, 30
        LD V1, 20
        LD V2, 2
        LD V3, 0xFE
        LD I, vars
        LD [I], V7
        JP draw_all
life_left:
        LD V0, 30
        LD V1, 20
        LD V2, 2
        LD V3, 0xFE
        JP draw_round

; ---- 全屏初始化（仅开局/整局重置时执行）
draw_all:
        CLS
        LD I, brickLeftSprite
        LD VD, 0
        LD VE, 6
        DRW VD, VE, 3
        LD VD, 16
        DRW VD, VE, 3
        LD VD, 32
        DRW VD, VE, 3
        LD VD, 48
        DRW VD, VE, 3
        LD VE, 11
        LD VD, 0
        DRW VD, VE, 3
        LD VD, 16
        DRW VD, VE, 3
        LD VD, 32
        DRW VD, VE, 3
        LD VD, 48
        DRW VD, VE, 3
        LD I, brickRightSprite
        LD VD, 8
        LD VE, 6
        DRW VD, VE, 3
        LD VD, 24
        DRW VD, VE, 3
        LD VD, 40
        DRW VD, VE, 3
        LD VD, 56
        DRW VD, VE, 3
        LD VE, 11
        LD VD, 8
        DRW VD, VE, 3
        LD VD, 24
        DRW VD, VE, 3
        LD VD, 40
        DRW VD, VE, 3
        LD VD, 56
        DRW VD, VE, 3
        ; 分数 00
        LD VD, 0
        LD F, VD
        LD VE, 0
        LD VD, 2
        DRW VD, VE, 5
        LD VD, 0
        LD F, VD
        LD VD, 9
        DRW VD, VE, 5
        ; 挡板与球
        LD I, paddleSprite
        LD VD, 28
        LD VE, 29
        DRW VD, VE, 2
        LD I, ballSprite
        LD VD, 30
        LD VE, 20
        DRW VD, VE, 2
        JP loop

boot:
        JP draw_all

; ---- 精灵与变量
brickLeftSprite:
        DB 0xFF, 0xFF, 0xFF                     ; 砖块左半 8x3
brickRightSprite:
        DB 0xFE, 0xFE, 0xFE                     ; 砖块右半 7x3（留 1px 竖槽）
paddleSprite:
        DB 0xFF, 0xFF                           ; 8x2 挡板
ballSprite:
        DB 0xC0, 0xC0                           ; 2x2 弹球
vars:
        DB 30                  ; V0 ballX
        DB 20                  ; V1 ballY
        DB 2                   ; V2 vx (+2 / -2)
        DB 0xFE                ; V3 vy (-2 初始向上)
        DB 28                  ; V4 padX (0..56)
        DB 0                   ; V5 score (00..FF HEX)
        DB 3                   ; V6 lives
        DB 0xFF                ; V7 brickMask (8 bricks)
`;

  const STARS_SOURCE = `; ============================================================
;  ORBITAL BULLSEYE  ·  星空雪花 / 太空靶心射击
;  [2] 上  [S] 下  [Q] 左  [E] 右    [W] 发射激光
;  滚动星带 + 飘落雪花 + 移动靶心，命中 +1 分并触发蜂鸣
; ============================================================
start:
        JP boot

loop:
        LD I, vars
        LD VA, [I]             ; V0..VA = 飞船/靶心/子弹/星带/分数/雪花

        ; ---- 飞船四向移动：2/8/4/6
        LD VB, 2
        SKP VB
        JP no_up
        SE V1, 17
        ADD V1, 0xFF
no_up:
        LD VB, 8
        SKP VB
        JP no_down
        SE V1, 26
        ADD V1, 1
no_down:
        LD VB, 4
        SKP VB
        JP no_left
        SE V0, 1
        ADD V0, 0xFF
no_left:
        LD VB, 6
        SKP VB
        JP no_right
        SE V0, 56
        ADD V0, 1
no_right:

        ; ---- 背景星带滚动（16px 周期，4 份无缝平铺）
        ADD V7, 1
        SE V7, 16
        JP star_ok
        LD V7, 0
star_ok:

        ; ---- 雪花斜向漂移并环绕（y 限制在 8..26，避开顶部计分 HUD）
        ADD V9, 1
        SE V9, 59
        JP snowx_ok
        LD V9, 1
snowx_ok:
        ADD VA, 1
        SE VA, 27
        JP snowy_ok
        LD VA, 8
snowy_ok:

        ; ---- 靶心水平巡航（1..56，碰壁反向）
        ADD V2, V4
        SE V2, 1
        JP tgt_left_ok
        LD V4, 1
tgt_left_ok:
        SE V2, 56
        JP tgt_right_ok
        LD V4, 0xFF
tgt_right_ok:

        ; ---- 子弹已发射时：上移 2px -> 边界/命中判定
        SNE V5, 0
        JP after_bullet
        ADD V6, 0xFE
        LD VB, 2
        SUB VB, V6             ; VF = 2 >= bulletY（飞出顶部）
        SNE VF, 0
        JP bullet_flying
        LD V5, 0               ; 脱靶，回收子弹
        LD V6, 0
        JP after_bullet
bullet_flying:
        ; X 下界：bulletX >= targetX
        LD VB, V5
        SUB VB, V2
        SNE VF, 0
        JP after_bullet
        ; X 上界：targetX+4 >= bulletX
        LD VB, V2
        ADD VB, 4
        LD VC, V5
        SUB VB, VC
        SNE VF, 0
        JP after_bullet
        ; Y 下界：bulletY+1 >= targetY
        LD VB, V6
        ADD VB, 1
        LD VC, V3
        SUB VB, VC
        SNE VF, 0
        JP after_bullet
        ; Y 上界：targetY+4 >= bulletY
        LD VB, V3
        ADD VB, 4
        LD VC, V6
        SUB VB, VC
        SNE VF, 0
        JP after_bullet
        ; 命中靶心！
        ADD V8, 1
        LD VB, 2
        LD ST, VB              ; 命中蜂鸣
        LD V5, 0
        LD V6, 0
        RND V2, 0x35
        ADD V2, 1              ; 新靶心 X: 1..54
        RND V3, 0x05
        ADD V3, 7              ; 新靶心 Y: 7..12
        LD V4, 1
after_bullet:

        ; ---- 开火：W(HEX 5)，子弹为空时从机头射出
        SE V5, 0
        JP after_fire
        LD VB, 5
        SKP VB
        JP after_fire
        LD V5, V0
        ADD V5, 3
        LD V6, V1
        ADD V6, 0xFE
after_fire:

; ---- 单块原子重绘（CLS 后连续输出全部图层）
draw_round:
        CLS
        LD I, starStripA
        LD VB, V7
        LD VC, 0
        DRW VB, VC, 2
        ADD VB, 16
        DRW VB, VC, 2
        ADD VB, 16
        DRW VB, VC, 2
        ADD VB, 16
        DRW VB, VC, 2
        LD I, starStripB
        LD VB, V7
        LD VC, 15
        DRW VB, VC, 1
        ADD VB, 16
        DRW VB, VC, 1
        ADD VB, 16
        DRW VB, VC, 1
        ADD VB, 16
        DRW VB, VC, 1
        LD I, snowSprite
        DRW V9, VA, 5
        LD I, targetSprite
        DRW V2, V3, 5
        LD I, shipSprite
        DRW V0, V1, 5
        SNE V5, 0
        JP no_bullet_draw
        LD I, bulletSprite
        DRW V5, V6, 2
no_bullet_draw:
        ; 两位 HEX 分数（x=2 / x=8, y=2）
        LD VB, V8
        LD VC, 0x0F
        AND VB, VC
        LD F, VB
        LD VB, 8
        LD VC, 2
        DRW VB, VC, 5
        LD VB, V8
        SHR VB
        SHR VB
        SHR VB
        SHR VB
        LD F, VB
        LD VB, 2
        DRW VB, VC, 5
        LD I, vars
        LD [I], VA             ; 保存 V0..VA（11 字节）

wait_frame:
        LD VB, DT
        SE VB, 0
        JP wait_frame
        LD VB, 1
        LD DT, VB
        JP loop

boot:
        JP loop

; ---- 精灵与变量
starStripA:
        DB 0x84, 0x42, 0x21, 0x10   ; 16x2 星带 A
starStripB:
        DB 0x92, 0x24               ; 16x1 星带 B（地平线）
snowSprite:
        DB 0x20, 0xA8, 0x70, 0xA8, 0x20   ; 5x5 雪花
targetSprite:
        DB 0x70, 0x88, 0xA8, 0x88, 0x70   ; 5x5 靶心
shipSprite:
        DB 0x10, 0x38, 0x7C, 0xFE, 0x44   ; 7x5 飞船
bulletSprite:
        DB 0x80, 0x80               ; 1x2 激光
vars:
        DB 28                  ; V0 shipX (1..56)
        DB 22                  ; V1 shipY (17..26)
        DB 30                  ; V2 targetX (1..56)
        DB 9                   ; V3 targetY (7..12)
        DB 1                   ; V4 targetDir (+1 / -1)
        DB 0                   ; V5 bulletX (0 = 空)
        DB 0                   ; V6 bulletY
        DB 0                   ; V7 starOffset (0..15)
        DB 0                   ; V8 score (HEX)
        DB 5                   ; V9 snowX (1..58)
        DB 9                   ; VA snowY (8..26，顶部 HUD 下方)
`;

  return {
    PONG_SOURCE: PONG_SOURCE,
    BREAKOUT_SOURCE: BREAKOUT_SOURCE,
    STARS_SOURCE: STARS_SOURCE,
    DEMOS: [
      {
        id: 'pong',
        name: 'PONG',
        title: '双人/人机弹球',
        badge: '01 · 实时对局',
        summary: '64×32 物理弹球：左拍由玩家控制，右拍为半速追踪 AI；CLS 后单块原子重绘，碰撞、反弹、计分与蜂鸣全部由 CHIP-8 指令完成。',
        controls: [
          { keys: '1', label: '左拍上移' },
          { keys: 'Q', label: '左拍下移' },
          { keys: 'CPU', label: '右拍半速追踪' }
        ],
        varsSize: 9,
        source: PONG_SOURCE
      },
      {
        id: 'breakout',
        name: 'BREAKOUT',
        title: '弹跳碰撞打砖块',
        badge: '02 · 街机物理',
        summary: '8 块真实 XOR 砖块、2×2 弹球与 8×2 挡板；逐块位图碰撞、两位 HEX 分数、3 条命与命尽全屏重置全部运行在自研 CPU 上。',
        controls: [
          { keys: 'A', label: '挡板左移' },
          { keys: 'D', label: '挡板右移' },
          { keys: '3×', label: '生命 / 漏球重开' }
        ],
        varsSize: 8,
        source: BREAKOUT_SOURCE
      },
      {
        id: 'stars',
        name: 'ORBITAL',
        title: '星穹靶心射击',
        badge: '03 · 矢量演示',
        summary: '无缝滚动双星带、漂移雪花、水平巡航靶心与 7×5 飞船；四向移动、激光碰撞、随机刷新靶位与两位 HEX 计分全部由汇编驱动。',
        controls: [
          { keys: '2 / S', label: '飞船上 / 下' },
          { keys: 'Q / E', label: '飞船左 / 右' },
          { keys: 'W', label: '发射激光（可按住）' }
        ],
        varsSize: 11,
        source: STARS_SOURCE
      }
    ]
  };
});