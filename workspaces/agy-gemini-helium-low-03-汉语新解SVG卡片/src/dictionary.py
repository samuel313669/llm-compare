"""汉语新解词条数据结构与解释引擎。"""

from dataclasses import dataclass
from typing import Dict, List


@dataclass(frozen=True)
class Entry:
    word: str
    en: str
    ja: str
    explanation: str
    motif: str
    summary: str


# 内置词库: 包含 docs/plan.md 中的 few-shot「委婉」及其他常见词汇
BUILTIN_ENTRIES: Dict[str, Entry] = {
    "委婉": Entry(
        word="委婉",
        en="Euphemism",
        ja="婉曲（えんきょく）",
        explanation="刺向他人时, 决定在剑刃上撒上止痛药。",
        motif="sword",
        summary="温柔的刀锋",
    ),
    "内卷": Entry(
        word="内卷",
        en="Involution",
        ja="内巻（ないかん）",
        explanation="大家在跑步机上拼命加速, 汗流浃背, 却只感动了电表。",
        motif="treadmill",
        summary="原地的狂奔",
    ),
    "福报": Entry(
        word="福报",
        en="Blessing",
        ja="福報（ふくほう）",
        explanation="把你今天透支的寿命, 包装成明天可能兑现的彩票。",
        motif="scale",
        summary="透支的奖赏",
    ),
    "情商": Entry(
        word="情商",
        en="EQ",
        ja="心の知能指数",
        explanation="衡量一个人把违心话说得多像真话的精密仪器。",
        motif="mask",
        summary="微笑的面具",
    ),
    "优化": Entry(
        word="优化",
        en="Optimization",
        ja="最適化（さいてきか）",
        explanation="给「请你离开」穿上西装, 顺便省下一点愧疚。",
        motif="scissors",
        summary="体面的裁剪",
    ),
    "画饼": Entry(
        word="画饼",
        en="Empty Promise",
        ja="空手形（からてがた）",
        explanation="用不存在的未来, 免费租借你此刻的青春。",
        motif="orbit",
        summary="遥远的圆圈",
    ),
}


def list_words() -> List[str]:
    """返回内置词库中的所有词汇。"""
    return list(BUILTIN_ENTRIES.keys())


def explain(word: str) -> Entry:
    """运行规则 2: 汉语新解主函数。

    优先命中内置词库（含 few-shot「委婉」），未命中时生成结构化讽刺隐喻兜底。
    """
    cleaned = word.strip()
    if not cleaned:
        raise ValueError("用户输入不能为空")

    if cleaned in BUILTIN_ENTRIES:
        return BUILTIN_ENTRIES[cleaned]

    return Entry(
        word=cleaned,
        en=cleaned,
        ja=cleaned,
        explanation=f"把「{cleaned}」装进精致的玻璃罩里, 远看像真理, 近看全是反光。",
        motif="prism",
        summary="折射的幻象",
    )
