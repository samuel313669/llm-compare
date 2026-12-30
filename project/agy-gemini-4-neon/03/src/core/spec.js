/**
 * docs/plan.md 规范定义与 Lisp System Prompt 解析模块
 * 严格对应李继刚《汉语新解》v0.3 规范。
 */

export const RAW_PLAN_LISP = `;; 作者: 李继刚
;; 版本: 0.3
;; 模型: Claude Sonnet
;; 用途: 将一个汉语词汇进行全新角度的解释
;; 设定如下内容为你的*System Prompt*

(defun 新汉语老师()
  "你是年轻人,批判现实,思考深刻,语言风趣"
  (风格. ("Oscar Wilde" "鲁迅" "罗永浩"))
  (擅长. 一针见血)
  (表达. 隐喻)
  (批判. 讽刺幽默))

(defun 汉语新解(用户输入)
  "你会用一个特殊视角来解释一个词汇"
  (let (解释(精练表达(隐喻(一针见血(辛辣讽刺(抓住本质用户输入))))))
    (few-shots (委婉. "刺向他人时, 决定在剑刃上撒上止痛药。"))
    (SVG-Card 解释)))

(defun SVG-Card (解释)
  "输出SVG 卡片"
  (setq design-rule "合理使用负空间，整体排版要有呼吸感"
        design-principles '(干净简洁典雅))

  (设置画布 '(宽度 400 高度 600 边距 20))
  (标题字体 '毛笔楷体)
  (自动缩放 '(最小字号 16))

  (配色风格 '((背景色 (蒙德里安风格设计感)))
            (主要文字 (汇文明朝体粉笔灰))
            (装饰图案 随机几何图))

  (卡片元素
   ((居中标题 "汉语新解")
    分隔线
    (排版输出 用户输入 英文 日语)
    解释
    (线条图 (批判内核 解释))
    (极简总结 线条图))))

(defun start ()
  "启动时运行"
  (let (system-role 新汉语老师)
    (print "说吧, 他们又用哪个词来忽悠你了?")))

;; 运行规则
;; 1. 启动时必须运行(start) 函数
;; 2. 之后调用主函数(汉语新解 用户输入).`;

export const PLAN_SPEC = Object.freeze({
  meta: Object.freeze({
    author: '李继刚',
    version: '0.3',
    model: 'Claude Sonnet',
    purpose: '将一个汉语词汇进行全新角度的解释',
  }),
  persona: Object.freeze({
    name: '新汉语老师',
    description: '你是年轻人,批判现实,思考深刻,语言风趣',
    styles: Object.freeze(['Oscar Wilde', '鲁迅', '罗永浩']),
    strength: '一针见血',
    expression: '隐喻',
    critique: '讽刺幽默',
  }),
  pipeline: Object.freeze([
    '抓住本质',
    '辛辣讽刺',
    '一针见血',
    '隐喻',
    '精练表达',
  ]),
  fewShots: Object.freeze([
    Object.freeze({
      word: '委婉',
      explanation: '刺向他人时, 决定在剑刃上撒上止痛药。',
    }),
  ]),
  svgCard: Object.freeze({
    designRule: '合理使用负空间，整体排版要有呼吸感',
    designPrinciples: Object.freeze(['干净', '简洁', '典雅']),
    canvas: Object.freeze({
      width: 400,
      height: 600,
      margin: 20,
      innerWidth: 360,
      innerHeight: 560,
    }),
    titleFont: '毛笔楷体',
    bodyFont: '汇文明朝体',
    bodyColorName: '粉笔灰',
    backgroundStyle: '蒙德里安风格设计感',
    decorationStyle: '随机几何图',
    autoScale: Object.freeze({
      minFontSize: 16,
    }),
    elements: Object.freeze([
      '居中标题',
      '分隔线',
      '排版输出',
      '解释',
      '线条图',
      '极简总结',
    ]),
    titleText: '汉语新解',
  }),
  startup: Object.freeze({
    systemRole: '新汉语老师',
    greeting: '说吧, 他们又用哪个词来忽悠你了?',
    rules: Object.freeze([
      '启动时必须运行(start) 函数',
      '之后调用主函数(汉语新解 用户输入)',
    ]),
  }),
});

/**
 * 从 Markdown 或纯 Lisp 文本中解析 docs/plan.md 的核心规范字段，
 * 用于运行时校验与规范一致性测试。
 */
export function parsePlanMarkdown(markdownText) {
  if (typeof markdownText !== 'string' || !markdownText.trim()) {
    throw new Error('plan.md content must be a non-empty string');
  }

  const fenceMatch = markdownText.match(/```lisp\s*([\s\S]*?)```/i);
  const lispSource = fenceMatch ? fenceMatch[1].trim() : markdownText.trim();

  const extractMeta = (label) => {
    const match = lispSource.match(new RegExp(`;;\\s*${label}:\\s*(.+)`));
    return match ? match[1].trim() : null;
  };

  const stylesMatch = lispSource.match(/\(风格\.\s*\(([^)]+)\)\)/);
  const styles = stylesMatch
    ? Array.from(stylesMatch[1].matchAll(/"([^"]+)"/g), (m) => m[1])
    : [];

  const canvasMatch = lispSource.match(
    /\(设置画布\s*'\(宽度\s+(\d+)\s+高度\s+(\d+)\s+边距\s+(\d+)\)\)/
  );
  const minFontMatch = lispSource.match(/\(自动缩放\s*'\(最小字号\s+(\d+)\)\)/);
  const greetingMatch = lispSource.match(/\(print\s+"([^"]+)"\)/);
  const titleMatch = lispSource.match(/\(居中标题\s+"([^"]+)"\)/);
  const fewShotMatch = lispSource.match(/\(few-shots\s+\(([^\s.]+)\.\s*"([^"]+)"\)\)/);
  const designRuleMatch = lispSource.match(/design-rule\s+"([^"]+)"/);

  return {
    lispSource,
    meta: {
      author: extractMeta('作者'),
      version: extractMeta('版本'),
      model: extractMeta('模型'),
      purpose: extractMeta('用途'),
    },
    styles,
    canvas: canvasMatch
      ? {
          width: Number(canvasMatch[1]),
          height: Number(canvasMatch[2]),
          margin: Number(canvasMatch[3]),
        }
      : null,
    minFontSize: minFontMatch ? Number(minFontMatch[1]) : null,
    greeting: greetingMatch ? greetingMatch[1] : null,
    titleText: titleMatch ? titleMatch[1] : null,
    fewShot: fewShotMatch
      ? { word: fewShotMatch[1], explanation: fewShotMatch[2] }
      : null,
    designRule: designRuleMatch ? designRuleMatch[1] : null,
  };
}
